# BrainHome v4.1 – Datenrettung, Diagnose & App-Icon

**Status:** Diagnose-/Sicherheitsupdate auf Basis von v4.0. Der eigentliche Android-Hänger ist **noch nicht sicher behoben**. Keine Änderungen an der Cloud-Synchronisierung oder am gespeicherten BrainHome-Datenformat.

## Änderungen

- Neue, bewusst sehr schlanke Seite `diagnose.html`: Lädt ohne `app.js`, `study.js`, Firebase oder Google Calendar. Sie bietet einen Download **des originalen lokalen JSON-Datenstands** (Schlüssel `brainhome-v02`) und eine Möglichkeit, gespeicherte Original-PDFs aus IndexedDB einzeln herunterzuladen. Sie schreibt **nichts** in die Nutzdaten.
- Technische Startdiagnose in `index.html`: Auf welche Startphase kam BrainHome, wie lange dauerte sie, und gab es sichtbare Hauptthread-Blockaden? Die Werte werden ohne private Inhalte gespeichert. Die Diagnose-Seite kann die Messwerte anzeigen und kopieren.
- Jahres-/Monats-/Wochenrückblicke starten erst nach einer kurzen Ruhephase, statt eine Sekunde nach dem Laden. Dies reduziert Startkonkurrenz, ist aber keine Garantie gegen das Android-Problem.
- Originalgetreues BrainHome-Icon schärfer als Vektorgrafik gerendert, in 192 px und 512 px. Icon- und Manifest-URLs aktualisiert; Service-Worker-Cache auf `v41` gesetzt. **Das Symbol einer bereits installierten Android-PWA kann durch den Launcher trotzdem zwischengespeichert bleiben.** Bitte nicht deinstallieren, solange ungesicherte lokale PDFs existieren.

## Installation

1. Falls BrainHome noch bedienbar ist: vorhandenes JSON-Backup exportieren. **Keine Browser-/App-Daten löschen.**
2. In GitHub folgende Dateien ersetzen bzw. hinzufügen: `index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png`, **neu** `diagnose.html`.
3. Unverändert behalten: die **eigene** `firebase-config.js`, die funktionierende `cloud.js`, `study.js`, `firestore.rules` und sämtliche persönlichen Backups. Keine GitHub-Datenbankdateien entfernen.
4. Direkt im Chrome-Browser öffnen: `https://nananeub.github.io/BrainHome/diagnose.html`. Auf **„Originaldaten als JSON sichern“** tippen und separat benötigte PDFs herunterladen. Falls beim Öffnen kein Datensatz angezeigt wird, mit dem Browser/Profil öffnen, in dem BrainHome installiert ist.
5. Den technischen Bericht dieser Seite kopieren und zusammen mit einer Beschreibung der verbleibenden Android-Warnmeldung teilen. Der Bericht enthält **keine Aufgaben oder Notiztexte**. Bei Bedarf kann ein privates JSON-Backup zusätzlich zur reproduzierbaren Analyse bereitgestellt werden.

## Grenzen & Sicherheit

- **Eine frühere Rechenoptimierung allein hat das konkrete Android-Problem nicht beseitigt.** Ohne den echten gespeicherten Datensatz und einen Android-Performance-Trace lässt sich nicht zuverlässig behaupten, ob der Engpass von Daten, Cloud, Rendering oder dem mobilen WebView stammt.
- Ein JSON-Backup allein enthält **nicht** die lokal separat in IndexedDB gespeicherten Original-PDFs. Die Sicherungsschaltflächen in `diagnose.html` arbeiten deshalb getrennt.
- Die Icon-Aktualisierung betrifft die vorhandenen statischen Ressourcen, nicht automatisch ein vom Android-Launcher altes installierten PWA-Symbol.
- `cloud.js` und die Google-OAuth-Konfiguration bleiben unverändert; die Diagnose-Seite meldet keine vermeintliche Cloud-Synchronisierung.
- Keine Datenmigration, keine bereinigende Löschung, kein Rücksetzen, keine erzwungene Cloud-Wiederherstellung.

## Tests

- JavaScript-Syntax von `app.js`, `index.html`, `diagnose.html` und `sw.js` überprüft.
- Auf Chromium-Testseite mit künstlichen Aufgaben (bis 3.500) ohne JavaScript-Fehler gestartet. Testkalkulation mit CPU-Drosselung ist **kein Android-Messwert** und reproduziert den gemeldeten Dauer-Hänger nicht.
- Die eigenständige Diagnose-Seite hat mit synthetischen lokalen Daten die Datensatzanzahl angezeigt und das originale JSON heruntergeladen.
- PDF-Lese-/Speicherlogik ist in der Diagnose-Seite enthalten; ein vollständiger Test auf dem Android-PDF-Speicher konnte nicht durchgeführt werden.
- Archivdateien, Manifest und 192/512-Pixel-Icons geprüft.
