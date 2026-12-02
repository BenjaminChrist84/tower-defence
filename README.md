# Gallic Watch – Tower Defence

A browser tower defence game set in the age of the Roman Empire: you defend a Gallic village against the legions of Rome.

**▶ Play online:** https://benjaminchrist84.github.io/tower-defence/

**Run locally:** open `index.html` in your browser. There is no build step and there are no dependencies.
Progress is saved in the browser's `localStorage`.

**Languages:** English, German and Swedish. Switch with the buttons in the top right corner of the village menu. Your choice is remembered; on the first visit the browser language is used.

## Gameplay
- **8 campaigns** (levels) with 5 to 15 waves, each with its own map and enemy types. Bosses appear from campaign 5 onwards.
- **During a mission:** defeating Romans and repelling waves earns you 🪙 gold. Use it to recruit warriors, upgrade them (4 levels) or dismiss them again.
- **Powering up:** every defeated Roman grants ✨ experience and 💰 coins for the village, even if you lose.
  - **Experience** raises the village level. It unlocks new warriors, abilities and higher upgrade tiers.
  - **Coins** are spent on village buildings: Weaponsmith, Treasury, Palisade, Training Ground, Marketplace, Carpentry and Herb Garden.

## Controls
| Key | Action |
|---|---|
| `1`–`6` | Choose a warrior to build |
| Click | Build or select a warrior (`Shift`+click builds several) |
| `U` | Upgrade the selected warrior |
| `Space` | Start the next wave |
| `Q` / `W` | Herbal Potion / Boar Stampede |
| `P` / `F` | Pause / game speed (1×, 2×, 3×) |
| `Esc` / right-click | Clear selection |

## Structure
- `js/i18n.js`: translations (German, English, Swedish) and language switching
- `js/data.js`: warriors, Romans, levels, village upgrades and balancing values
- `js/save.js`: save game and modifiers from village upgrades
- `js/sprites.js`: procedural canvas graphics
- `js/game.js`: game engine (waves, paths, combat, rendering)
- `js/ui.js`: village menu, mission HUD and dialogs

### Adding a language
1. In `js/i18n.js`, add the language code to `LANGS` (e.g. `fr: 'FR'`).
2. Add a block with all UI texts to `I18N` and the names/descriptions of units, enemies, levels, upgrades and abilities to `DATA_I18N`. Missing texts fall back to German.
3. Add a button `<button data-lang="fr">FR</button>` to the `.lang-bar` in `index.html`.
