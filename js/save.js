// ============================================================
//  Spielstand (localStorage)
// ============================================================

const SAVE_KEY = 'gallische-wacht-save-v1';

function defaultSave() {
  const upgrades = {};
  UPGRADE_ORDER.forEach(k => (upgrades[k] = 0));
  return { version: 1, xp: 0, coins: 0, upgrades, levels: {}, totalKills: 0, missions: 0 };
}

const Save = {
  data: defaultSave(),

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const base = defaultSave();
        this.data = Object.assign(base, parsed);
        this.data.upgrades = Object.assign(base.upgrades, parsed.upgrades || {});
      }
    } catch (e) {
      this.data = defaultSave();
    }
  },

  store() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
  },

  reset() {
    this.data = defaultSave();
    this.store();
  },

  get dorfLevel() { return dorfLevelFromXp(this.data.xp); },

  levelUnlocked(i) {
    return i === 0 || !!(this.data.levels[i - 1] && this.data.levels[i - 1].completed);
  },

  upgradeLevel(key) { return this.data.upgrades[key] || 0; },

  // Modifikatoren für eine Mission aus dem Dorf-Ausbau
  modifiers() {
    const u = k => this.upgradeLevel(k);
    return {
      dmgMult: 1 + 0.10 * u('schmiede'),
      startGoldBonus: 40 * u('schatz'),
      livesBonus: 4 * u('palisade'),
      rangeMult: 1 + 0.06 * u('uebung'),
      killGoldMult: 1 + 0.10 * u('markt'),
      costMult: 1 - 0.06 * u('zimmerei'),
      cdMult: 1 - 0.10 * u('kraeuter'),
      boarMult: 1 + 0.15 * u('kraeuter'),
      dorfLevel: this.dorfLevel,
    };
  },
};
