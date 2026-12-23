# Feuerwerk-Sandbox – Vorstadt bei Nacht

3D-Sandbox im Stil von „Fireworks Mania“ – komplett im Browser, ohne Build-Schritt.

## Starten

1. Ordner in VS Code öffnen.
2. Rechtsklick auf `index.html` → **Open with Live Server**.
3. Im Browser auf „Klicken zum Starten“ klicken (schaltet Pointer-Lock und Audio frei).

Benötigt wird eine Internetverbindung, da `three` (0.170.0) und `cannon-es` (0.20.0) per jsDelivr-CDN
über eine Import-Map geladen werden. Es gibt keine lokalen Assets – Texturen und Sounds werden prozedural erzeugt.

## Steuerung

| Taste | Aktion |
|---|---|
| WASD / Maus | Bewegen / Umsehen (Shift = Rennen, Leertaste = Springen) |
| C | Gehen ⇄ Flugkamera (Leertaste hoch, X runter) |
| 1–8 / Mausrad | Feuerwerk wählen (gleiche Taste nochmal oder T = Variante wechseln) |
| Linksklick | Platzieren (Shift + Linksklick = Werfen, bereits gezündet) |
| Q / E / V | Vorschau drehen / Winkel neigen (aufrecht, schräg, flach) |
| Rechtsklick / F | Anvisiertes Objekt zünden |
| G | Finale – alle platzierten Feuerwerkskörper zünden |
| 8 + Klick | Zündschnur: erst Objekt A, dann Objekt B anklicken (Kette wird fortgesetzt) |
| R | Map zurücksetzen |
| H | Hilfe ein/aus |
| Esc | Pause / Einstellungen |

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Seite, Import-Map, HUD-/Overlay-Markup |
| `style.css` | Styles |
| `main.js` | Renderer, Post-Processing (Bloom), Game-Loop, Eingaben, Kamera-Shake |
| `map.js` | Die Map: Gelände, Häuser, Autos, Requisiten, Himmel, Lampen |
| `physics.js` | cannon-es-Welt, Zerstörung, Trümmer, Druckwellen |
| `fireworks.js` | Alle Feuerwerkstypen, Explosionen, Zündschnur-System |
| `effects.js` | GPU-Partikel, Lichtblitze, Schockwellen, Brandflecken |
| `audio.js` | Prozedurale Web-Audio-Sounds |
| `player.js` | First-Person-Steuerung & Flugkamera |
| `ui.js` | HUD, Hotbar, Overlay, Einstellungen |
