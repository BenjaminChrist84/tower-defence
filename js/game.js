// ============================================================
//  Spiel-Engine: eine Mission
// ============================================================

const W = COLS * TILE;
const H = ROWS * TILE;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ---------- Wellen-Generator (deterministisch pro Level & Welle) ----------
function generateWave(levelIdx, w) {
  const L = LEVELS[levelIdx];
  const rng = mulberry32(levelIdx * 7919 + w * 131 + 17);
  const avail = Object.keys(L.enemies).filter(k => L.enemies[k] <= w);
  let budget = L.budget * (1 + (w - 1) * 0.55);
  const groups = [];
  let guard = 0;
  while (budget >= 1 && guard++ < 40) {
    const options = avail.filter(k => ENEMIES[k].cost <= budget);
    if (!options.length) break;
    // Neu eingeführte Gegnertypen etwas häufiger
    const weights = options.map(k => (L.enemies[k] === w ? 2.2 : 1) / Math.sqrt(ENEMIES[k].cost));
    let sum = weights.reduce((a, b) => a + b, 0);
    let pick = rng() * sum, type = options[0];
    for (let i = 0; i < options.length; i++) { pick -= weights[i]; if (pick <= 0) { type = options[i]; break; } }
    const def = ENEMIES[type];
    const maxCount = Math.floor(budget / def.cost);
    let count = Math.max(1, Math.min(maxCount, Math.round(3 + rng() * 6)));
    if (def.cost >= 7) count = Math.min(count, 1 + Math.floor(w / 6));
    groups.push({ type, count });
    budget -= count * def.cost;
  }
  if (w === L.waves && L.boss) groups.push({ type: L.boss, count: 1 });

  const spawns = [];
  let t = 0;
  groups.forEach(g => {
    const def = ENEMIES[g.type];
    for (let i = 0; i < g.count; i++) { spawns.push({ type: g.type, t }); t += def.spacing; }
    t += 1.6;
  });
  const summary = {};
  groups.forEach(g => (summary[g.type] = (summary[g.type] || 0) + g.count));
  return { spawns, summary };
}

// ---------- Pfad ----------
class Path {
  constructor(waypoints) {
    this.tiles = waypoints;
    this.pts = waypoints.map(([c, r]) => ({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE }));
    this.segs = [];
    let acc = 0;
    for (let i = 0; i < this.pts.length - 1; i++) {
      const a = this.pts[i], b = this.pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      this.segs.push({ a, b, len, start: acc, angle: Math.atan2(b.y - a.y, b.x - a.x) });
      acc += len;
    }
    this.len = acc;
  }
  posAt(d) {
    d = Math.max(0, Math.min(this.len, d));
    for (const s of this.segs) {
      if (d <= s.start + s.len) {
        const t = (d - s.start) / s.len;
        return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, angle: s.angle };
      }
    }
    const s = this.segs[this.segs.length - 1];
    return { x: s.b.x, y: s.b.y, angle: s.angle };
  }
}

function angleLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Spiel ----------
class Game {
  constructor(canvas, levelIdx, hooks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks || {};
    this.levelIdx = levelIdx;
    this.L = LEVELS[levelIdx];
    this.theme = THEMES[this.L.theme];
    this.mods = Save.modifiers();
    this.rewardMult = 1 + (this.L.hpMult - 1) * 0.35; // EP & Münzen
    this.goldMult = 1 + (this.L.hpMult - 1) * 0.15; // Gold in der Mission
    this.paths = this.L.paths.map(p => new Path(p));
    this.dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);

    this.buildGrid();
    this.renderBackground();

    this.gold = Math.round(this.L.startGold + this.mods.startGoldBonus);
    this.maxLives = 20 + this.mods.livesBonus;
    this.lives = this.maxLives;
    this.wave = 0;
    this.totalWaves = this.L.waves;
    this.waveRunning = false;
    this.spawnQueue = [];
    this.spawnCount = 0;
    this.enemies = [];
    this.towers = [];
    this.projectiles = [];
    this.effects = [];
    this.floaters = [];
    this.boars = [];
    this.time = 0;
    this.speed = 1;
    this.paused = false;
    this.over = false;
    this.result = null;
    this.earnedXp = 0;
    this.earnedCoins = 0;
    this.kills = 0;
    this.buildType = null;
    this.selected = null;
    this.hover = null;
    this.autoWave = false;
    this.autoTimer = 0;
    this.abilities = { potion: { cd: 0, active: 0 }, boars: { cd: 0 } };
    this.nextWaveInfo = generateWave(levelIdx, 1);
    this.nextId = 1;
  }

  // ----- Raster: 0 frei, 1 Weg, 2 Wasser, 3 blockiert, 4 Turm -----
  buildGrid() {
    this.grid = [];
    for (let r = 0; r < ROWS; r++) this.grid.push(new Array(COLS).fill(0));
    (this.L.water || []).forEach(([c, r, w, h]) => {
      for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) if (this.inBounds(x, y)) this.grid[y][x] = 2;
    });
    this.pathTiles = new Set();
    this.paths.forEach(p => {
      for (let i = 0; i < p.tiles.length - 1; i++) {
        let [c, r] = p.tiles[i];
        const [c2, r2] = p.tiles[i + 1];
        const dc = Math.sign(c2 - c), dr = Math.sign(r2 - r);
        while (true) {
          if (this.inBounds(c, r)) { this.grid[r][c] = 1; this.pathTiles.add(r * COLS + c); }
          if (c === c2 && r === r2) break;
          c += dc; r += dr;
        }
      }
    });
  }

  inBounds(c, r) { return c >= 0 && r >= 0 && c < COLS && r < ROWS; }

  renderBackground() {
    const dpr = this.dpr;
    const bg = makeCanvas(W * dpr, H * dpr);
    const g = bg.getContext('2d');
    g.scale(dpr, dpr);
    const th = this.theme;
    const rng = mulberry32(this.levelIdx * 999 + 3);

    g.fillStyle = th.grass; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2200; i++) {
      const x = rng() * W, y = rng() * H;
      g.fillStyle = rng() < 0.5 ? th.grass2 : 'rgba(255,255,255,0.06)';
      g.fillRect(x, y, 2 + rng() * 2, 2 + rng() * 2);
    }
    // feines Raster
    g.strokeStyle = 'rgba(0,0,0,0.045)'; g.lineWidth = 1;
    for (let c = 0; c <= COLS; c++) { g.beginPath(); g.moveTo(c * TILE + 0.5, 0); g.lineTo(c * TILE + 0.5, H); g.stroke(); }
    for (let r = 0; r <= ROWS; r++) { g.beginPath(); g.moveTo(0, r * TILE + 0.5); g.lineTo(W, r * TILE + 0.5); g.stroke(); }

    // Wasser
    const waterCol = th.water || '#3f7fb0';
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (this.grid[r][c] === 2 || (this.grid[r][c] === 1 && this.isWaterRect(c, r))) {
        g.fillStyle = waterCol; g.fillRect(c * TILE, r * TILE, TILE, TILE);
      }
    }
    if (this.L.theme === 'coast') {
      g.fillStyle = '#e3d29a'; g.fillRect(0, 2 * TILE - 6, W, 12);
    }
    for (let i = 0; i < 260; i++) {
      const c = Math.floor(rng() * COLS), r = Math.floor(rng() * ROWS);
      if (!this.isWaterRect(c, r)) continue;
      const x = c * TILE + rng() * TILE, y = r * TILE + rng() * TILE;
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 5, y - 3, x + 10, y); g.stroke();
    }

    // Wege
    this.paths.forEach(p => {
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath(); p.pts.forEach((pt, i) => (i ? g.lineTo(pt.x, pt.y) : g.moveTo(pt.x, pt.y)));
      g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 46; g.stroke();
      g.strokeStyle = th.path; g.lineWidth = 42; g.stroke();
      g.strokeStyle = th.path2; g.lineWidth = 30; g.stroke();
    });
    for (let i = 0; i < 500; i++) {
      const p = this.paths[i % this.paths.length];
      const pos = p.posAt(rng() * p.len);
      const ox = (rng() - 0.5) * 34, oy = (rng() - 0.5) * 34;
      g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.15)';
      g.beginPath(); g.arc(pos.x + ox, pos.y + oy, 1 + rng() * 1.8, 0, Math.PI * 2); g.fill();
    }
    // Brücken über Wasser
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (this.grid[r][c] === 1 && this.isWaterRect(c, r)) {
        const horiz = this.isPath(c - 1, r) || this.isPath(c + 1, r);
        g.save(); g.translate(c * TILE + TILE / 2, r * TILE + TILE / 2); if (!horiz) g.rotate(Math.PI / 2);
        g.fillStyle = '#8a6238'; g.fillRect(-TILE / 2, -20, TILE, 40);
        for (let k = -TILE / 2; k < TILE / 2; k += 8) { g.fillStyle = k % 16 === 0 ? '#9a7044' : '#7d5630'; g.fillRect(k, -20, 7, 40); }
        g.fillStyle = '#5a3a1e'; g.fillRect(-TILE / 2, -22, TILE, 3); g.fillRect(-TILE / 2, 19, TILE, 3);
        g.restore();
      }
    }

    // Dorf & Römerlager (Felder freihalten)
    const ends = [], starts = [];
    this.paths.forEach(p => {
      const e = p.pts[p.pts.length - 1], s = p.pts[0];
      const ex = clamp(e.x, 36, W - 36), ey = clamp(e.y, 36, H - 36);
      if (!ends.some(o => Math.hypot(o.x - ex, o.y - ey) < 10)) ends.push({ x: ex, y: ey });
      starts.push({ x: clamp(s.x, 10, W - 10), y: clamp(s.y, 22, H - 22) });
    });
    ends.forEach(e => {
      const c0 = Math.floor(e.x / TILE), r0 = Math.floor(e.y / TILE);
      for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++)
        if (this.inBounds(c, r) && this.grid[r][c] === 0) this.grid[r][c] = 3;
    });
    starts.forEach(s => {
      const c0 = Math.floor(s.x / TILE), r0 = Math.floor(s.y / TILE);
      for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++)
        if (this.inBounds(c, r) && this.grid[r][c] === 0) this.grid[r][c] = 3;
    });

    // Bäume, Felsen, Menhire
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (this.grid[r][c] !== 0) continue;
      if (rng() < th.deco) {
        this.grid[r][c] = 3;
        const x = c * TILE + TILE / 2 + (rng() - 0.5) * 8, y = r * TILE + TILE / 2 + (rng() - 0.5) * 8;
        const roll = rng();
        if (th.rocks && roll < 0.5) drawRock(g, x, y, rng);
        else if (th.stones && roll < 0.35) drawMenhir(g, x, y);
        else drawTree(g, x, y, th, rng);
      } else if (rng() < 0.25) {
        // kleine Deko (nicht blockierend)
        const x = c * TILE + rng() * TILE, y = r * TILE + rng() * TILE;
        if (th.snow) { g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(x, y, 6, 3, 0, 0, Math.PI * 2); g.fill(); }
        else {
          const cols = ['#e8d84a', '#f2f2f2', '#d86aa8', '#9ad0f0'];
          g.fillStyle = cols[Math.floor(rng() * cols.length)];
          for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + (rng() - 0.5) * 8, y + (rng() - 0.5) * 8, 1.6, 0, Math.PI * 2); g.fill(); }
        }
      }
    }
    // Blockierte Felder um Dorf/Lager haben keine Bäume – dort zeichnen wir die Gebäude
    starts.forEach(s => drawCamp(g, s.x, s.y));
    ends.forEach(e => drawVillage(g, e.x, e.y));
    this.villagePos = ends;
    this.bg = bg;
  }

  isWaterRect(c, r) {
    return (this.L.water || []).some(([x, y, w, h]) => c >= x && c < x + w && r >= y && r < y + h);
  }
  isPath(c, r) { return this.inBounds(c, r) && this.pathTiles.has(r * COLS + c); }

  // ----- Kosten & Werte -----
  buildCost(type) { return Math.round(TOWERS[type].cost * this.mods.costMult); }
  upgradeCost(t) {
    const next = TOWERS[t.type].levels[t.level + 1];
    return next ? Math.round(next.cost * this.mods.costMult) : null;
  }
  canUpgradeLevel(t) {
    if (t.level + 1 >= TOWERS[t.type].levels.length) return { ok: false, reason: 'Maximale Stufe' };
    if (t.level + 1 === 3 && this.mods.dorfLevel < MAX_LEVEL_DORF_REQ) return { ok: false, reason: `Benötigt Dorfstufe ${MAX_LEVEL_DORF_REQ}` };
    return { ok: true };
  }
  towerUnlocked(type) { return this.mods.dorfLevel >= TOWERS[type].unlock; }

  towerStats(t, level) {
    const def = TOWERS[t.type];
    const s = def.levels[level === undefined ? t.level : level];
    const potion = this.abilities.potion.active > 0;
    const buff = 1 + (t.buff || 0);
    return {
      dmg: (s.dmg || 0) * this.mods.dmgMult * buff * (potion ? 1.5 : 1),
      rate: (s.rate || 0) * (potion ? 1.25 : 1),
      range: s.range * this.mods.rangeMult * TILE,
      splash: (s.splash || 0) * TILE,
      slow: s.slow || 0,
      burn: (s.burn || 0) * this.mods.dmgMult * buff,
      buff: s.buff || 0,
    };
  }

  recalcBuffs() {
    const bards = this.towers.filter(t => t.type === 'bard');
    this.towers.forEach(t => {
      if (t.type === 'bard') { t.buff = 0; return; }
      let best = 0;
      bards.forEach(b => {
        const st = this.towerStats(b);
        if (Math.hypot(b.x - t.x, b.y - t.y) <= st.range + 1) best = Math.max(best, st.buff);
      });
      t.buff = best;
    });
  }

  // ----- Aktionen -----
  canBuild(c, r) { return this.inBounds(c, r) && this.grid[r][c] === 0; }

  towerAt(c, r) { return this.towers.find(t => t.c === c && t.r === r) || null; }

  placeTower(type, c, r) {
    if (!this.canBuild(c, r) || !this.towerUnlocked(type)) return false;
    const cost = this.buildCost(type);
    if (this.gold < cost) { this.flash('Nicht genug Gold!'); return false; }
    this.gold -= cost;
    const t = {
      id: this.nextId++, type, level: 0, c, r, x: c * TILE + TILE / 2, y: r * TILE + TILE / 2,
      cd: 0.2, angle: -Math.PI / 2, recoil: 1, mode: 'first', invested: cost, kills: 0, buff: 0,
    };
    this.towers.push(t);
    this.grid[r][c] = 4;
    this.recalcBuffs();
    this.addEffect('boom', t.x, t.y, { r: 26, color: 'rgba(255,230,150,', life: 0.35 });
    return t;
  }

  upgradeTower(t) {
    const chk = this.canUpgradeLevel(t);
    if (!chk.ok) { this.flash(chk.reason); return false; }
    const cost = this.upgradeCost(t);
    if (this.gold < cost) { this.flash('Nicht genug Gold!'); return false; }
    this.gold -= cost;
    t.level++;
    t.invested += cost;
    this.recalcBuffs();
    this.addEffect('boom', t.x, t.y, { r: 30, color: 'rgba(242,201,76,', life: 0.45 });
    this.addFloater(t.x, t.y - 20, 'Stufe ' + (t.level + 1) + '!', '#f2c94c');
    return true;
  }

  sellValue(t) { return Math.floor(t.invested * 0.7); }

  sellTower(t) {
    const v = this.sellValue(t);
    this.gold += v;
    this.towers = this.towers.filter(o => o !== t);
    this.grid[t.r][t.c] = 0;
    if (this.selected === t) this.selected = null;
    this.recalcBuffs();
    this.addFloater(t.x, t.y, '+' + v, '#f2c94c');
    this.addEffect('puff', t.x, t.y, { life: 0.5 });
  }

  startWave() {
    if (this.over || this.wave >= this.totalWaves || this.spawnQueue.length) return false;
    const early = this.waveRunning;
    this.wave++;
    const info = generateWave(this.levelIdx, this.wave);
    const hpMult = this.L.hpMult * (1 + 0.07 * (this.wave - 1));
    info.spawns.forEach(s => this.spawnQueue.push({ type: s.type, t: this.time + s.t + 0.4, hpMult }));
    this.spawnQueue.sort((a, b) => a.t - b.t);
    this.waveRunning = true;
    if (early) {
      const bonus = Math.round((10 + this.wave * 2) * this.goldMult);
      this.gold += bonus;
      this.flash(`Früher Angriff: +${bonus} Gold`);
    }
    this.nextWaveInfo = this.wave < this.totalWaves ? generateWave(this.levelIdx, this.wave + 1) : null;
    this.hooks.onWave && this.hooks.onWave(this.wave);
    return true;
  }

  useAbility(key) {
    const a = this.abilities[key];
    const def = ABILITIES[key];
    if (this.over || a.cd > 0 || this.mods.dorfLevel < def.unlock) return false;
    a.cd = def.cooldown * this.mods.cdMult;
    if (key === 'potion') {
      a.active = def.duration;
      this.towers.forEach(t => this.addEffect('boom', t.x, t.y, { r: 28, color: 'rgba(120,255,120,', life: 0.6 }));
      this.flash('Kräutertrank! Die Krieger sind gestärkt!');
    } else if (key === 'boars') {
      const dmg = 40 * this.L.hpMult * this.mods.boarMult;
      this.paths.forEach(p => {
        const hit = new Set();
        for (let i = 0; i < 4; i++) this.boars.push({ path: p, d: p.len + i * 26, speed: 6.5 * TILE, dmg, hit: new Set(), groupHit: hit, x: 0, y: 0, angle: 0 });
      });
      this.flash('Wildschwein-Ansturm!');
    }
    return true;
  }

  flash(text) { this.hooks.onMessage && this.hooks.onMessage(text); }

  addEffect(kind, x, y, o = {}) { this.effects.push(Object.assign({ kind, x, y, t: 0, life: 0.4 }, o)); }
  addFloater(x, y, text, color) { this.floaters.push({ x, y, text, color, t: 0, life: 1.0 }); }

  // ----- Gegner -----
  spawnEnemy(s) {
    const def = ENEMIES[s.type];
    const path = this.paths[this.spawnCount++ % this.paths.length];
    const pos = path.posAt(0);
    const hp = def.hp * s.hpMult;
    this.enemies.push({
      id: this.nextId++, type: s.type, def, hp, maxHp: hp, speed: def.speed, armor: def.armor,
      d: 0, path, x: pos.x, y: pos.y, angle: pos.angle, lane: (Math.random() - 0.5) * (def.boss ? 4 : 12),
      slowT: 0, slowF: 0, burnT: 0, burnDps: 0, healT: 1, alive: true, flashT: 0, phase: Math.random() * 6,
    });
  }

  damage(e, amount, dtype, tower) {
    if (!e.alive) return;
    let a = amount;
    if (dtype === 'phys') a *= 1 - e.armor;
    else if (dtype === 'fire') a *= 1 - e.armor * 0.5;
    e.hp -= a;
    e.flashT = 0.08;
    if (e.hp <= 0) this.killEnemy(e, tower);
  }

  killEnemy(e, tower) {
    e.alive = false;
    const def = e.def;
    const gold = Math.round(def.gold * this.goldMult * this.mods.killGoldMult);
    this.gold += gold;
    this.earnedXp += def.xp * this.rewardMult;
    this.earnedCoins += def.coins * this.rewardMult;
    this.kills++;
    if (tower) tower.kills++;
    this.addFloater(e.x, e.y - 12, '+' + gold, '#f2c94c');
    if (def.boss) this.addFloater(e.x, e.y - 30, `+${Math.round(def.coins * this.rewardMult)} Münzen`, '#ffe9a8');
    this.addEffect('puff', e.x, e.y, { life: 0.5, r: def.boss ? 30 : 14 });
  }

  // ----- Update -----
  update(dt) {
    if (this.over) return;
    this.time += dt;

    // Auto-Welle
    if (this.autoWave && !this.waveRunning && this.wave < this.totalWaves) {
      this.autoTimer += dt;
      if (this.autoTimer > 2.5) { this.autoTimer = 0; this.startWave(); }
    } else this.autoTimer = 0;

    while (this.spawnQueue.length && this.spawnQueue[0].t <= this.time) this.spawnEnemy(this.spawnQueue.shift());

    const ab = this.abilities;
    ab.potion.cd = Math.max(0, ab.potion.cd - dt);
    ab.potion.active = Math.max(0, ab.potion.active - dt);
    ab.boars.cd = Math.max(0, ab.boars.cd - dt);

    this.updateEnemies(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.updateBoars(dt);

    this.effects.forEach(f => (f.t += dt));
    this.effects = this.effects.filter(f => f.t < f.life);
    this.floaters.forEach(f => { f.t += dt; f.y -= 22 * dt; });
    this.floaters = this.floaters.filter(f => f.t < f.life);

    if (this.lives <= 0) return this.finish(false);

    if (this.waveRunning && !this.spawnQueue.length && !this.enemies.length) {
      this.waveRunning = false;
      if (this.wave >= this.totalWaves) return this.finish(true);
      const bonus = Math.round((15 + 4 * this.wave) * this.goldMult);
      this.gold += bonus;
      this.flash(`Welle ${this.wave} abgewehrt! +${bonus} Gold`);
    }
  }

  updateEnemies(dt) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      let sp = e.speed;
      if (e.slowT > 0) { e.slowT -= dt; sp *= 1 - e.slowF; if (e.slowT <= 0) e.slowF = 0; }
      e.d += sp * TILE * dt;
      e.flashT = Math.max(0, e.flashT - dt);
      if (e.d >= e.path.len) {
        e.alive = false;
        this.lives = Math.max(0, this.lives - e.def.lives);
        const v = this.villagePos[0];
        this.addEffect('boom', v.x, v.y, { r: 40, color: 'rgba(255,60,40,', life: 0.5 });
        this.flash(`${e.def.name} hat das Dorf erreicht! −${e.def.lives} Leben`);
        continue;
      }
      const pos = e.path.posAt(e.d);
      const nx = -Math.sin(pos.angle), ny = Math.cos(pos.angle);
      const tx = pos.x + nx * e.lane, ty = pos.y + ny * e.lane;
      const k = Math.min(1, dt * 10);
      e.x += (tx - e.x) * k; e.y += (ty - e.y) * k;
      e.angle = angleLerp(e.angle, pos.angle, Math.min(1, dt * 8));

      if (e.burnT > 0) {
        e.burnT -= dt;
        this.damage(e, e.burnDps * dt, 'true', e.burnSrc);
        if (Math.random() < dt * 8) this.addEffect('ember', e.x + (Math.random() - 0.5) * 10, e.y - 4, { life: 0.4 });
      }
      if (e.def.heal && e.alive) {
        e.healT -= dt;
        if (e.healT <= 0) {
          e.healT = 1;
          let healed = false;
          for (const o of this.enemies) {
            if (o.alive && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.y - e.y) < TILE * 1.7) {
              o.hp = Math.min(o.maxHp, o.hp + o.maxHp * e.def.heal);
              healed = true;
            }
          }
          if (healed) this.addEffect('heal', e.x, e.y, { r: TILE * 1.7, life: 0.5 });
        }
      }
    }
    this.enemies = this.enemies.filter(e => e.alive);
  }

  findTarget(t, range) {
    let best = null, bestScore = -Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = Math.hypot(e.x - t.x, e.y - t.y);
      if (dist > range) continue;
      let score;
      switch (t.mode) {
        case 'last': score = -e.d / e.path.len; break;
        case 'strong': score = e.hp; break;
        case 'close': score = -dist; break;
        default: score = e.d / e.path.len;
      }
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  updateTowers(dt) {
    for (const t of this.towers) {
      t.recoil = Math.min(1, t.recoil + dt * 2.5);
      if (t.type === 'bard') {
        t.noteT = (t.noteT || 0) - dt;
        if (t.noteT <= 0 && this.waveRunning) { t.noteT = 0.7; this.addEffect('note', t.x + (Math.random() - 0.5) * 20, t.y - 10, { life: 1.2 }); }
        continue;
      }
      const st = this.towerStats(t);
      t.cd -= dt;
      const target = this.findTarget(t, st.range);
      if (!target) continue;
      const want = Math.atan2(target.y - t.y, target.x - t.x);
      t.angle = angleLerp(t.angle, want, Math.min(1, dt * 12));
      if (t.cd <= 0) {
        t.cd = 1 / st.rate;
        t.recoil = 0;
        this.fire(t, target, st);
      }
    }
  }

  fire(t, target, st) {
    const def = TOWERS[t.type];
    const sx = t.x + Math.cos(t.angle) * 14, sy = t.y + Math.sin(t.angle) * 14;
    const speed = def.projSpeed * TILE;
    const p = {
      kind: def.projectile, x: sx, y: sy, sx, sy, target, tx: target.x, ty: target.y, speed,
      dmg: st.dmg, dtype: def.dtype, splash: st.splash, slow: st.slow, burn: st.burn, tower: t, angle: t.angle,
      ballistic: st.splash > 0, travel: 0, total: 1,
    };
    if (p.ballistic) {
      // Zielposition vorausberechnen
      const dist = Math.hypot(target.x - sx, target.y - sy);
      const flight = dist / speed;
      const sp = target.speed * (target.slowT > 0 ? 1 - target.slowF : 1);
      const pred = target.path.posAt(target.d + sp * TILE * flight);
      p.tx = pred.x; p.ty = pred.y;
      p.total = Math.max(1, Math.hypot(p.tx - sx, p.ty - sy));
    }
    this.projectiles.push(p);
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      if (!p.ballistic && p.target.alive) { p.tx = p.target.x; p.ty = p.target.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;
      p.angle = Math.atan2(dy, dx);
      if (dist <= step) {
        p.done = true;
        this.hit(p);
      } else {
        p.x += (dx / dist) * step; p.y += (dy / dist) * step;
        p.travel += step;
      }
    }
    this.projectiles = this.projectiles.filter(p => !p.done);
  }

  hit(p) {
    if (p.splash > 0) {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - p.tx, e.y - p.ty) <= p.splash) {
          this.damage(e, p.dmg, p.dtype, p.tower);
          if (p.burn && e.alive) { e.burnDps = e.burnT > 0 ? Math.max(e.burnDps, p.burn) : p.burn; e.burnT = 3; e.burnSrc = p.tower; }
        }
      }
      if (p.kind === 'firepot') this.addEffect('boom', p.tx, p.ty, { r: p.splash, color: 'rgba(255,140,40,', life: 0.4 });
      else this.addEffect('boom', p.tx, p.ty, { r: p.splash, color: 'rgba(160,140,110,', life: 0.35 });
    } else if (p.target.alive) {
      const e = p.target;
      this.damage(e, p.dmg, p.dtype, p.tower);
      if (p.slow && e.alive) {
        const s = e.def.boss ? p.slow * 0.5 : p.slow;
        e.slowF = Math.max(e.slowF, s); e.slowT = 1.6;
      }
      if (p.kind === 'magic') this.addEffect('spark', e.x, e.y, { life: 0.3, color: '#9cf07a' });
      else this.addEffect('spark', e.x, e.y, { life: 0.2, color: '#fff3c4' });
    }
  }

  updateBoars(dt) {
    for (const b of this.boars) {
      b.d -= b.speed * dt;
      const pos = b.path.posAt(b.d);
      b.x = pos.x; b.y = pos.y; b.angle = pos.angle + Math.PI;
      if (b.d > b.path.len) continue;
      for (const e of this.enemies) {
        if (!e.alive || e.path !== b.path || b.hit.has(e.id)) continue;
        if (Math.abs(e.d - b.d) < 22) {
          b.hit.add(e.id);
          this.damage(e, b.dmg, 'true', null);
          if (e.alive) { e.slowF = Math.max(e.slowF, 0.5); e.slowT = 1; }
          this.addEffect('spark', e.x, e.y, { life: 0.25, color: '#ffcf7a' });
        }
      }
    }
    this.boars = this.boars.filter(b => b.d > -30);
  }

  finish(victory) {
    this.over = true;
    let stars = 0;
    if (victory) {
      const ratio = this.lives / this.maxLives;
      stars = ratio >= 1 ? 3 : ratio >= 0.5 ? 2 : 1;
    }
    this.result = {
      victory, stars, kills: this.kills, wave: this.wave,
      xp: Math.round(this.earnedXp), coins: Math.floor(this.earnedCoins), lives: this.lives, maxLives: this.maxLives,
    };
    this.hooks.onEnd && this.hooks.onEnd(this.result);
  }

  // ----- Eingabe -----
  tileFromEvent(ev) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * (W / rect.width);
    const y = (ev.clientY - rect.top) * (H / rect.height);
    return { c: Math.floor(x / TILE), r: Math.floor(y / TILE), x, y };
  }

  handleClick(ev) {
    if (this.over) return;
    const { c, r } = this.tileFromEvent(ev);
    if (!this.inBounds(c, r)) return;
    const existing = this.towerAt(c, r);
    if (this.buildType && !existing) {
      if (this.canBuild(c, r)) {
        const t = this.placeTower(this.buildType, c, r);
        if (t && !ev.shiftKey) { this.buildType = null; this.selected = t; }
      } else this.flash('Hier kann nicht gebaut werden.');
    } else {
      this.buildType = null;
      this.selected = existing;
    }
    this.hooks.onSelect && this.hooks.onSelect();
  }

  // ----- Zeichnen -----
  render() {
    const ctx = this.ctx;
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.bg, 0, 0, W, H);
    const time = this.time;

    // Bauvorschau
    if (this.hover && this.inBounds(this.hover.c, this.hover.r)) {
      const { c, r } = this.hover;
      const x = c * TILE, y = r * TILE;
      if (this.buildType) {
        const ok = this.canBuild(c, r);
        ctx.fillStyle = ok ? 'rgba(120,255,120,0.25)' : 'rgba(255,80,80,0.3)';
        ctx.fillRect(x, y, TILE, TILE);
        if (ok) {
          const range = TOWERS[this.buildType].levels[0].range * this.mods.rangeMult * TILE;
          circle(ctx, x + TILE / 2, y + TILE / 2, range, 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0.55)', 1.5);
          ctx.save(); ctx.globalAlpha = 0.6; ctx.translate(x + TILE / 2, y + TILE / 2);
          drawTower(ctx, this.buildType, 0, -Math.PI / 2, time, 1);
          ctx.restore();
        }
      } else if (this.towerAt(c, r) || this.canBuild(c, r)) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
      }
    }

    // Reichweite der Auswahl
    if (this.selected) {
      const st = this.towerStats(this.selected);
      const col = this.selected.type === 'bard' ? 'rgba(200,140,255,' : 'rgba(255,255,255,';
      circle(ctx, this.selected.x, this.selected.y, st.range, col + '0.10)', col + '0.6)', 1.5);
    }

    // Türme
    const potion = this.abilities.potion.active > 0;
    for (const t of this.towers) {
      ctx.save(); ctx.translate(t.x, t.y);
      if (potion) circle(ctx, 0, 0, 23 + Math.sin(time * 8) * 2, 'rgba(120,255,120,0.18)');
      if (t.buff > 0) circle(ctx, 0, 0, 22.5, null, 'rgba(200,140,255,0.6)', 1.5);
      drawTower(ctx, t.type, t.level, t.angle, time, t.recoil);
      if (t === this.selected) circle(ctx, 0, 0, 24, null, '#fff', 2);
      ctx.restore();
    }

    // Gegner
    const sorted = this.enemies.slice().sort((a, b) => a.y - b.y);
    for (const e of sorted) {
      ctx.save(); ctx.translate(e.x, e.y);
      drawEnemy(ctx, e.type, e.angle, time + e.phase);
      if (e.flashT > 0) circle(ctx, 0, 0, e.def.boss ? 22 : 11, 'rgba(255,255,255,0.45)');
      if (e.slowT > 0) circle(ctx, 0, 0, e.def.boss ? 24 : 13, null, 'rgba(140,255,120,0.8)', 1.5);
      ctx.restore();
      // Lebensbalken
      const bw = e.def.boss ? 44 : 24, by = e.y - (e.def.boss ? 32 : 18);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - bw / 2 - 1, by - 1, bw + 2, 5);
      const ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = ratio > 0.5 ? '#6fd04a' : ratio > 0.25 ? '#e8c43a' : '#e0452c';
      ctx.fillRect(e.x - bw / 2, by, bw * ratio, 3);
    }

    // Wildschweine
    for (const b of this.boars) {
      if (b.d > b.path.len) continue;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.angle);
      ellipse(ctx, 0, 3, 14, 8, 'rgba(0,0,0,0.25)');
      ellipse(ctx, 0, 0, 13, 7.5, '#5a3a22', '#2e1d10', 1);
      ellipse(ctx, 12, 0, 5.5, 4.5, '#4a2e18');
      line(ctx, 15, -3, 19, -5, '#f4ecd8', 2); line(ctx, 15, 3, 19, 5, '#f4ecd8', 2);
      line(ctx, -4, -6, 6, -6, '#2e1d10', 2);
      ctx.restore();
    }

    // Geschosse
    for (const p of this.projectiles) {
      let hOff = 0;
      if (p.ballistic) hOff = -Math.sin(Math.min(1, p.travel / p.total) * Math.PI) * 26;
      ctx.save(); ctx.translate(p.x, p.y + hOff); ctx.rotate(p.angle);
      switch (p.kind) {
        case 'spear': line(ctx, -12, 0, 8, 0, '#6b4423', 2.2); ctx.beginPath(); ctx.moveTo(8, -2.5); ctx.lineTo(14, 0); ctx.lineTo(8, 2.5); ctx.fillStyle = '#d0d4d8'; ctx.fill(); break;
        case 'arrow': line(ctx, -9, 0, 6, 0, '#d8c8a0', 1.5); line(ctx, -9, 0, -6, -2, '#c0392b', 1.5); line(ctx, -9, 0, -6, 2, '#c0392b', 1.5); break;
        case 'stone':
          if (p.ballistic) { ctx.rotate(-p.angle); ellipse(ctx, 0, -hOff, 5, 2.5, 'rgba(0,0,0,0.2)'); }
          circle(ctx, 0, 0, 5, '#8a8a80', '#4a4a44', 1); break;
        case 'magic': circle(ctx, 0, 0, 7, 'rgba(140,255,120,0.3)'); circle(ctx, 0, 0, 3.5, '#d4ffc0'); break;
        case 'firepot':
          ctx.rotate(-p.angle);
          ellipse(ctx, 0, -hOff, 5, 2.5, 'rgba(0,0,0,0.2)');
          circle(ctx, 0, 0, 5, '#9a5a32', '#5a2e16', 1);
          circle(ctx, 0, -4, 3.5 + Math.sin(time * 30), '#ff9a2a'); circle(ctx, 0, -4, 1.8, '#ffe07a');
          break;
      }
      ctx.restore();
    }

    // Effekte
    for (const f of this.effects) {
      const k = f.t / f.life;
      if (f.kind === 'boom') {
        circle(ctx, f.x, f.y, f.r * (0.4 + 0.6 * k), f.color + (0.45 * (1 - k)) + ')', f.color + (0.8 * (1 - k)) + ')', 2);
      } else if (f.kind === 'puff') {
        const r = f.r || 14;
        for (let i = 0; i < 5; i++) {
          const a = i * 1.26;
          circle(ctx, f.x + Math.cos(a) * r * k, f.y + Math.sin(a) * r * k, 5 * (1 - k) + 1, `rgba(220,210,190,${0.6 * (1 - k)})`);
        }
      } else if (f.kind === 'spark') {
        ctx.globalAlpha = 1 - k;
        for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; line(ctx, f.x, f.y, f.x + Math.cos(a) * 8 * k + Math.cos(a) * 2, f.y + Math.sin(a) * 8 * k + Math.sin(a) * 2, f.color, 2); }
        ctx.globalAlpha = 1;
      } else if (f.kind === 'heal') {
        circle(ctx, f.x, f.y, f.r * k, null, `rgba(255,220,90,${0.7 * (1 - k)})`, 2);
      } else if (f.kind === 'ember') {
        circle(ctx, f.x, f.y - k * 12, 2.5 * (1 - k) + 0.5, `rgba(255,${150 + 80 * (1 - k)},40,${1 - k})`);
      } else if (f.kind === 'note') {
        ctx.globalAlpha = 1 - k; ctx.fillStyle = '#e8c8ff'; ctx.font = 'bold 16px serif';
        ctx.fillText('♪', f.x + Math.sin(k * 8) * 5, f.y - k * 30); ctx.globalAlpha = 1;
      }
    }

    // Schwebende Texte
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px "Alegreya Sans", system-ui, sans-serif';
    for (const f of this.floaters) {
      ctx.globalAlpha = 1 - f.t / f.life;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';

    if (potion) { ctx.fillStyle = 'rgba(120,255,120,0.05)'; ctx.fillRect(0, 0, W, H); }
  }
}
