# Gallische Wacht – Tower Defence

Ein Browser-Tower-Defence im Stil des Römischen Reiches: Du verteidigst ein gallisches Dorf gegen die Legionen Roms.

**Starten:** `index.html` im Browser öffnen. Es gibt keinen Build-Schritt und keine Abhängigkeiten.
Der Spielstand wird im `localStorage` gespeichert.

## Spielprinzip
- **8 Feldzüge** (Level) mit 5 bis 15 Wellen, jeweils eigener Karte und eigenen Gegnertypen. Ab Feldzug 5 gibt es Bosse.
- **In der Mission:** Für besiegte Römer und abgewehrte Wellen gibt es 🪙 Gold. Damit wirbst du Krieger an, rüstest sie auf (4 Stufen) oder entlässt sie wieder.
- **Hochpowern:** Jeder besiegte Römer bringt ✨ Erfahrung und 💰 Münzen fürs Dorf, auch bei einer Niederlage.
  - Die **Erfahrung** erhöht die Dorfstufe. Sie schaltet neue Krieger, Fähigkeiten und höhere Ausbaustufen frei.
  - Mit **Münzen** baust du das Dorf aus: Schmiede, Schatzkammer, Palisade, Übungsplatz, Marktplatz, Zimmerei und Kräutergarten.

## Steuerung
| Taste | Aktion |
|---|---|
| `1`–`6` | Krieger zum Bauen wählen |
| Klick | Bauen bzw. Krieger auswählen (`Shift`+Klick baut mehrere) |
| `U` | Ausgewählten Krieger aufrüsten |
| `Leertaste` | Nächste Welle starten |
| `Q` / `W` | Kräutertrank / Wildschwein-Ansturm |
| `P` / `F` | Pause / Spieltempo (1×, 2×, 3×) |
| `Esc` / Rechtsklick | Auswahl aufheben |

## Struktur
- `js/data.js`: Krieger, Römer, Level, Dorf-Ausbau und Balancing-Werte
- `js/save.js`: Spielstand und Modifikatoren aus dem Dorf-Ausbau
- `js/sprites.js`: prozedurale Canvas-Grafiken
- `js/game.js`: Spiel-Engine (Wellen, Pfade, Kampf, Rendering)
- `js/ui.js`: Dorf-Menü, Mission-HUD und Dialoge
