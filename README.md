# Adonis – Looksmaxxing für Gesicht und Kopf

Adonis ist das Gegenstück zu **Herakles** (Körper) und **Plutos** (Geld): eine Web-App fürs Handy, die dein Gesicht ehrlich analysiert, dein realistisches Potenzial zeigt und dir eine tägliche Routine zusammenstellt.

## Funktionen

- **Start:** Front- und Seitenansicht, Gesamtbewertung 1–100 und 1–10, Position auf der Glockenkurve (Normalverteilung, 5 = Durchschnitt), Potenzial, Stärken und Schwachstellen, größte Hebel, heutige Routine, Fremdbewertungen.
- **Bereiche (12):** Haut, Haare, Augen, Kiefer & Kinn, Gesichtsfett, Nase, Lippen, Zähne, Bart & Pflege, Profil & Haltung, Symmetrie, Ausdruck. Pro Bereich: Bewertung 1–10, Kriterien (gut / okay / Problem) mit konkreten Schritten, ehrliche Einordnung, ärztliche Optionen, Tagebuch mit Verlauf, Produkte.
- **Analyse:** Messpunkte auf Front- (19 Punkte) und Profilfoto (11 Punkte) setzen, mit Lupe und Skizze. Berechnet Gesichtsdrittel, FWHR, Canthal Tilt, Augenabstand, Mittelgesicht, Kieferbreite, Nasen- und Mundproportionen, Symmetrie, Profilwinkel, Gonialwinkel, Hals-Kinn-Winkel, Nasolabialwinkel und E-Linie.
- **Persönliche Routine:** Aus deinem Steckbrief (Hauttyp, Bart, Haare, Haarausfall, Aufsteh- und Schlafzeit, Zeitbudget morgens/abends, draußen, Bildschirm, Kaffee, Rauchen, Alkohol) und den eingeordneten Problemen baut Adonis Morgen-, Tages- und Abendroutine in der richtigen Reihenfolge mit Uhrzeiten. Wichtigstes zuerst, was nicht ins Zeitbudget passt, steht unter „Wenn Zeit ist“. Wirkstoffplan pro Wochentag (Retinoid mit Eingewöhnung, Säure nie am selben Abend), fällige Aufgaben nach Abstand (Bart trimmen, Haarschnitt, Fortschrittsfoto …). Jeder Schritt sagt, warum er bei dir drin ist.
  - **„In Herakles übernehmen“:** legt die Vorlage „Adonis · Hals & Haltung“ und fehlende Übungen direkt in Herakles an.
  - **„In Gewohnheits-App übernehmen“:** legt die Gewohnheiten unter `lm_inbox_habits` für die künftige Gewohnheits-App bereit.
- **Ausgangspunkt und 90-Tage-Phasen:** Sind Front- und Profilfoto da und alle 12 Bereiche bewertet, speicherst du deinen Ausgangspunkt. Danach zeigt der Start 90 Tage lang die Phase: Tag X von 90, Datum des nächsten Checks, heutige Routine, Konsequenz der letzten 7 Tage, Fokus-Bereiche.
- **Check (nach 3 Monaten oder als Zwischen-Check):** 1. neue Fotos neben den alten, 2. Messpunkte vom letzten Mal übernehmen und nur verschieben, 3. Bereiche neu bewerten (alter Wert daneben), 4. Ergebnis: vorher/nachher als Münzen und auf der Glockenkurve, Foto-Schieber, Veränderung pro Bereich und Messwert, **was geholfen hat** (Routine-Treue je Schritt, Produkte, Tagebuch, Nackentraining und Gewicht aus Herakles) und **was noch nicht wirkt**. Danach beginnt die nächste Phase.
- **Verlauf:** alle Checks mit Ergebnis, Bewertung über die Zeit, Foto-Zeitleiste, Vorher-Nachher-Schieber.
- **Symbol:** Diadumenos mit Siegerbinde (Skizze nach Polyklet) ist Logo und App-Icon. Vier weitere Varianten (Marmorbüste, Bronze, Silber-Tetradrachme, Kouros) sind unter Einstellungen → Symbol wählbar; ihre Icons liegen in `icons/alt/`.
- **Design:** Parischer Marmor, Bronze und echte antike Farben (Ägyptisch Blau, Zinnober); Symbol ist ein griechischer Bronzespiegel (Katoptron) mit Jünglingsprofil. Gemeinfreie Fotos antiker Werke (Antinous Mondragone, Athletenvase mit Strigilis) werden von Wikimedia Commons geladen und offline zwischengespeichert; ohne Netz erscheint stattdessen Bronze mit dem Spiegel.
- **Daten nur auf dem Handy:** Werte in `localStorage` (`lm_adonis_v1`), Fotos in IndexedDB (`adonis`). Sicherung als Datei inklusive Fotos. Offline nutzbar (Service Worker), installierbar als App.

## Auf GitHub Pages veröffentlichen

1. Neues Repository `adonis` anlegen und alle Dateien dieses Ordners hochladen (Startseite ist `index.html`).
2. *Settings → Pages → Branch: `main`, Ordner `/ (root)` → Save.*
3. Nach ca. einer Minute läuft die App unter `https://<dein-name>.github.io/adonis/`.
4. Auf dem iPhone in Safari öffnen → *Teilen → Zum Home-Bildschirm*. Auf Android in Chrome → *App installieren*.

## Verbindung zu Herakles

Browser-Speicher wird pro Adresse (Origin) getrennt. `https://<dein-name>.github.io/herakles/` und `https://<dein-name>.github.io/adonis/` teilen sich denselben Speicher, deshalb kann Adonis Übungen direkt in Herakles eintragen (Schlüssel `lm_train_v1`). Voraussetzung: Herakles läuft im selben GitHub-Account über Pages und wurde auf dem Handy mindestens einmal geöffnet. Läuft Herakles woanders (z. B. als Claude-Artifact), bietet Adonis den Plan als Text zum Kopieren an.

## Für die künftige Gewohnheits-App

Beim Start einfach lesen:

```js
const inbox = JSON.parse(localStorage.getItem('lm_inbox_habits') || 'null');
// { v: 2, from: 'adonis', at, wake, sleep, habits: [{ id, n, t: 'am'|'day'|'pm'|'wk', at: '07:02'|null, every: Tage|null, optional, why, area }] }
```

## Updates

Nach Änderungen an Dateien in `sw.js` die `VERSION` erhöhen (z. B. `adonis-v4`), damit Handys die neue Version laden.

## Ehrlichkeit

Bewertungen sind Selbsteinschätzungen; Messungen am Foto sind Schätzungen (Objektivverzerrung, Kopfneigung, Mimik). Idealwerte stammen aus Studien und der Looksmaxxing-Community und dienen als Orientierung. Ärztliche Optionen sind Hinweise, keine Empfehlungen – immer mit Fachärzten besprechen.

## Bildnachweise

- Antinous Mondragone (Profil und Vorderansicht), Louvre – Fotos: Marie-Lan Nguyen, gemeinfrei (Wikimedia Commons)
- Zwei Athleten mit Strigilis und Aryballos, lukanische Kanne, Louvre MNE 964 – Foto: Marie-Lan Nguyen, gemeinfrei (Wikimedia Commons)
- Marmor-, Basalt- und Bronzetexturen in `img/`: selbst erzeugt
