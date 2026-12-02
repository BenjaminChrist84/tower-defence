// ============================================================
//  Zeichenfunktionen (alles prozedural auf Canvas)
// ============================================================

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function circle(ctx, x, y, r, fill, stroke, lw) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}

function ellipse(ctx, x, y, rx, ry, fill, stroke, lw) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}

function rrect(ctx, x, y, w, h, r, fill, stroke, lw) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}

function line(ctx, x1, y1, x2, y2, color, lw) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw || 1;
  ctx.stroke();
}

// ---------------------------------------------------------------
//  Gallische Verteidiger
// ---------------------------------------------------------------
const TIER_RING = [null, '#c07a3a', '#d6dde3', '#f2c94c'];

function drawTowerBase(ctx, type, level) {
  // Schatten
  ellipse(ctx, 2, 4, 21, 19, 'rgba(0,0,0,0.25)');
  if (type === 'spear' || type === 'archer') {
    circle(ctx, 0, 0, 20, '#7a5530', '#4d331b', 2);
    circle(ctx, 0, 0, 14, '#946a3e');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      circle(ctx, Math.cos(a) * 18, Math.sin(a) * 18, 3.2, '#8d6438', '#4d331b', 1);
      circle(ctx, Math.cos(a) * 18 - 0.8, Math.sin(a) * 18 - 0.8, 1.2, '#b58855');
    }
  } else if (type === 'sling') {
    circle(ctx, 0, 0, 20, '#8b8b80', '#55554d', 2);
    const r = mulberry32(7);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const g = 120 + Math.floor(r() * 50);
      circle(ctx, Math.cos(a) * 16, Math.sin(a) * 16, 4 + r() * 1.5, `rgb(${g},${g},${g - 8})`, '#4a4a44', 1);
    }
    circle(ctx, 0, 0, 11, '#7d6b4d');
  } else if (type === 'druid') {
    circle(ctx, 0, 0, 20, '#3f6e35', '#2a4a24', 2);
    circle(ctx, 0, 0, 13, '#4f8a42');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      ellipse(ctx, Math.cos(a) * 17, Math.sin(a) * 17, 4, 4, '#a3a39a', '#55554d', 1);
      circle(ctx, Math.cos(a) * 17 - 1, Math.sin(a) * 17 - 1, 1.5, '#c8c8be');
    }
  } else if (type === 'fire') {
    circle(ctx, 0, 0, 20, '#8a4b2e', '#4f2716', 2);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      rrect(ctx, Math.cos(a) * 15 - 4, Math.sin(a) * 15 - 3, 8, 6, 1.5, '#a65c37', '#5c2e18', 1);
    }
    circle(ctx, 0, 0, 10, '#5a3322');
    circle(ctx, -9, 9, 4, '#e8742a');
    circle(ctx, -9, 9, 2, '#ffd36b');
  } else if (type === 'bard') {
    rrect(ctx, -19, -19, 38, 38, 6, '#7a5530', '#4d331b', 2);
    for (let i = -14; i <= 14; i += 7) line(ctx, -18, i, 18, i, '#5e4024', 1);
    rrect(ctx, -12, -12, 24, 24, 4, '#6b3d7a');
    line(ctx, -12, 0, 12, 0, '#e2c35b', 2);
    line(ctx, 0, -12, 0, 12, '#e2c35b', 2);
  }
  if (level > 0) circle(ctx, 0, 0, 20.5, null, TIER_RING[level], 2.5);
}

const TUNIC = {
  spear: ['#2f6db0', '#e0c25a'],
  archer: ['#3f7d3a', '#a7c65a'],
  sling: ['#8a5a2b', '#d0a060'],
  druid: ['#eeeee6', '#c9c9bd'],
  fire: ['#b8432a', '#f0a040'],
  bard: ['#7b3f8f', '#e0c25a'],
};
const HAIR = { spear: '#e3b23c', archer: '#c4612f', sling: '#7a4a24', druid: '#f2f2f2', fire: '#d47a2c', bard: '#e3b23c' };

function drawGaul(ctx, type, level, angle, time, recoil) {
  ctx.save();
  ctx.rotate(angle);
  const [c1, c2] = TUNIC[type];
  // Waffe hinter dem Körper
  if (type === 'spear') {
    if (recoil < 0.5) {
      line(ctx, -10, 9, 20, 9, '#6b4423', 2.5);
      ctx.beginPath(); ctx.moveTo(20, 6.5); ctx.lineTo(27, 9); ctx.lineTo(20, 11.5); ctx.closePath();
      ctx.fillStyle = '#c9cdd1'; ctx.fill();
    }
    // Rundschild links
    circle(ctx, 2, -10, 7, '#a33b2a', '#5b1e14', 1.5);
    circle(ctx, 2, -10, 3.5, null, '#e0c25a', 1.2);
    circle(ctx, 2, -10, 1.6, '#c9cdd1');
  } else if (type === 'archer') {
    ctx.beginPath(); ctx.arc(4, 0, 13, -1.15, 1.15);
    ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 2.5; ctx.stroke();
    const pull = recoil < 0.3 ? 0 : 4;
    ctx.beginPath(); ctx.moveTo(4 + Math.cos(-1.15) * 13, Math.sin(-1.15) * 13);
    ctx.lineTo(-2 - pull, 0); ctx.lineTo(4 + Math.cos(1.15) * 13, Math.sin(1.15) * 13);
    ctx.strokeStyle = '#eee'; ctx.lineWidth = 0.8; ctx.stroke();
    if (recoil >= 0.3) line(ctx, -2 - pull, 0, 18, 0, '#d8c8a0', 1.5);
    // Köcher
    rrect(ctx, -13, -9, 6, 14, 2, '#6b4423');
  } else if (type === 'sling') {
    const a = time * 14;
    const sx = 8 + Math.cos(a) * 9, sy = 8 + Math.sin(a) * 9;
    line(ctx, 6, 8, sx, sy, '#c8b890', 1.2);
    if (recoil >= 0.4) circle(ctx, sx, sy, 3, '#8a8a80', '#444', 1);
    circle(ctx, -4, -12, 3, '#8a8a80');
    circle(ctx, -8, -12, 2.6, '#9a9a90');
  } else if (type === 'druid') {
    line(ctx, -8, 10, 16, 10, '#6b4423', 2.5);
    const glow = 4 + Math.sin(time * 5) * 1;
    circle(ctx, 17, 10, glow + 3, 'rgba(140,255,120,0.25)');
    circle(ctx, 17, 10, glow, '#9cf07a');
    // goldene Sichel
    ctx.beginPath(); ctx.arc(8, -10, 6, -1.8, 1.0); ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 2; ctx.stroke();
  } else if (type === 'fire') {
    if (recoil >= 0.4) {
      circle(ctx, 14, 7, 6, '#9a5a32', '#5a2e16', 1.2);
      const f = Math.sin(time * 20) * 1.5;
      circle(ctx, 14, 4 + f * 0.3, 3.5, '#ff9a2a');
      circle(ctx, 14, 3.5, 1.8, '#ffe07a');
    }
    // Tontöpfe am Boden
    circle(ctx, -12, -11, 4, '#9a5a32', '#5a2e16', 1);
    circle(ctx, -6, -14, 3.5, '#9a5a32', '#5a2e16', 1);
  } else if (type === 'bard') {
    // Carnyx (keltisches Kriegshorn)
    ctx.beginPath(); ctx.moveTo(-4, 8); ctx.quadraticCurveTo(8, 16, 20, 6);
    ctx.strokeStyle = '#c9a03a'; ctx.lineWidth = 3; ctx.stroke();
    circle(ctx, 21, 5, 4.5, '#c9a03a', '#7a5a1a', 1);
    circle(ctx, 22.5, 4, 1, '#222');
  }
  // Körper
  ellipse(ctx, 0, 0, 8, 11, c1, 'rgba(0,0,0,0.45)', 1.2);
  // Karomuster
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, 8, 11, 0, 0, Math.PI * 2); ctx.clip();
  for (let i = -12; i <= 12; i += 5) { line(ctx, -9, i, 9, i, c2, 1); }
  for (let i = -8; i <= 8; i += 5) { line(ctx, i, -12, i, 12, c2, 0.8); }
  ctx.restore();
  // Kopf
  if (type === 'druid') {
    circle(ctx, -1, 0, 7, '#eeeee6', '#a9a99c', 1);
    circle(ctx, 2, 0, 4.5, '#f0c8a0');
    // Mistelkranz
    for (let i = 0; i < 6; i++) { const a = -1.8 + i * 0.7; circle(ctx, -1 + Math.cos(a) * 6.5, Math.sin(a) * 6.5, 1.5, '#5fae3a'); }
    // langer Bart
    ellipse(ctx, 7, 0, 3.5, 3, '#f5f5f5');
  } else {
    circle(ctx, 0, 0, 6, '#f0c8a0', 'rgba(0,0,0,0.35)', 1);
    // Haare + Zöpfe
    ctx.beginPath(); ctx.arc(0, 0, 6, Math.PI * 0.55, Math.PI * 1.45); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = HAIR[type]; ctx.fill();
    line(ctx, -3, -5, -6, -10, HAIR[type], 2.5);
    line(ctx, -3, 5, -6, 10, HAIR[type], 2.5);
    // Schnurrbart
    line(ctx, 4.5, -3, 6, 3, HAIR[type], 1.8);
    if (type === 'spear' && level >= 2) {
      // Helm
      ctx.beginPath(); ctx.arc(0, 0, 6.3, Math.PI * 0.6, Math.PI * 1.4, true);
      ctx.strokeStyle = level >= 3 ? '#f2c94c' : '#b8bec4'; ctx.lineWidth = 2.5; ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTower(ctx, type, level, angle, time, recoil) {
  drawTowerBase(ctx, type, level);
  drawGaul(ctx, type, level, angle, time, recoil === undefined ? 1 : recoil);
  // Stufen-Punkte
  for (let i = 0; i <= level; i++) {
    const x = -((level) * 5) / 2 + i * 5;
    circle(ctx, x, 17, 2.2, '#f2c94c', '#6a4a10', 1);
  }
}

// ---------------------------------------------------------------
//  Römer
// ---------------------------------------------------------------
function drawRomanSoldier(ctx, opts) {
  const { body = '#a82a24', armor = '#b0b6bc', crest = '#c0392b', crossCrest = false, shield = true, scale = 1, head = 'helmet' } = opts;
  ctx.save();
  ctx.scale(scale, scale);
  if (opts.cape) { ctx.beginPath(); ctx.arc(-3, 0, 10, Math.PI * 0.5, Math.PI * 1.5); ctx.fillStyle = opts.cape; ctx.fill(); }
  // Pilum
  if (opts.pilum !== false) line(ctx, -8, -9, 15, -9, '#6b4423', 1.8), line(ctx, 15, -9, 19, -9, '#ccc', 1.4);
  // Körper
  ellipse(ctx, 0, 0, 7, 9.5, body, 'rgba(0,0,0,0.5)', 1);
  // Schienenpanzer
  for (let i = -6; i <= 6; i += 3) line(ctx, -5, i, 5, i, armor, 1.4);
  // Schild
  if (shield === 'round') {
    circle(ctx, 7, 6, 5.5, '#b9893c', '#5b3a14', 1.2);
    circle(ctx, 7, 6, 1.5, '#ddd');
  } else if (shield) {
    rrect(ctx, 6, -10, 5, 20, 2, '#b3261e', '#f2c94c', 1.2);
    circle(ctx, 8.5, 0, 1.8, '#f2c94c');
  }
  // Kopf
  if (head === 'wolf') {
    circle(ctx, 0, 0, 5.5, '#7a5a3a', '#3e2a18', 1);
    circle(ctx, 3, -3.5, 1.5, '#5a3e24'); circle(ctx, 3, 3.5, 1.5, '#5a3e24');
  } else if (head === 'lion') {
    circle(ctx, 0, 0, 6, '#c8963c', '#6a4a14', 1);
    circle(ctx, 2, 0, 3, '#d8aa50');
  } else {
    circle(ctx, 0, 0, 5.5, armor, 'rgba(0,0,0,0.5)', 1);
    if (crossCrest) line(ctx, 0, -7, 0, 7, crest, 3.5);
    else line(ctx, -5, 0, 3, 0, crest, 3);
  }
  ctx.restore();
}

function drawHorse(ctx, color, mane) {
  ellipse(ctx, 0, 0, 15, 6.5, color, 'rgba(0,0,0,0.5)', 1);
  ellipse(ctx, 15, 0, 5.5, 3.6, color, 'rgba(0,0,0,0.5)', 1);
  line(ctx, -15, 0, -21, 0, mane, 2.5);
  line(ctx, 4, 0, 13, 0, mane, 2);
}

function drawEnemy(ctx, type, angle, time) {
  ctx.save();
  ctx.rotate(angle);
  const bob = Math.sin(time * 10) * 0.8;
  ctx.translate(bob, 0);
  ellipse(ctx, 1, 3, 10, 9, 'rgba(0,0,0,0.22)');
  switch (type) {
    case 'legionary':
      drawRomanSoldier(ctx, {});
      break;
    case 'velites':
      drawRomanSoldier(ctx, { body: '#c9b48a', armor: '#8a7a5a', shield: 'round', head: 'wolf', scale: 0.9 });
      break;
    case 'eques':
      drawHorse(ctx, '#6b4423', '#2e1d0e');
      ctx.save(); ctx.translate(-1, 0);
      drawRomanSoldier(ctx, { shield: false, pilum: false, scale: 0.85, crest: '#e0c25a' });
      ctx.restore();
      ellipse(ctx, 0, -8, 6, 3, '#b3261e', '#f2c94c', 1);
      break;
    case 'testudo': {
      ellipse(ctx, 0, 3, 18, 16, 'rgba(0,0,0,0.2)');
      for (let gx = -1; gx <= 1; gx++)
        for (let gy = -1; gy <= 1; gy++) {
          rrect(ctx, gx * 10 - 5, gy * 10 - 5, 10, 10, 1.5, '#a52a24', '#f2c94c', 1);
          circle(ctx, gx * 10, gy * 10, 1.4, '#f2c94c');
        }
      rrect(ctx, 14, -15, 3, 30, 1, '#8e2019', '#f2c94c', 1);
      break;
    }
    case 'aquilifer':
      drawRomanSoldier(ctx, { head: 'lion', shield: 'round', pilum: false });
      line(ctx, -2, 7, 6, 7, '#6b4423', 2);
      ctx.save(); ctx.translate(5, 7);
      ctx.fillStyle = '#f2c94c'; ctx.strokeStyle = '#8a6a10'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(3, -2); ctx.lineTo(6, 0); ctx.lineTo(3, 2); ctx.lineTo(0, 7); ctx.lineTo(1, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      break;
    case 'centurio':
      drawRomanSoldier(ctx, { armor: '#d0d6dc', crossCrest: true, crest: '#e23a2a', cape: '#8e1d17', scale: 1.25, pilum: false });
      line(ctx, 3, 10, 16, 12, '#7a5a2a', 2);
      break;
    case 'ram':
      ellipse(ctx, 2, 4, 26, 16, 'rgba(0,0,0,0.25)');
      rrect(ctx, -12, -17, 6, 5, 1, '#333'); rrect(ctx, 8, -17, 6, 5, 1, '#333');
      rrect(ctx, -12, 12, 6, 5, 1, '#333'); rrect(ctx, 8, 12, 6, 5, 1, '#333');
      rrect(ctx, -22, -13, 42, 26, 3, '#7a5230', '#3e2614', 1.5);
      for (let i = -9; i <= 9; i += 4.5) line(ctx, -21, i, 19, i, '#5e3d20', 1);
      line(ctx, -22, 0, 20, 0, '#4a2e16', 2.5);
      rrect(ctx, 16, -4, 12, 8, 2, '#8a8e93', '#4a4e53', 1.5);
      circle(ctx, 28, 0, 4.5, '#6a6e73', '#3a3e43', 1);
      break;
    case 'legatus':
      ctx.scale(1.25, 1.25);
      drawHorse(ctx, '#e8e4dc', '#b8b2a6');
      ctx.save(); ctx.translate(-2, 0);
      drawRomanSoldier(ctx, { body: '#7a2a8e', armor: '#f2c94c', crest: '#e23a2a', crossCrest: true, cape: '#5e1d70', shield: false, pilum: false });
      ctx.restore();
      break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------
//  Karten-Elemente
// ---------------------------------------------------------------
function drawTree(ctx, x, y, theme, r) {
  const s = 0.8 + r() * 0.4;
  if (theme.snow) {
    ellipse(ctx, x + 3, y + 5, 14 * s, 10 * s, 'rgba(0,0,0,0.18)');
    for (let i = 3; i >= 1; i--) {
      ctx.beginPath();
      const rr = 6 * i * s;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const rad = k % 2 === 0 ? rr : rr * 0.6;
        ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = i === 3 ? '#2b4a36' : i === 2 ? '#35583f' : '#40664a'; ctx.fill();
    }
    circle(ctx, x - 3, y - 3, 3 * s, '#f4f8fb'); circle(ctx, x + 4, y + 2, 2.5 * s, '#f4f8fb'); circle(ctx, x - 5, y + 6, 2 * s, '#f4f8fb');
    return;
  }
  ellipse(ctx, x + 4, y + 6, 16 * s, 11 * s, 'rgba(0,0,0,0.2)');
  const base = theme.tree;
  circle(ctx, x - 6 * s, y + 2 * s, 9 * s, base);
  circle(ctx, x + 6 * s, y + 3 * s, 9 * s, base);
  circle(ctx, x, y - 5 * s, 10 * s, base);
  circle(ctx, x - 2 * s, y - 6 * s, 5 * s, 'rgba(255,255,255,0.08)');
  circle(ctx, x + 3 * s, y - 2 * s, 4 * s, 'rgba(255,255,255,0.06)');
}

function drawRock(ctx, x, y, r) {
  const s = 0.7 + r() * 0.5;
  ellipse(ctx, x + 2, y + 4, 13 * s, 8 * s, 'rgba(0,0,0,0.2)');
  ctx.beginPath();
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    const rad = (10 + r() * 4) * s;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.8);
  }
  ctx.closePath();
  ctx.fillStyle = '#8c8c84'; ctx.fill();
  ctx.strokeStyle = '#5c5c55'; ctx.lineWidth = 1.5; ctx.stroke();
  circle(ctx, x - 3 * s, y - 3 * s, 3 * s, 'rgba(255,255,255,0.18)');
}

function drawMenhir(ctx, x, y) {
  ellipse(ctx, x + 3, y + 5, 8, 5, 'rgba(0,0,0,0.25)');
  ellipse(ctx, x, y, 6, 9, '#9a9a92', '#55554d', 1.5);
  ellipse(ctx, x - 1.5, y - 3, 2.5, 4, 'rgba(255,255,255,0.18)');
}

function drawHut(ctx, x, y, s) {
  ellipse(ctx, x + 4, y + 6, 17 * s, 14 * s, 'rgba(0,0,0,0.25)');
  circle(ctx, x, y, 16 * s, '#c9a55a', '#7a5a22', 1.5);
  for (let i = 1; i <= 3; i++) circle(ctx, x, y, 16 * s * (i / 4), null, '#a8873f', 1);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    line(ctx, x, y, x + Math.cos(a) * 16 * s, y + Math.sin(a) * 16 * s, 'rgba(120,90,30,0.4)', 0.8);
  }
  circle(ctx, x, y, 3 * s, '#6b4a1a');
}

function drawVillage(ctx, x, y) {
  // Palisadenring
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2;
    circle(ctx, x + Math.cos(a) * 40, y + Math.sin(a) * 40, 3.5, '#8d6438', '#4d331b', 1);
  }
  drawHut(ctx, x - 14, y - 10, 0.9);
  drawHut(ctx, x + 16, y - 6, 0.75);
  drawHut(ctx, x - 2, y + 18, 0.8);
  // Feuerstelle
  circle(ctx, x + 12, y + 18, 4, '#5a3a20');
  circle(ctx, x + 12, y + 18, 2.2, '#ff9a2a');
}

function drawCamp(ctx, x, y) {
  for (let i = -1; i <= 1; i += 2) {
    ctx.save(); ctx.translate(x, y + i * 16);
    ellipse(ctx, 3, 4, 20, 12, 'rgba(0,0,0,0.2)');
    rrect(ctx, -16, -10, 32, 20, 2, '#e9e1cc', '#7a6a50', 1.5);
    for (let k = -12; k <= 12; k += 8) rrect(ctx, k - 2, -10, 4, 20, 0, '#b3261e');
    line(ctx, -16, 0, 16, 0, '#7a6a50', 1.5);
    ctx.restore();
  }
  // Vexillum
  line(ctx, x + 22, y - 18, x + 22, y + 18, '#6b4423', 2);
  rrect(ctx, x + 23, y - 18, 12, 10, 1, '#b3261e', '#f2c94c', 1);
}

// Kleines Canvas-Icon für die UI
function makeIcon(drawFn, size = 56, scale = 1.05) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  c.width = size * dpr; c.height = size * dpr;
  c.style.width = size + 'px'; c.style.height = size + 'px';
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.translate(size / 2, size / 2);
  ctx.scale(scale * size / 56, scale * size / 56);
  drawFn(ctx);
  return c;
}
