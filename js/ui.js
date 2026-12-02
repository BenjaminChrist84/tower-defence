// ============================================================
//  Benutzeroberfläche: Dorf (Hub), Mission, Dialoge
// ============================================================

const $ = id => document.getElementById(id);
const fmt = n => Math.floor(n).toLocaleString(tr('locale'));
const ABILITY_ICON = { potion: '🧪', boars: '🐗' };
const MODE_KEYS = { first: 'modeFirst', last: 'modeLast', strong: 'modeStrong', close: 'modeClose' };

const UI = {
  game: null,
  raf: 0,
  lastTs: 0,
  thumbs: {},
  hudCache: {},
  selKey: '',

  init() {
    Save.load();
    setLang(detectLang());
    document.querySelectorAll('[data-lang]').forEach(b => (b.onclick = () => { setLang(b.dataset.lang); this.renderHub(); }));
    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => this.showTab(b.dataset.tab)));
    $('btn-reset').onclick = () => this.confirm(tr('resetTitle'), tr('resetText'), () => { Save.reset(); this.renderHub(); });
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
      $('hub-xptext').textContent = tr('xpMax', { xp: fmt(d.xp) });
    } else {
      const a = DORF_XP[lvl - 1], b = DORF_XP[lvl];
      $('hub-xpfill').style.width = ((d.xp - a) / (b - a)) * 100 + '%';
      $('hub-xptext').textContent = tr('xpNext', { xp: fmt(d.xp), next: fmt(b), lvl: lvl + 1 });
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
        ${rec.completed ? `<span class="badge">${tr('conquered')}</span>` : ''}
        <div class="lc-body">
          <div class="lc-num">${tr('campaignNum', { n: ['I','II','III','IV','V','VI','VII','VIII','IX','X'][i] })}</div>
          <h3>${L.name}</h3>
          <p class="lc-sub">${L.sub}</p>
          <div class="lc-meta">
            <span>⚔️ ${tr('waves', { n: L.waves })}${L.boss ? ' · ' + tr('boss') : ''}</span>
            <span class="stars">${stars}</span>
          </div>
          <div class="lc-meta"><span class="rec ${dorf < L.rec ? 'warn' : ''}">${tr('recommended', { n: L.rec })}</span></div>
        </div>
        ${unlocked ? '' : '<div class="lock">🔒</div>'}`;
      card.onclick = () => {
        if (!unlocked) return this.toast2(tr('levelLocked'));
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
      if (max) btn = `<button class="btn" disabled>${tr('maxedOut')}</button>`;
      else if (dorf < req) btn = `<button class="btn" disabled>${tr('needsDorf', { n: req })}</button>`;
      else btn = `<button class="btn primary" ${Save.data.coins < cost ? 'disabled' : ''}>${tr('build', { cost })}</button>`;
      card.innerHTML = `
        <div class="card-head"><div class="icon">${def.icon}</div>
          <div><h4>${def.name}</h4><div class="pips">${pips}</div></div></div>
        <p class="desc">${def.desc}</p>
        <div class="meta">${tr('current', { x: this.upgradeEffectText(key, lvl) })}</div>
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
    if (!lvl) return tr('noEffect');
    switch (key) {
      case 'schmiede': return tr('effSchmiede', { n: lvl * 10 });
      case 'schatz': return tr('effSchatz', { n: lvl * 40 });
      case 'palisade': return tr('effPalisade', { n: lvl * 4 });
      case 'uebung': return tr('effUebung', { n: lvl * 6 });
      case 'markt': return tr('effMarkt', { n: lvl * 10 });
      case 'zimmerei': return tr('effZimmerei', { n: lvl * 6 });
      case 'kraeuter': return tr('effKraeuter', { n: lvl * 10, m: lvl * 15 });
    }
    return '';
  },

  towerStatsLine(type, lvl) {
    const s = TOWERS[type].levels[lvl];
    const parts = [];
    if (s.dmg) parts.push(`${tr('statDmg')} <b>${s.dmg}</b>`);
    if (s.rate) parts.push(`${tr('statRate')} <b>${s.rate}/s</b>`);
    parts.push(`${tr('statRange')} <b>${s.range}</b>`);
    if (s.splash) parts.push(`${tr('statSplash')} <b>${s.splash}</b>`);
    if (s.slow) parts.push(`${tr('statSlow')} <b>${tr('pct', { n: Math.round(s.slow * 100) })}</b>`);
    if (s.burn) parts.push(`${tr('statBurn')} <b>${s.burn}/s</b>`);
    if (s.buff) parts.push(`${tr('statBonus')} <b>+${tr('pct', { n: Math.round(s.buff * 100) })}</b>`);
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
          <div><h4>${def.name}</h4><div class="meta">🪙 ${def.cost} ${tr('gold')} · ${tr(def.dtype === 'magic' ? 'dtMagic' : def.dtype === 'fire' ? 'dtFire' : def.dtype === 'phys' ? 'dtPhys' : 'dtSupport')}</div></div></div>
        <p class="desc">${def.desc}</p>
        <div class="statline">${this.towerStatsLine(type, 0)}</div>
        ${locked ? `<div class="req">${tr('unlockedAt', { n: def.unlock })}</div>` : ''}`;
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
      card.innerHTML = `<div class="card-head"><div class="icon">${ABILITY_ICON[key]}</div><div><h4>${a.name}</h4><div class="meta">${tr('cooldown', { n: a.cooldown })}</div></div></div>
        <p class="desc">${a.desc}</p>${locked ? `<div class="req">${tr('unlockedAt', { n: a.unlock })}</div>` : ''}`;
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
          <div><h4>${e.name}${e.boss ? ` <span style="color:#ff7a6a;font-size:12px">${tr('bossTag')}</span>` : ''}</h4></div></div>
        <p class="desc">${e.desc}</p>
        <div class="statline"><span>${tr('statHp')} <b>${e.hp}</b></span><span>${tr('statRate')} <b>${e.speed}</b></span><span>${tr('statArmor')} <b>${tr('pct', { n: Math.round(e.armor * 100) })}</b></span><span>${tr('statVillageDmg')} <b>${e.lives}</b></span></div>`;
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
    ctx.fillText(tr('villageLine', { lvl: dorf, n: total, kills: fmt(Save.data.totalKills) }), 12, h - 9);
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
    this.toast(tr('missionStart', { name: LEVELS[i].name, n: LEVELS[i].waves }));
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
    if (g.wave >= g.totalWaves) { label = tr('lastWaveRunning'); disabled = true; }
    else if (g.spawnQueue.length) { label = tr('romansMarching'); disabled = true; }
    else if (g.waveRunning) label = tr('callWave', { n: g.wave + 1 });
    else label = tr('startWaveN', { n: g.wave + 1 });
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
        head.textContent = tr('nextWave', { n: g.wave + 1 });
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
      } else wp.textContent = tr('lastWave');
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
      const t = !unlocked ? '🔒' : a.active > 0 ? tr('active', { n: Math.ceil(a.active) }) : a.cd > 0 ? Math.ceil(a.cd) + 's' : '';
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
        (unlocked ? `<span class="bcost">🪙 ${g.buildCost(type)}</span>` : `<span class="lockmsg">${tr('lockDorf', { n: def.unlock })}</span>`));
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
      b.title = tr('keyHint', { k: i === 0 ? 'Q' : 'W' });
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
          <p class="hint">${tr('buildHint')}</p>`;
      } else {
        panel.innerHTML = `<h3>${tr('commands')}</h3><p class="hint">${tr('commandsHint')}</p>`;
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
      rows += row(tr('statBonusDmg'), st.buff, nst && nst.buff, v => '+' + tr('pct', { n: Math.round(v * 100) }));
    } else {
      rows += row(tr('statDmg'), st.dmg, nst && nst.dmg, v => Math.round(v));
      rows += row(tr('statRate'), st.rate, nst && nst.rate, v => v.toFixed(2) + '/s');
    }
    rows += row(tr('statRange'), st.range / TILE, nst && nst.range / TILE, v => v.toFixed(1));
    if (st.splash) rows += row(tr('statSplash'), st.splash / TILE, nst && nst.splash / TILE, v => v.toFixed(1));
    if (st.slow) rows += row(tr('statSlow'), st.slow, nst && nst.slow, v => tr('pct', { n: Math.round(v * 100) }));
    if (st.burn) rows += row(tr('statBurn'), st.burn, nst && nst.burn, v => Math.round(v) + '/s');
    if (t.buff) rows += `<tr><td>${tr('statBardBonus')}</td><td style="color:#d9a8ff">+${tr('pct', { n: Math.round(t.buff * 100) })}</td></tr>`;
    if (t.type !== 'bard') rows += `<tr><td>${tr('statKills')}</td><td id="sel-kills">${t.kills}</td></tr>`;

    const cost = g.upgradeCost(t);
    const upLabel = chk.ok ? tr('upgrade', { cost }) : chk.reason;
    panel.innerHTML = `
      <div class="sel-head"><div class="sel-ico"></div><div><h3>${def.name}</h3><div class="sel-level">${tr('towerLevel', { a: t.level + 1, b: def.levels.length })}</div></div></div>
      <table>${rows}</table>
      ${t.type !== 'bard' ? `<div class="modes">${Object.entries(MODE_KEYS).map(([m, l]) => `<button data-mode="${m}" class="${t.mode === m ? 'on' : ''}">${tr(l)}</button>`).join('')}</div>` : ''}
      <div class="sel-actions">
        <button class="btn primary" id="sel-up">${upLabel}</button>
        <button class="btn red" id="sel-sell">${tr('dismiss', { v: g.sellValue(t) })}</button>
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
    this.confirm(tr('leaveTitle'), tr('leaveText', { xp: fmt(g.earnedXp), coins: fmt(g.earnedCoins) }), () => {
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
      <h2 class="${r.victory ? 'win' : 'lose'}">${r.victory ? tr('victory') : tr('defeat')}</h2>
      <p style="text-align:center">${r.victory
        ? (idx === LEVELS.length - 1 ? tr('finalWin') : tr('win'))
        : tr('lose', { n: r.wave })}</p>
      ${r.victory ? `<div class="bigstars">${stars}</div>` : ''}
      <div class="rewards">
        <span>${tr('rwKills')}</span><b>${r.kills}</b>
        <span>${tr('rwXp')}</span><b>+${fmt(r.xp)}</b>
        <span>${tr('rwCoins')}</span><b>+${fmt(r.coins)}</b>
        ${r.victory ? `<span>${tr('rwBonusXp')}${info.first ? tr('firstWin') : ''}</span><b>+${info.bonusXp}</b>
        <span>${tr('rwBonusCoins')}${info.first ? tr('firstWin') : ''}</span><b>+${info.bonusCoins}</b>` : ''}
      </div>
      ${info.after > info.before ? `<div class="levelup">${tr('levelUp', { n: info.after })}${news.length ? '<br>' + tr('newUnlocks', { list: news.join(', ') }) : ''}</div>` : ''}
      <div class="actions">
        <button class="btn" id="m-hub">${tr('toVillage')}</button>
        <button class="btn" id="m-retry">${tr('retry')}</button>
        ${hasNext ? `<button class="btn primary" id="m-next">${tr('nextCampaign')}</button>` : ''}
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
      <div class="actions"><button class="btn" id="c-no">${tr('cancel')}</button><button class="btn red" id="c-yes">${tr('yes')}</button></div>`);
    $('c-no').onclick = () => { this.hideModal(); onNo && onNo(); };
    $('c-yes').onclick = () => { this.hideModal(); onYes(); };
  },

  showHelp() {
    this.showModal(`
      <h2>${tr('title')}</h2>
      <p>${tr('helpIntro')}</p>
      <ul>${['help1', 'help2', 'help3', 'help4', 'help5', 'help6'].map(k => `<li>${tr(k)}</li>`).join('')}</ul>
      <p>${tr('helpTip')}</p>
      <div class="actions"><button class="btn primary" id="h-ok">${tr('helpOk')}</button></div>`);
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
    this.showModal(`<p style="text-align:center;font-weight:700">${msg}</p><div class="actions"><button class="btn" id="t-ok">${tr('ok')}</button></div>`);
    $('t-ok').onclick = () => this.hideModal();
  },
};

window.addEventListener('DOMContentLoaded', () => UI.init());
