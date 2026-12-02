// ============================================================
//  Benutzeroberfläche: Dorf (Hub), Mission, Dialoge
// ============================================================

const $ = id => document.getElementById(id);
const fmt = n => Math.floor(n).toLocaleString('de-DE');
const ABILITY_ICON = { potion: '🧪', boars: '🐗' };
const MODE_LABELS = { first: 'Erster', last: 'Letzter', strong: 'Stärkster', close: 'Nächster' };

const UI = {
  game: null,
  raf: 0,
  lastTs: 0,
  thumbs: {},
  hudCache: {},
  selKey: '',

  init() {
    Save.load();
    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => this.showTab(b.dataset.tab)));
    $('btn-reset').onclick = () => this.confirm('Spielstand zurücksetzen?', 'Alle Erfahrung, Münzen, Ausbauten und Sterne gehen verloren.', () => { Save.reset(); this.renderHub(); });
    $('btn-help').onclick = () => this.showHelp();

    // Mission-Steuerung
    $('btn-leave').onclick = () => this.leaveMission();
    $('btn-pause').onclick = () => this.togglePause();
    $('btn-speed').onclick = () => this.toggleSpeed();
    $('btn-wave').onclick = () => this.game && this.game.startWave();
    $('chk-auto').onchange = e => { if (this.game) this.game.autoWave = e.target.checked; };

    const board = $('board');
    board.addEventListener('pointermove', e => { if (this.game) this.game.hover = this.game.tileFromEvent(e); });
    board.addEventListener('pointerleave', () => { if (this.game) this.game.hover = null; });
    board.addEventListener('click', e => this.game && this.game.handleClick(e));
    board.addEventListener('contextmenu', e => { e.preventDefault(); this.cancelSelection(); });
    window.addEventListener('keydown', e => this.onKey(e));

    this.renderHub();
    if (!Save.data.missions) this.showHelp();
  },

  // ---------------------------------------------------------
  //  HUB
  // ---------------------------------------------------------
  showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
    window.scrollTo(0, 0);
  },

  showTab(tab) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + tab));
  },

  renderHub() {
    const d = Save.data;
    const lvl = Save.dorfLevel;
    $('hub-dorf').textContent = lvl;
    $('hub-coins').textContent = fmt(d.coins);
    if (lvl >= MAX_DORF) {
      $('hub-xpfill').style.width = '100%';
      $('hub-xptext').textContent = `${fmt(d.xp)} EP – Höchste Stufe!`;
    } else {
      const a = DORF_XP[lvl - 1], b = DORF_XP[lvl];
      $('hub-xpfill').style.width = ((d.xp - a) / (b - a)) * 100 + '%';
      $('hub-xptext').textContent = `${fmt(d.xp)} / ${fmt(b)} EP bis Stufe ${lvl + 1}`;
    }
    this.renderLevels();
    this.renderUpgrades();
    this.renderUnits();
    this.renderEnemies();
    this.drawVillageScene();
  },

  levelThumb(i) {
    if (this.thumbs[i]) return this.thumbs[i];
    const g = new Game(document.createElement('canvas'), i, {});
    const c = document.createElement('canvas');
    c.width = 480; c.height = 288;
    c.getContext('2d').drawImage(g.bg, 0, 0, 480, 288);
    this.thumbs[i] = c.toDataURL();
    return this.thumbs[i];
  },

  renderLevels() {
    const grid = $('level-grid');
    grid.innerHTML = '';
    const dorf = Save.dorfLevel;
    LEVELS.forEach((L, i) => {
      const unlocked = Save.levelUnlocked(i);
      const rec = Save.data.levels[i] || {};
      const card = document.createElement('button');
      card.className = 'level-card' + (unlocked ? '' : ' locked');
      const stars = [1, 2, 3].map(s => `<span class="${(rec.stars || 0) >= s ? '' : 'off'}">★</span>`).join('');
      card.innerHTML = `
        <img src="${this.levelThumb(i)}" alt="" style="display:block;width:100%;border-bottom:3px solid #8a6a3c">
        ${rec.completed ? '<span class="badge">Erobert</span>' : ''}
        <div class="lc-body">
          <div class="lc-num">FELDZUG ${['I','II','III','IV','V','VI','VII','VIII','IX','X'][i]}</div>
          <h3>${L.name}</h3>
          <p class="lc-sub">${L.sub}</p>
          <div class="lc-meta">
            <span>⚔️ ${L.waves} Wellen${L.boss ? ' · Boss' : ''}</span>
            <span class="stars">${stars}</span>
          </div>
          <div class="lc-meta"><span class="rec ${dorf < L.rec ? 'warn' : ''}">Empfohlen: Dorfstufe ${L.rec}</span></div>
        </div>
        ${unlocked ? '' : '<div class="lock">🔒</div>'}`;
      card.onclick = () => {
        if (!unlocked) return this.toast2('Besiege zuerst den vorherigen Feldzug.');
        this.startMission(i);
      };
      grid.appendChild(card);
    });
  },

  renderUpgrades() {
    const grid = $('upgrade-grid');
    grid.innerHTML = '';
    const dorf = Save.dorfLevel;
    UPGRADE_ORDER.forEach(key => {
      const def = VILLAGE_UPGRADES[key];
      const lvl = Save.upgradeLevel(key);
      const max = lvl >= UPGRADE_COSTS.length;
      const cost = max ? 0 : UPGRADE_COSTS[lvl];
      const req = max ? 0 : UPGRADE_REQ[lvl];
      const card = document.createElement('div');
      card.className = 'card';
      const pips = UPGRADE_COSTS.map((_, k) => `<i class="${k < lvl ? 'on' : ''}"></i>`).join('');
      let btn;
      if (max) btn = `<button class="btn" disabled>Voll ausgebaut</button>`;
      else if (dorf < req) btn = `<button class="btn" disabled>Benötigt Dorfstufe ${req}</button>`;
      else btn = `<button class="btn primary" ${Save.data.coins < cost ? 'disabled' : ''}>Ausbauen – 💰 ${cost}</button>`;
      card.innerHTML = `
        <div class="card-head"><div class="icon">${def.icon}</div>
          <div><h4>${def.name}</h4><div class="pips">${pips}</div></div></div>
        <p class="desc">${def.desc}</p>
        <div class="meta">Aktuell: ${this.upgradeEffectText(key, lvl)}</div>
        ${btn}`;
      const b = card.querySelector('button.primary');
      if (b) b.onclick = () => {
        if (Save.data.coins < cost) return;
        Save.data.coins -= cost;
        Save.data.upgrades[key] = lvl + 1;
        Save.store();
        this.renderHub();
      };
      grid.appendChild(card);
    });
  },

  upgradeEffectText(key, lvl) {
    if (!lvl) return 'keine Wirkung';
    switch (key) {
      case 'schmiede': return `+${lvl * 10} % Schaden`;
      case 'schatz': return `+${lvl * 40} Startgold`;
      case 'palisade': return `+${lvl * 4} Leben`;
      case 'uebung': return `+${lvl * 6} % Reichweite`;
      case 'markt': return `+${lvl * 10} % Gold`;
      case 'zimmerei': return `−${lvl * 6} % Kosten`;
      case 'kraeuter': return `−${lvl * 10} % Abklingzeit, +${lvl * 15} % Wildschwein-Schaden`;
    }
    return '';
  },

  towerStatsLine(type, lvl) {
    const s = TOWERS[type].levels[lvl];
    const parts = [];
    if (s.dmg) parts.push(`Schaden <b>${s.dmg}</b>`);
    if (s.rate) parts.push(`Tempo <b>${s.rate}/s</b>`);
    parts.push(`Reichweite <b>${s.range}</b>`);
    if (s.splash) parts.push(`Fläche <b>${s.splash}</b>`);
    if (s.slow) parts.push(`Verlangsamung <b>${Math.round(s.slow * 100)} %</b>`);
    if (s.burn) parts.push(`Brand <b>${s.burn}/s</b>`);
    if (s.buff) parts.push(`Bonus <b>+${Math.round(s.buff * 100)} %</b>`);
    return parts.map(p => `<span>${p}</span>`).join('');
  },

  renderUnits() {
    const grid = $('unit-grid');
    grid.innerHTML = '';
    const dorf = Save.dorfLevel;
    TOWER_ORDER.forEach(type => {
      const def = TOWERS[type];
      const locked = dorf < def.unlock;
      const card = document.createElement('div');
      card.className = 'card' + (locked ? ' locked' : '');
      card.innerHTML = `
        <div class="card-head"><div class="icon"></div>
          <div><h4>${def.name}</h4><div class="meta">🪙 ${def.cost} Gold · ${def.dtype === 'magic' ? 'Magie' : def.dtype === 'fire' ? 'Feuer' : def.dtype === 'phys' ? 'Physisch' : 'Unterstützung'}</div></div></div>
        <p class="desc">${def.desc}</p>
        <div class="statline">${this.towerStatsLine(type, 0)}</div>
        ${locked ? `<div class="req">🔒 Freigeschaltet ab Dorfstufe ${def.unlock}</div>` : ''}`;
      card.querySelector('.icon').appendChild(makeIcon(ctx => drawTower(ctx, type, locked ? 0 : 3, -Math.PI / 2, 0, 1)));
      grid.appendChild(card);
    });
    const ag = $('ability-grid');
    ag.innerHTML = '';
    Object.keys(ABILITIES).forEach(key => {
      const a = ABILITIES[key];
      const locked = dorf < a.unlock;
      const card = document.createElement('div');
      card.className = 'card' + (locked ? ' locked' : '');
      card.innerHTML = `<div class="card-head"><div class="icon">${ABILITY_ICON[key]}</div><div><h4>${a.name}</h4><div class="meta">Abklingzeit ${a.cooldown} s</div></div></div>
        <p class="desc">${a.desc}</p>${locked ? `<div class="req">🔒 Freigeschaltet ab Dorfstufe ${a.unlock}</div>` : ''}`;
      ag.appendChild(card);
    });
  },

  renderEnemies() {
    const grid = $('enemy-grid');
    grid.innerHTML = '';
    ENEMY_ORDER.forEach(type => {
      const e = ENEMIES[type];
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <div class="card-head"><div class="icon"></div>
          <div><h4>${e.name}${e.boss ? ' <span style="color:#ff7a6a;font-size:12px">BOSS</span>' : ''}</h4></div></div>
        <p class="desc">${e.desc}</p>
        <div class="statline"><span>Leben <b>${e.hp}</b></span><span>Tempo <b>${e.speed}</b></span><span>Rüstung <b>${Math.round(e.armor * 100)} %</b></span><span>Schaden am Dorf <b>${e.lives}</b></span></div>`;
      card.querySelector('.icon').appendChild(makeIcon(ctx => drawEnemy(ctx, type, -Math.PI / 2, 0), 56, e.boss ? 0.8 : 1.4));
      grid.appendChild(card);
    });
  },

  drawVillageScene() {
    const c = $('village-canvas');
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height;
    const rng = mulberry32(42);
    ctx.fillStyle = '#5d8a3a'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { ctx.fillStyle = rng() < 0.5 ? '#4f7a30' : 'rgba(255,255,255,0.06)'; ctx.fillRect(rng() * w, rng() * h, 3, 3); }
    const total = UPGRADE_ORDER.reduce((s, k) => s + Save.upgradeLevel(k), 0);
    const dorf = Save.dorfLevel;
    // Bäume am Rand
    const th = THEMES.forest;
    for (let i = 0; i < 14; i++) drawTree(ctx, (i / 13) * w, i % 2 ? 14 : h - 10, th, rng);
    // Palisade (mit Ausbau dicker)
    const pal = Save.upgradeLevel('palisade');
    const cx = w / 2, cy = h / 2 + 4;
    const rx = 300, ry = 82;
    for (let k = 0; k < 90; k++) {
      const a = (k / 90) * Math.PI * 2;
      if (pal === 0 && k % 3) continue;
      circle(ctx, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 3.5 + pal * 0.5, '#8d6438', '#4d331b', 1);
    }
    // Hütten – mehr mit wachsendem Dorf
    const huts = Math.min(18, 3 + dorf + Math.floor(total / 3));
    const hr = mulberry32(7);
    const spots = [];
    for (let i = 0; i < huts; i++) {
      let x, y, tries = 0;
      do {
        const a = hr() * Math.PI * 2, rr = 0.25 + hr() * 0.65;
        x = cx + Math.cos(a) * rx * rr; y = cy + Math.sin(a) * ry * rr;
        tries++;
      } while (tries < 30 && spots.some(s => Math.hypot(s.x - x, (s.y - y) * 2) < 46));
      spots.push({ x, y });
    }
    spots.sort((a, b) => a.y - b.y).forEach(s => drawHut(ctx, s.x, s.y, 0.85));
    // Häuptlingshalle
    drawHut(ctx, cx, cy, 1.4);
    // Schmiede-Feuer
    if (Save.upgradeLevel('schmiede')) { circle(ctx, cx + 70, cy + 30, 6, '#5a3a20'); circle(ctx, cx + 70, cy + 30, 3.5, '#ff9a2a'); }
    if (Save.upgradeLevel('kraeuter')) for (let i = 0; i < 8; i++) circle(ctx, cx - 160 + (i % 4) * 9, cy + 40 + Math.floor(i / 4) * 9, 3.5, '#6fbf4a');
    if (Save.upgradeLevel('uebung')) { circle(ctx, cx + 200, cy - 10, 9, '#f2e2b8', '#b3261e', 3); circle(ctx, cx + 200, cy - 10, 3, '#b3261e'); }
    ctx.fillStyle = '#000a'; ctx.fillRect(0, h - 28, w, 28);
    ctx.fillStyle = '#f1e4c6'; ctx.font = 'bold 15px "Alegreya Sans", sans-serif';
    ctx.fillText(`Dein Dorf · Stufe ${dorf} · ${total} Ausbauten · ${fmt(Save.data.totalKills)} Römer besiegt`, 12, h - 9);
  },

  // ---------------------------------------------------------
  //  MISSION
  // ---------------------------------------------------------
  startMission(i) {
    this.stopLoop();
    const board = $('board');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    board.width = W * dpr; board.height = H * dpr;
    this.game = new Game(board, i, {
      onEnd: r => setTimeout(() => this.showResult(r), 700),
      onMessage: m => this.toast(m),
      onSelect: () => this.renderSelection(true),
    });
    this.hudCache = {};
    this.selKey = '';
    $('g-level').textContent = LEVELS[i].name;
    $('chk-auto').checked = false;
    $('btn-speed').textContent = '1×';
    $('btn-pause').textContent = '⏸';
    $('pause-overlay').classList.add('hidden');
    this.buildBuildList();
    this.buildAbilities();
    this.renderSelection(true);
    this.showScreen('screen-game');
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame(ts => this.loop(ts));
    this.toast(`${LEVELS[i].name}: ${LEVELS[i].waves} Wellen. Platziere Krieger und starte die erste Welle!`);
  },

  stopLoop() { cancelAnimationFrame(this.raf); this.raf = 0; },

  loop(ts) {
    const g = this.game;
    if (!g) return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    if (!g.paused) for (let i = 0; i < g.speed; i++) g.update(dt);
    g.render();
    this.updateHud();
    this.raf = requestAnimationFrame(t => this.loop(t));
  },

  setText(id, v) {
    if (this.hudCache[id] !== v) { this.hudCache[id] = v; $(id).textContent = v; }
  },

  updateHud() {
    const g = this.game;
    this.setText('g-lives', `${g.lives}/${g.maxLives}`);
    this.setText('g-gold', fmt(g.gold));
    this.setText('g-wave', `${g.wave}/${g.totalWaves}`);
    this.setText('g-xp', fmt(g.earnedXp));
    this.setText('g-coins', fmt(g.earnedCoins));

    // Wellen-Knopf
    const wb = $('btn-wave');
    let label, disabled = false;
    if (g.wave >= g.totalWaves) { label = 'Letzte Welle läuft'; disabled = true; }
    else if (g.spawnQueue.length) { label = 'Römer marschieren …'; disabled = true; }
    else if (g.waveRunning) label = `⚔️ Welle ${g.wave + 1} rufen (+Bonus)`;
    else label = `⚔️ Welle ${g.wave + 1} starten`;
    if (this.hudCache.waveLabel !== label) { this.hudCache.waveLabel = label; wb.textContent = label; }
    wb.disabled = disabled || g.over;

    // Vorschau
    const key = 'wp' + g.wave;
    if (this.hudCache.preview !== key) {
      this.hudCache.preview = key;
      const wp = $('wave-preview');
      wp.innerHTML = '';
      if (g.nextWaveInfo) {
        const head = document.createElement('div');
        head.textContent = `Nächste Welle (${g.wave + 1}):`;
        const list = document.createElement('div');
        list.className = 'wp-list';
        Object.entries(g.nextWaveInfo.summary).forEach(([type, n]) => {
          const item = document.createElement('span');
          item.className = 'wp-item' + (ENEMIES[type].boss ? ' boss' : '');
          item.title = ENEMIES[type].name;
          item.appendChild(makeIcon(ctx => drawEnemy(ctx, type, -Math.PI / 2, 0), 26, ENEMIES[type].boss ? 0.75 : 1.3));
          item.appendChild(document.createTextNode('×' + n));
          list.appendChild(item);
        });
        wp.append(head, list);
      } else wp.textContent = 'Das ist die letzte Welle – halte durch!';
    }

    // Bauliste
    document.querySelectorAll('.build-btn').forEach(b => {
      const type = b.dataset.type;
      b.classList.toggle('active', g.buildType === type);
      b.classList.toggle('poor', g.gold < g.buildCost(type));
    });

    // Fähigkeiten
    Object.keys(ABILITIES).forEach(k => {
      const b = $('ab-' + k);
      if (!b) return;
      const a = g.abilities[k];
      const unlocked = g.mods.dorfLevel >= ABILITIES[k].unlock;
      const total = ABILITIES[k].cooldown * g.mods.cdMult;
      const ready = unlocked && a.cd <= 0 && !g.over;
      b.disabled = !ready;
      b.classList.toggle('ready', ready);
      b.querySelector('.cdfill').style.transform = `scaleX(${unlocked ? a.cd / total : 1})`;
      const t = !unlocked ? '🔒' : a.active > 0 ? `aktiv ${Math.ceil(a.active)}s` : a.cd > 0 ? Math.ceil(a.cd) + 's' : '';
      const ct = b.querySelector('.cdtext');
      if (ct.textContent !== t) ct.textContent = t;
    });

    this.renderSelection(false);
  },

  buildBuildList() {
    const g = this.game;
    const list = $('build-list');
    list.innerHTML = '';
    TOWER_ORDER.forEach((type, idx) => {
      const def = TOWERS[type];
      const b = document.createElement('button');
      b.className = 'build-btn';
      b.dataset.type = type;
      const unlocked = g.towerUnlocked(type);
      b.disabled = !unlocked;
      b.title = def.desc;
      b.innerHTML = `<span class="key">${idx + 1}</span>`;
      b.appendChild(makeIcon(ctx => drawTower(ctx, type, 0, -Math.PI / 2, 0, 1), 44));
      b.insertAdjacentHTML('beforeend', `<span class="bname">${def.name}</span>` +
        (unlocked ? `<span class="bcost">🪙 ${g.buildCost(type)}</span>` : `<span class="lockmsg">🔒 Dorfstufe ${def.unlock}</span>`));
      b.onclick = () => this.selectBuild(type);
      list.appendChild(b);
    });
  },

  selectBuild(type) {
    const g = this.game;
    if (!g || !g.towerUnlocked(type)) return;
    g.buildType = g.buildType === type ? null : type;
    g.selected = null;
    this.renderSelection(true);
  },

  cancelSelection() {
    if (!this.game) return;
    this.game.buildType = null;
    this.game.selected = null;
    this.renderSelection(true);
  },

  buildAbilities() {
    const list = $('ability-list');
    list.innerHTML = '';
    Object.keys(ABILITIES).forEach((k, i) => {
      const a = ABILITIES[k];
      const b = document.createElement('button');
      b.className = 'ability-btn';
      b.id = 'ab-' + k;
      b.title = `Taste ${i === 0 ? 'Q' : 'W'}`;
      b.innerHTML = `<span class="ab-ico">${ABILITY_ICON[k]}</span><span><div class="ab-name">${a.name}</div><div class="ab-desc">${a.desc}</div></span><span class="cdfill"></span><span class="cdtext"></span>`;
      b.onclick = () => this.game && this.game.useAbility(k);
      list.appendChild(b);
    });
  },

  renderSelection(force) {
    const g = this.game;
    if (!g) return;
    const panel = $('sel-panel');
    const t = g.selected;
    const key = t ? `t${t.id}-${t.level}-${t.mode}-${t.buff}-${g.abilities.potion.active > 0}` : g.buildType ? 'b' + g.buildType : 'none';
    if (force || key !== this.selKey) {
      this.selKey = key;
      if (t) this.renderTowerPanel(panel, t);
      else if (g.buildType) {
        const def = TOWERS[g.buildType];
        panel.innerHTML = `<h3>${def.name}</h3><p class="hint">${def.desc}</p>
          <div class="statline" style="margin:8px 0">${this.towerStatsLine(g.buildType, 0)}</div>
          <p class="hint">Klicke auf ein freies Feld, um ihn zu platzieren. <kbd>Shift</kbd>+Klick baut mehrere. <kbd>Esc</kbd> bricht ab.</p>`;
      } else {
        panel.innerHTML = `<h3>Befehle</h3><p class="hint">Wähle einen Krieger und klicke auf ein freies Feld. Klicke einen platzierten Krieger an, um ihn aufzurüsten oder zu entlassen.<br><br>
          <kbd>1</kbd>–<kbd>6</kbd> Krieger · <kbd>Leertaste</kbd> Welle · <kbd>U</kbd> Aufrüsten · <kbd>Q</kbd>/<kbd>W</kbd> Fähigkeiten · <kbd>P</kbd> Pause · <kbd>F</kbd> Tempo</p>`;
      }
    }
    // Knopfzustände aktualisieren
    if (t) {
      const ub = $('sel-up');
      if (ub) {
        const cost = g.upgradeCost(t);
        const chk = g.canUpgradeLevel(t);
        ub.disabled = !chk.ok || g.gold < cost;
      }
      const kills = $('sel-kills');
      if (kills) kills.textContent = t.kills;
    }
  },

  renderTowerPanel(panel, t) {
    const g = this.game;
    const def = TOWERS[t.type];
    const st = g.towerStats(t);
    const chk = g.canUpgradeLevel(t);
    const nst = chk.ok ? g.towerStats(t, t.level + 1) : null;
    const row = (label, cur, next, f = v => v) => {
      const diff = next !== undefined && next !== null && f(next) !== f(cur) ? ` <span class="up">→ ${f(next)}</span>` : '';
      return `<tr><td>${label}</td><td>${f(cur)}${diff}</td></tr>`;
    };
    let rows = '';
    if (t.type === 'bard') {
      rows += row('Bonus-Schaden', st.buff, nst && nst.buff, v => '+' + Math.round(v * 100) + ' %');
    } else {
      rows += row('Schaden', st.dmg, nst && nst.dmg, v => Math.round(v));
      rows += row('Tempo', st.rate, nst && nst.rate, v => v.toFixed(2) + '/s');
    }
    rows += row('Reichweite', st.range / TILE, nst && nst.range / TILE, v => v.toFixed(1));
    if (st.splash) rows += row('Fläche', st.splash / TILE, nst && nst.splash / TILE, v => v.toFixed(1));
    if (st.slow) rows += row('Verlangsamung', st.slow, nst && nst.slow, v => Math.round(v * 100) + ' %');
    if (st.burn) rows += row('Brand', st.burn, nst && nst.burn, v => Math.round(v) + '/s');
    if (t.buff) rows += `<tr><td>Barden-Bonus</td><td style="color:#d9a8ff">+${Math.round(t.buff * 100)} %</td></tr>`;
    if (t.type !== 'bard') rows += `<tr><td>Besiegte Römer</td><td id="sel-kills">${t.kills}</td></tr>`;

    const cost = g.upgradeCost(t);
    const upLabel = chk.ok ? `⬆ Aufrüsten 🪙 ${cost}` : chk.reason;
    panel.innerHTML = `
      <div class="sel-head"><div class="sel-ico"></div><div><h3>${def.name}</h3><div class="sel-level">Stufe ${t.level + 1} / ${def.levels.length}</div></div></div>
      <table>${rows}</table>
      ${t.type !== 'bard' ? `<div class="modes">${Object.entries(MODE_LABELS).map(([m, l]) => `<button data-mode="${m}" class="${t.mode === m ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
      <div class="sel-actions">
        <button class="btn primary" id="sel-up">${upLabel}</button>
        <button class="btn red" id="sel-sell">Entlassen +${g.sellValue(t)}</button>
      </div>`;
    panel.querySelector('.sel-ico').appendChild(makeIcon(ctx => drawTower(ctx, t.type, t.level, -Math.PI / 2, 0, 1), 44));
    panel.querySelectorAll('.modes button').forEach(b => (b.onclick = () => { t.mode = b.dataset.mode; this.renderSelection(true); }));
    $('sel-up').onclick = () => { if (g.upgradeTower(t)) this.renderSelection(true); };
    $('sel-sell').onclick = () => { g.sellTower(t); this.renderSelection(true); };
  },

  togglePause() {
    const g = this.game;
    if (!g || g.over) return;
    g.paused = !g.paused;
    $('btn-pause').textContent = g.paused ? '▶' : '⏸';
    $('pause-overlay').classList.toggle('hidden', !g.paused);
  },

  toggleSpeed() {
    const g = this.game;
    if (!g) return;
    g.speed = g.speed === 1 ? 2 : g.speed === 2 ? 3 : 1;
    $('btn-speed').textContent = g.speed + '×';
  },

  onKey(e) {
    const g = this.game;
    if (!g || !$('screen-game').classList.contains('active') || !$('modal').classList.contains('hidden')) return;
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '6') this.selectBuild(TOWER_ORDER[+k - 1]);
    else if (k === 'escape') this.cancelSelection();
    else if (k === ' ') { e.preventDefault(); g.startWave(); }
    else if (k === 'p') this.togglePause();
    else if (k === 'f') this.toggleSpeed();
    else if (k === 'q') g.useAbility('potion');
    else if (k === 'w') g.useAbility('boars');
    else if (k === 'u' && g.selected) { if (g.upgradeTower(g.selected)) this.renderSelection(true); }
  },

  leaveMission() {
    const g = this.game;
    if (!g) return;
    if (g.over) return this.backToHub();
    const wasPaused = g.paused;
    g.paused = true;
    this.confirm('Mission abbrechen?', `Du behältst die bisher gesammelte Beute (✨ ${fmt(g.earnedXp)} EP, 💰 ${fmt(g.earnedCoins)} Münzen), erhältst aber keine Siegesprämie.`, () => {
      g.over = true;
      this.applyRewards({ victory: false, stars: 0, kills: g.kills, xp: Math.round(g.earnedXp), coins: Math.floor(g.earnedCoins) });
      this.backToHub();
    }, () => { g.paused = wasPaused; });
  },

  backToHub() {
    this.stopLoop();
    this.game = null;
    this.hideModal();
    this.renderHub();
    this.showScreen('screen-menu');
  },

  // Belohnungen in den Spielstand übernehmen
  applyRewards(r) {
    const d = Save.data;
    const idx = this.game.levelIdx;
    const before = Save.dorfLevel;
    let bonusXp = 0, bonusCoins = 0, first = false;
    if (r.victory) {
      const prev = d.levels[idx] || {};
      first = !prev.completed;
      bonusXp = 40 * (idx + 1) * (first ? 2 : 1);
      bonusCoins = (25 * (idx + 1) + r.stars * 10) * (first ? 2 : 1);
      d.levels[idx] = { completed: true, stars: Math.max(prev.stars || 0, r.stars) };
    }
    d.xp += r.xp + bonusXp;
    d.coins += r.coins + bonusCoins;
    d.totalKills += r.kills;
    d.missions++;
    Save.store();
    return { bonusXp, bonusCoins, first, before, after: Save.dorfLevel };
  },

  showResult(r) {
    if (!this.game) return;
    const info = this.applyRewards(r);
    const idx = this.game.levelIdx;
    const stars = [1, 2, 3].map(s => `<span class="${r.stars >= s ? '' : 'off'}">★</span>`).join('');
    const unlockedTowers = TOWER_ORDER.filter(t => TOWERS[t].unlock > info.before && TOWERS[t].unlock <= info.after).map(t => TOWERS[t].name);
    const unlockedAb = Object.keys(ABILITIES).filter(k => ABILITIES[k].unlock > info.before && ABILITIES[k].unlock <= info.after).map(k => ABILITIES[k].name);
    const news = [...unlockedTowers, ...unlockedAb];
    const hasNext = r.victory && idx + 1 < LEVELS.length;
    this.showModal(`
      <h2 class="${r.victory ? 'win' : 'lose'}">${r.victory ? 'Sieg!' : 'Niederlage!'}</h2>
      <p style="text-align:center">${r.victory
        ? (idx === LEVELS.length - 1 ? 'Der Legatus ist geschlagen – Gallien bleibt frei!' : 'Die Römer ziehen sich zurück. Das Dorf feiert!')
        : `Die Römer haben das Dorf in Welle ${r.wave} überrannt. Stärke dein Dorf und versuche es erneut!`}</p>
      ${r.victory ? `<div class="bigstars">${stars}</div>` : ''}
      <div class="rewards">
        <span>Besiegte Römer</span><b>${r.kills}</b>
        <span>✨ Erfahrung aus Kämpfen</span><b>+${fmt(r.xp)}</b>
        <span>💰 Münzen aus Kämpfen</span><b>+${fmt(r.coins)}</b>
        ${r.victory ? `<span>✨ Siegesprämie${info.first ? ' (Erstsieg ×2)' : ''}</span><b>+${info.bonusXp}</b>
        <span>💰 Siegesprämie${info.first ? ' (Erstsieg ×2)' : ''}</span><b>+${info.bonusCoins}</b>` : ''}
      </div>
      ${info.after > info.before ? `<div class="levelup">🎉 Dorfstufe ${info.after} erreicht!${news.length ? '<br>Neu: ' + news.join(', ') : ''}</div>` : ''}
      <div class="actions">
        <button class="btn" id="m-hub">🏠 Zum Dorf</button>
        <button class="btn" id="m-retry">↻ Nochmal</button>
        ${hasNext ? '<button class="btn primary" id="m-next">Nächster Feldzug →</button>' : ''}
      </div>`);
    $('m-hub').onclick = () => this.backToHub();
    $('m-retry').onclick = () => { this.hideModal(); this.startMission(idx); };
    if (hasNext) $('m-next').onclick = () => { this.hideModal(); this.startMission(idx + 1); };
  },

  // ---------------------------------------------------------
  //  Dialoge & Hinweise
  // ---------------------------------------------------------
  showModal(html) { $('modal-box').innerHTML = html; $('modal').classList.remove('hidden'); },
  hideModal() { $('modal').classList.add('hidden'); },

  confirm(title, text, onYes, onNo) {
    this.showModal(`<h2>${title}</h2><p style="text-align:center">${text}</p>
      <div class="actions"><button class="btn" id="c-no">Abbrechen</button><button class="btn red" id="c-yes">Ja</button></div>`);
    $('c-no').onclick = () => { this.hideModal(); onNo && onNo(); };
    $('c-yes').onclick = () => { this.hideModal(); onYes(); };
  },

  showHelp() {
    this.showModal(`
      <h2>Gallische Wacht</h2>
      <p>Die Legionen Roms marschieren auf dein Dorf zu. Stelle dich ihnen mit deinen tapfersten Kriegern entgegen!</p>
      <ul>
        <li><b>In der Mission</b> verdienst du 🪙 <b>Gold</b> für jeden besiegten Römer und jede abgewehrte Welle. Damit wirbst du Krieger an und rüstest sie auf.</li>
        <li>Jeder besiegte Römer bringt außerdem ✨ <b>Erfahrung</b> und 💰 <b>Münzen</b> fürs Dorf – auch wenn du verlierst.</li>
        <li>Erfahrung erhöht die <b>Dorfstufe</b>: Sie schaltet neue Krieger, Fähigkeiten und höhere Ausbaustufen frei.</li>
        <li>Mit Münzen baust du das <b>Dorf</b> aus: mehr Schaden, Reichweite, Startgold, Leben …</li>
        <li>Spätere Feldzüge sind hart – spiele frühere erneut, um dich <b>hochzupowern</b>.</li>
        <li>Sterne gibt es für verlorene Leben: keine = ★★★, bis zur Hälfte = ★★.</li>
      </ul>
      <p><b>Tipp:</b> Testudo-Formationen sind fast immun gegen Pfeile – Druiden-Magie und Feuer helfen!</p>
      <div class="actions"><button class="btn primary" id="h-ok">Zu den Waffen!</button></div>`);
    $('h-ok').onclick = () => this.hideModal();
  },

  toastTimer: 0,
  toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  },
  toast2(msg) {
    this.showModal(`<p style="text-align:center;font-weight:700">${msg}</p><div class="actions"><button class="btn" id="t-ok">OK</button></div>`);
    $('t-ok').onclick = () => this.hideModal();
  },
};

window.addEventListener('DOMContentLoaded', () => UI.init());
