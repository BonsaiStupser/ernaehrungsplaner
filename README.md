# Ernährungsplaner

Ein Wochenplaner für zwei (oder mehr) Personen. Er plant feste Rezepte für zwei Portionen, teilt jedes Gericht nach einer festen Aufteilung auf die Teller auf, analysiert alle Makro- und Mikronährstoffe und erstellt eine Einkaufsliste in zwei Etappen: einen Haupteinkauf und einen Frischeinkauf zur Wochenmitte. Der Vorrat zu Hause wird dabei berücksichtigt.

Der Planer läuft im Browser, ohne Server: als Web-App unter https://bonsaistupser.github.io/ernaehrungsplaner/ (installierbar und offline nutzbar) oder lokal mit `npm start`. Die Oberfläche ist wie ein Kochbuch gestaltet: am Desktop ab 1280 Pixel Breite als Doppelseite, auf Handy und Tablet (bis 900 Pixel, z. B. iPhone 11 Pro oder Galaxy S22) einspaltig mit Tab-Leiste am unteren Rand. Alle Daten liegen lokal im Browser (`localStorage`). Sie lassen sich als JSON sichern oder per Sync über einen geheimen GitHub Gist zwischen zwei Geräten abgleichen (siehe unten). Dazu gehören auch alle Rezepte und Zutaten: Die mitgelieferten Startdaten (`src/data/recipes.json`, `src/data/ingredients.json`) werden nur beim ersten Start oder beim Zurücksetzen geladen.

## Funktionen

- **Wochenplan**:
  - Frühstück, Mittag, Abend und Snack für sieben Tage, als Wochenraster mit Tagesbilanz je Person. Gemessen wird immer am vollen Tagesziel, auch wenn nur zwei oder drei Mahlzeiten geplant sind; die Bilanz zeigt die Lücke („−300 kcal · Snack?“). Darunter stehen Protein, Fett und Kohlenhydrate mit ✓ (Ziel erreicht) oder ↓/↑ (zu wenig/zu viel, mit 10 % Spielraum); der Wochenschnitt zeigt sie mit Zielbereich.
  - Frühstücks- und Snackrezepte sind austauschbar.
  - Mahlzeiten lassen sich per Drag & Drop verschieben oder tauschen (nicht gesperrte oder gekochte, Hauptgerichte nur auf Mittag und Abend). Auf dem Handy geht das über „⋯“ → „Verschieben oder tauschen“.
  - Auf dem Handy zeigt der Plan einen Tag auf einmal; Wochentage oben antippen oder seitlich wischen.
  - Jede Mahlzeit zeigt die kcal auf dem Teller jeder Person.
  - „Vorschlagen“ füllt die freien Plätze der gewählten Mahlzeiten (Standard: Mittag und Abend), „⋯“ → „Alles neu vorschlagen“ plant sie komplett neu. Bewertet wird nur Abwechslung: keine Wiederholung in der Woche und den letzten Wochen, Proteinquellen im Wechsel (z. B. 2× Fettfisch, 2× vegetarisch), mittags und abends nicht dieselbe Quelle.
  - Einträge lassen sich sperren, als gekocht markieren (bucht Zutaten aus dem Vorrat aus) und nur für einzelne Personen einplanen.
- **Feste Rezepte für 2 Portionen**: Gekocht wird immer das ganze Rezept, im Plan wird keine Zutat umgerechnet. Wie viel jede Person vom Topf bekommt, steht an einer Stelle unter „Personen“ → „Aufteilung“ (Standard: alle gleich viel, z. B. 50 % / 50 %). Bei Zutaten, die aufgebraucht werden sollen (Frisches und Konserven, je Zutat und je Rezept einstellbar), weisen Rezept und Editor auf kleine Packungsreste hin. Im Wochenplan lässt sich jede Menge nur für diese Mahlzeit ändern, etwa wenn die Packung im Laden anders groß ist.
- **kcal pro Teller**: Rezeptliste, Rezept, Editor und Wochenplan zeigen die kcal pro Teller nach der festen Aufteilung.
- **Nährstoffanalyse**: 32 Nährstoffe je Tag und im Wochenschnitt, verglichen mit den D-A-CH-Referenzwerten. Abweichungen stehen je Person als Kurzfassung im Wochenplan.
- **Rezepte**:
  - 111 vollständige Rezepte mit Mengen, Kochschritten und Tipps.
  - Detailansicht mit abhakbaren Kochschritten, Mengen für das ganze Rezept und kcal pro Teller.
  - Editor für eigene Rezepte, mit Live-Nährwerten und Hinweisen.
  - Zutaten lassen sich austauschen: Die Menge wird so umgerechnet, dass Eiweiß, Energie oder Gewicht gleich bleibt.
- **Einkaufsliste**:
  - Haupteinkauf (Standard: Samstag) und Frischeinkauf (Standard: Mittwoch). Ob eine Zutat in den Frischeinkauf kommt, entscheidet ihre Haltbarkeit. Für beide lässt sich die Uhrzeit wählen (vor dem Mittagessen, vor oder nach dem Abendessen); Mahlzeiten vor dem Einkauf zählen zum vorherigen.
  - Vorrat wird angerechnet. Je Zutat gibt es Packungsgrößen mit Richtpreis (der günstigste übliche Preis, egal in welchem Markt); die Liste nimmt die günstigste passende Packung und zeigt eine Summe je Einkauf und Woche.
  - Hinweise zum Einfrieren; Liste zum Kopieren oder Drucken.
  - „Eingekauft“ übernimmt alles in den Vorrat.
- **Vorrat**: Mengen mit Haltbarkeitsdatum. Grundvorrat wie Salz, Gewürze und Öl gilt als vorhanden, bis er als leer markiert wird.
- **Personen**:
  - Körperdaten, Aktivität (feste Stufen von 1,2 bis 1,9), Kaloriendefizit, Protein- und Fettziele sowie feste tägliche Extras mit kcal (z. B. Whey nach dem Training).
  - Feste Aufteilung des Topfes auf die Teller (Standard: gleich viel).
  - Ziel-Vorlagen (Abnehmen, Gewicht halten, Muskelaufbau), Eingabe als kg pro Woche, Warnungen bei zu strengen Zielen und Erklärungen zu allen Werten.
- **Zutaten**: Nährwerte, Haltbarkeit, Packungen und Preise ansehen und anpassen, eigene Zutaten anlegen.
- **Open Food Facts und Barcode-Scanner**:
  - Lebensmittel aus [Open Food Facts](https://world.openfoodfacts.org/) suchen oder per Kamera scannen und als eigene Zutat übernehmen: unter „Zutaten“, im Rezept-Editor („Nicht dabei?“) und im Vorrat („Barcode scannen“ trägt Zutat und Packungsmenge ins Formular ein).
  - Es wird nichts heruntergeladen: Die App fragt nur bei Suche oder Scan online ab. Übernommene Produkte liegen danach lokal und funktionieren offline.
  - Auf Packungen stehen meist nur Energie und Makros. Fehlende Vitamine und Mineralstoffe übernimmt die App von einer ähnlichen Zutat (Vorlage, wird vorgeschlagen). Ohne Vorlage ist die Zutat als „unvollständig“ markiert, und Wochenplan und Rezept weisen darauf hin.
  - Der Scanner nutzt auf Android die eingebaute Barcode-Erkennung, auf dem iPhone [zxing-wasm](https://github.com/Sec-ant/zxing-wasm). Die Kamera braucht https (Web-App auf GitHub Pages oder `localhost`); der Barcode lässt sich auch eintippen.

## Als App nutzen

1. https://bonsaistupser.github.io/ernaehrungsplaner/ in Chrome, Edge oder Firefox öffnen.
2. In Chrome/Edge über das Installieren-Symbol in der Adressleiste als App installieren. Danach startet der Planer in einem eigenen Fenster und funktioniert auch offline.
3. Auf dem Handy: in Safari (iPhone) „Teilen“ → „Zum Home-Bildschirm“, in Chrome (Android) Menü → „App installieren“.
4. Daten sind an die Adresse gebunden: Was unter `localhost` gespeichert ist, ist in der Web-App nicht automatisch da. Dort unter „Daten“ eine Sicherung herunterladen und in der Web-App laden (oder Sync nutzen).

Ohne Sync erinnert die Datenseite nach zwei Wochen ohne Sicherung daran, eine neue herunterzuladen. Jeder Push auf `main` baut und veröffentlicht die App über GitHub Actions (`.github/workflows/deploy.yml`).

## Sync zwischen zwei Geräten

Der gemeinsame Stand liegt in einem geheimen [GitHub Gist](https://gist.github.com/) im eigenen GitHub-Konto. Einen eigenen Server gibt es nicht.

1. Auf GitHub einen [Fine-grained Token](https://github.com/settings/personal-access-tokens/new) anlegen. Unter „Account permissions“ braucht er nur **Gists: Read and write**.
2. Auf dem ersten Gerät unter „Daten“ → „Sync zwischen Geräten“ → „Neu einrichten“ den Token eintragen. Die App legt den Gist mit dem aktuellen Stand an.
3. „Code kopieren“ und den Einrichtungscode (`EP1.…`, enthält Token und Gist-ID) z. B. per Messenger auf das zweite Gerät schicken. Dort unter „Mit Code verbinden“ einfügen. Ein Link würde nicht reichen, weil die Home-Bildschirm-App auf dem iPhone einen eigenen Speicher hat.

Danach gleicht die App automatisch ab: beim Öffnen, wenn sie wieder in den Vordergrund kommt, alle zwei Minuten und zwei Sekunden nach jeder Änderung. Haben beide Geräte seit dem letzten Abgleich etwas geändert, führt die App die Änderungen zusammen: Geänderte Mahlzeiten, Rezepte, Zutaten, Personen, Vorrat, Haken in der Einkaufsliste, Favoriten und Einstellungen beider Geräte werden übernommen. Nur wo beide dieselbe Stelle unterschiedlich geändert haben, zeigt sie unter „Daten“ genau diese Stellen und fragt, welche Seite gilt. Dafür merkt sich jedes Gerät den zuletzt abgeglichenen Stand; ohne ihn (erster Abgleich nach dem Update) fragt die App, welcher ganze Stand gelten soll. Dass eine neue App-Version gespeicherte Daten beim Start anpasst, zählt dabei nicht als Änderung. Unveränderte mitgelieferte Rezepte und Zutaten werden nicht übertragen; sie kommen aus der App selbst. Der Token liegt nur im Browser der beiden Geräte. Wer ihn kennt, kann die Gists des Kontos lesen und ändern, deshalb den Code nicht weitergeben.

## Starten

Voraussetzung: Node.js 22 oder neuer.

```bash
npm install        # einmalig
npm start          # startet den Planer und öffnet ihn im Browser (http://localhost:5173)
```

Weitere Befehle:

```bash
npm run dev        # wie npm start, aber ohne den Browser zu öffnen
npm run build      # Produktionsbuild nach dist/
npm run preview    # Build lokal ansehen
npm test           # Unit- und Smoke-Tests (Vitest)
npm run lint       # oxlint
npm run format     # Prettier
npm run analyze    # Nährstoffanalyse des 4-Wochen-Ausgangsplans (--days für Tageswerte)
```

## Projektaufbau

```
data/ingredients.csv          Zutatenliste: USDA-Zuordnung, Korrekturen, Haltbarkeit, Packungen, Preise
scripts/build_ingredients.py  erzeugt src/data/ingredients.json aus der CSV und den USDA-Daten
scripts/analyze-plan.ts       Nährstoffprüfung des Ausgangsplans auf der Kommandozeile
src/data/                     Startdaten: Zutaten, Rezepte, Ausgangsplan, neutrale Startpersonen
src/lib/                      Rechenlogik ohne UI: Ziele, Portionen, Einkauf, Planer, Tausch, Sync
src/state/                    zustand-Store mit Persistenz, Export/Import, Sync-Ablauf und Hooks
src/views/, src/components/   React-Oberfläche
```

Nährwertdaten neu erzeugen (lädt die USDA-Daten beim ersten Mal nach `.cache/`):

```bash
python3 scripts/build_ingredients.py
```

## Datenquellen

- Nährwerte: [USDA FoodData Central](https://fdc.nal.usda.gov/), SR Legacy (gemeinfrei, CC0). Wo deutsche Produkte abweichen, gibt es Korrekturwerte, z. B. für Magerquark, Vollmilch, Roggenvollkornbrot, Tofu und Gemüsebrühe. Bei Getreide und Milch werden die nicht angereicherten US-Varianten verwendet.
- Jod: Schätzwerte für Deutschland (Jodsalz 20 µg/g, Seefisch, Milchprodukte), weil die USDA-Daten kein Jod enthalten.
- Referenzwerte: [D-A-CH-Referenzwerte der DGE](https://www.dge.de/wissenschaft/referenzwerte/) für Erwachsene von 25 bis unter 51 Jahren; EPA und DHA nach EFSA.
- Übernommene Produkte: [Open Food Facts](https://world.openfoodfacts.org/), Lizenz [ODbL](https://opendatacommons.org/licenses/odbl/1-0/); Angaben der Hersteller ohne Gewähr.
- Preise: Richtwerte (günstigster üblicher Preis), in der App anpassbar.

Das Ergebnis der Prüfung des ursprünglichen 4-Wochen-Plans steht in [docs/plan-pruefung.md](docs/plan-pruefung.md).

> Der Planer ersetzt keine ärztliche oder ernährungstherapeutische Beratung.
