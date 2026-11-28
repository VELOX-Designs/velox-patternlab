<p align="center">
  <img src="build/icon.png" width="96" alt="VELOX PatternLab" />
</p>

<h1 align="center">VELOX PatternLab</h1>
<p align="center"><b>Texture & Color Studio</b> – Camouflage-, Stoff- und Pattern-Generator mit intelligenter Farbtrennung für Texturen und UV-Maps.</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇ Download für Windows</b></a>
</p>

![Dashboard](.github/readme/dashboard.png)

## Features

- **Texture Editor** – PNG, JPG, WEBP und **DDS** (DXT1/DXT3/DXT5, BC4/BC5, unkomprimiert) importieren – auch große UV-Maps mit vielen Einzelteilen. Die Farben werden automatisch in Farbgruppen getrennt (k-means im CIELAB-Farbraum, Licht & Schatten werden dabei ignoriert, Detail-Erhaltung).
- **Hintergrund-Erkennung** – die leere Fläche einer UV-Map wird automatisch erkannt und bleibt beim Musterwechsel unberührt; gleichfarbige Flecken innerhalb der Teile bekommen eine eigene Gruppe.
- **Solo-Ansicht** pro Farbgruppe zeigt genau, welche Pixel betroffen sind.
- **Jede Farbgruppe einzeln bearbeiten** – Color Picker, HEX, RGB, HSL, Helligkeit, Sättigung, Kontrast, Farbton, umbenennen, aktivieren/deaktivieren, zurücksetzen. Alle anderen Farben bleiben unverändert; Struktur, Körnung und Licht bleiben erhalten.
- **Gruppen zusammenführen / aufteilen**, Anzahl der Gruppen frei wählbar, **Pipette** mit Toleranz (niedrig / mittel / hoch / Slider).
- **Pattern Generator** – Camouflage, Woodland, Flecktarn-inspiriert, Punkt-/Fleckentarn, Digital, Pixel, organische Flecken, abstrakt, geometrisch, Tiger/Streifen, Brushstroke, zufällige Texturen. Größe, Detail, Dichte, Formgröße, Zufälligkeit, Kontrast, Kantenweichheit, Symmetrie, Stoff-Körnung, Seed. Alle Muster sind nahtlos kachelbar.
- **Vorlagen** – über 35 Vorlagen (Woodland, Forest, Desert, Arctic, Urban, Olive, Earth Tones, Digital, Abstract, Custom), duplizieren, eigene speichern, Vorlage aus einem Referenzbild erstellen (Farben, Anteile und Fleckgröße werden aus dem Foto übernommen).
- **Eigene Vorlagen hochladen** – eigene Bilder (z. B. Fotos echter Tarnmuster) als Vorlage speichern; die App findet die Farben im Bild, du kannst sie ändern (Struktur bleibt), Kanten werden nahtlos verblendet.
- **Bild direkt auf die Textur** – als Kachelmuster oder einmal als Aufkleber, mit „Platzieren“ (P) verschieben, oder mit dem Pinsel gezielt aufmalen.
- **Mehrere Texturen gleichzeitig** – jede Textur in einem eigenen Tab, alle werden automatisch gespeichert.
- **Versionen** – Stände speichern und jederzeit zur alten Version oder zum Original zurück.
- **Farbpaletten** – eigene Paletten erstellen, sortieren, Farben aus Bildern/Vorlagen übernehmen und auf jedes Muster oder jede Textur anwenden.
- **Pattern auf Textur** – generiertes Muster auf die Textur übertragen (Intensität, Größe, Drehung, Versatz, Schattierung erhalten, nur ausgewählte Farbgruppen), lokal begrenzbar per Pinsel, Rechteck oder „Teil wählen“ (Klick wählt ein ganzes UV-Teil).
- **Live-Vorschau** – Edited, Original, Split View, Vorher/Nachher, Kachelmodus, Raster, Zoom & Pan.
- **Export** – PNG, JPG, WEBP oder **DDS** (DXT5, DXT1, RGBA, mit Mipmaps) in Originalgröße, 2×, 4× oder eigener Auflösung (bis 16384 px), mit Transparenz. Textur und Pattern getrennt.
- **Projekte** – Autosave, Undo/Redo, Projekte speichern/öffnen/duplizieren/umbenennen/löschen, Projektdateien `.vxpat`.
- **Automatische Updates** – die App prüft selbst auf neue Versionen und installiert sie mit einem Klick.

Alles wird lokal auf deinem PC berechnet – Bilder werden nirgendwohin hochgeladen.

![Generator](.github/readme/generator.png)
![Vorlagen](.github/readme/templates.png)

## Installation

1. Lade `VELOX-PatternLab-Setup-x.y.z.exe` aus den [Releases](../../releases/latest).
2. Starte das Setup und folge dem Installer.
3. Updates kommen danach automatisch – unten rechts in der Statusleiste erscheint „Update installieren“.

## Tastenkürzel

| Taste | Aktion |
| --- | --- |
| Strg+Z / Strg+Y | Rückgängig / Wiederholen |
| Strg+S | Projekt speichern (Strg+Shift+S = als Datei) |
| Strg+O / Strg+I | Projektdatei öffnen / Bild importieren |
| H, I, W, R, P, B, E, C | Verschieben, Pipette, Teil wählen, Rechteck, Platzieren, Maske malen, radieren, zuschneiden |
| T / G / F | Kachelmodus / Raster / Einpassen |
| `\` (halten) | Original anzeigen |
| [ / ] | Pinselgröße |

## Entwicklung

```bash
npm install
npm run dev      # Web-Vorschau auf http://localhost:5178
npm start        # Electron
npm run dist     # Windows-Installer in release/
```

React + TypeScript + Tailwind CSS + Canvas, Electron, electron-updater.

<p align="center"><sub>made by VELOX</sub></p>
