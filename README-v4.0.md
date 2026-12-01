# BrainHome v4.0 – Performance-Reparatur

Dieses Update dient nur der Stabilisierung der bestehenden App. Es fügt keine neuen Lebensbereiche hinzu und verändert weder Cloud-Konfiguration noch das Datenformat.

## Was wurde repariert?

1. **Schnellere Aufgaben-Suche:** Bisher hat BrainHome für fast jeden Eintrag sämtliche Aufgaben erneut durchsucht. Ein interner Index reduziert diese wiederholten Suchen, besonders bei vielen Kategorien, Aufgaben und Notizen. Die gespeicherten IDs, Inhalte und Hierarchien werden nicht verändert.
2. **Google-Kalender-Neulade-Schleife:** Wenn der Abruf eines Google-Kalenders fehlschlug (z. B. Netzwerk, API-Fehler), löste die Fehlerbehandlung unmittelbar einen neuen Abruf aus. Das konnte wiederholt Neuzeichnungen verursachen. Nach einem Fehler wartet die App nun vor einem automatischen Neuversuch; **manuelles Aktualisieren** bleibt jederzeit möglich.
3. **Schutz gegen fehlerhafte Baum-Verknüpfungen:** Versehentliche Eltern-Kind-Kreise lösen bei grundlegenden Baum-Abfragen keine endlosen Schleifen mehr aus.
4. **Kleine Speicher-Optimierung:** Beim Speichern wird eine bereits erstellte Momentaufnahme für die Rückgängig-Funktion wiederverwendet statt noch einmal berechnet.
5. **Offline-Cache v40:** Die aktualisierten Dateien werden beim Update neu übernommen.

## Installation

1. Wenn möglich, in BrainHome ein **JSON-Backup exportieren**. Falls die App sich nicht bedienen lässt: **keine Browserdaten löschen, keinen App-Speicher leeren und die PWA nicht deinstallieren**. Das könnte lokale Daten und PDF-Originale entfernen. Die funktionierende Cloud-Sicherung nicht manuell überschreiben.
2. Auf GitHub im BrainHome-Repository die drei Dateien **`index.html`**, **`app.js`** und **`sw.js`** durch diese Version ersetzen. Die vorhandene **`study.js`**, **`cloud.js`**, **`firebase-config.js`**, **`firestore.rules`**, Icons und das Manifest bleiben unverändert.
3. BrainHome neu öffnen. Beim ersten Öffnen kann der Service Worker noch die bisherige Version liefern; die Seite anschließend einmal aktualisieren. **Nicht** die App-Daten löschen, um ein Update zu erzwingen.
4. Besonders Startseite, Projekte, Kalender (mit Google-Verbindung) und Speichern eines kleinen Testeintrags prüfen. Falls weiterhin Android „Warten oder schließen“ meldet, die Meldung und die gerade geöffnete Seite notieren; dann lässt sich die verbleibende Ursache gezielter eingrenzen.

## Tests und Grenzen

- JavaScript-Syntaxprüfung erfolgreich.
- In Chromium mit 2.500 künstlichen Aufgaben: Startseiten-Neuzeichnung von etwa 110–130 ms auf etwa 2–3 ms verkürzt (Messung auf Testrechner, **kein Android-Messwert**).
- Ein simulierter Google-API-Fehler führte nach der Reparatur zu genau einem Abruf, nicht zu einer erneuten Schleife.
- Anlegen und Speichern einer Aufgabe, Erhalt vorhandener Rezept-/Sportziel-/Putzplandaten im Export und Baumzugriff mit einem absichtlich ungültigen Eltern-Kreis getestet.
- Die App wurde **nicht** mit deinem persönlichen Datenbestand, deiner Firebase-Cloud oder auf deinem Android-Gerät getestet. Daher kann das Update das konkrete Hängen noch nicht mit Sicherheit ausschließen.

Es werden keine persönlichen Daten mitgeliefert.
