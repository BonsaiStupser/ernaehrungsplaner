# Ernährungsplaner

Ein Wochenplaner für zwei (oder mehr) Personen. Er plant feste Rezepte für zwei Portionen, zeigt, wie groß der Teller jeder Person ist, analysiert alle Makro- und Mikronährstoffe und erstellt eine Einkaufsliste in zwei Etappen: einen Haupteinkauf und einen Frischeinkauf zur Wochenmitte. Der Vorrat zu Hause wird dabei berücksichtigt.

Der Planer läuft im Browser, ohne Server: als Web-App unter https://bonsaistupser.github.io/ernaehrungsplaner/ (installierbar und offline nutzbar) oder lokal mit `npm start`. Die Oberfläche ist wie ein Kochbuch gestaltet und für Bildschirme im Format 16:9 ab 1280 Pixel Breite ausgelegt. Alle Daten bleiben lokal (`localStorage`) und lassen sich als JSON sichern und auf ein anderes Gerät übertragen. Dazu gehören auch alle Rezepte und Zutaten: Die mitgelieferten Startdaten (`src/data/recipes.json`, `src/data/ingredients.json`) werden nur beim ersten Start oder beim Zurücksetzen geladen.

## Funktionen

- **Wochenplan**:
  - Frühstück, Mittag, Abend und Snack für sieben Tage, als Wochenraster mit Tagesbilanz je Person. Gemessen wird immer am vollen Tagesziel, auch wenn nur zwei oder drei Mahlzeiten geplant sind; die Bilanz zeigt die Lücke („−300 kcal · Snack?“).
  - Frühstücks- und Snackrezepte sind austauschbar.
  - Mahlzeiten lassen sich per Drag & Drop verschieben oder tauschen (nicht gesperrte oder gekochte, Hauptgerichte nur auf Mittag und Abend).
  - „Automatisch füllen“ und „Neu vorschlagen“ planen die gewählten Mahlzeiten (Standard: Mittag und Abend) und achten auf Vorrat, Abwechslung bei den Proteinquellen (z. B. 2× Fettfisch, 2× vegetarisch), gemeinsam genutzte Frischware, schnelle Gerichte unter der Woche und den Kalorienbedarf des Tages.
  - Einträge lassen sich sperren, als gekocht markieren (bucht Zutaten aus dem Vorrat aus) und nur für einzelne Personen einplanen.
- **Meal Prep**:
  - Bewertet jede Mahlzeit der Woche – Mittag- und Abendessen gleich: komplett vorkochen, gemeinsam vorbereiten (Beilagen oder Gemüse für mehrere Mahlzeiten), nur verschoben, lieber frisch oder nicht nötig – jeweils mit Begründung und Zeitersparnis.
  - Am Wochenende lohnt jedes Vorkoch-Gericht, weil es die Werktage entlastet. Am Frischeinkaufstag unter der Woche wird nur vorgekocht, wenn ein Gericht mehrfach gegessen wird oder mehrere parallel garen.
  - Option „Ende der Woche kaum Zeit“: Gerichte für Donnerstag und Freitag schon am Sonntag vorkochen und einfrieren; die Einkaufsliste holt die Zutaten dann beim Haupteinkauf.
  - Erinnert an alles, was am Vorabend passieren muss: Overnight Oats, Bircher-Müsli und Chia-Pudding ansetzen, TK-Fisch auftauen – auf der Meal-Prep-Seite und als Vermerk im Wochenplan. Erkannt wird das an den Zubereitungsschritten, also auch bei eigenen Rezepten.
  - Vorschläge, ein Gericht doppelt zu kochen und eine lange Mahlzeit damit zu ersetzen, direkt einplanbar.
  - Bilanz der Woche: Kochzeit Montag bis Freitag mit und ohne Vorbereitung und die Zeit am Wochenende.
- **Feste Rezepte für 2 Portionen**: Gekocht wird immer das ganze Rezept, im Plan wird keine Zutat umgerechnet. Wer mehr Energie braucht, bekommt einen größeren Teller vom selben Topf (Telleranteil nach Kalorienbedarf, z. B. 55 % / 45 %). Bei Zutaten, die aufgebraucht werden sollen (Frisches und Konserven, je Zutat und je Rezept einstellbar), weisen Rezept und Editor auf kleine Packungsreste hin. Im Wochenplan lässt sich jede Menge nur für diese Mahlzeit ändern, etwa wenn die Packung im Laden anders groß ist.
- **Nährstoffanalyse**: 32 Nährstoffe je Tag und im Wochenschnitt, verglichen mit den D-A-CH-Referenzwerten. Abweichungen stehen je Person als Kurzfassung im Wochenplan.
- **Rezepte**:
  - 111 vollständige Rezepte mit Mengen, Kochschritten und Tipps.
  - Detailansicht mit abhakbaren Kochschritten, Mengen für das ganze Rezept und dem Teller je Person.
  - Editor für eigene Rezepte, mit Live-Nährwerten und Hinweisen.
  - Zutaten lassen sich austauschen: Die Menge wird so umgerechnet, dass Eiweiß, Energie oder Gewicht gleich bleibt.
- **Baukasten**: Protein, Beilage, Gemüse und Fett wählen, dazu Zubereitung und Geschmacksrichtung. Daraus entsteht ein Rezept mit Mengen und Kochschritten.
- **Einkaufsliste**:
  - Haupteinkauf (Standard: Samstag, sonntags ist zu; vorgekocht wird dann am Sonntag) und Frischeinkauf (Standard: Mittwoch). Ob eine Zutat in den Frischeinkauf kommt, entscheidet ihre Haltbarkeit. Für beide lässt sich die Uhrzeit wählen (vor dem Mittagessen, vor oder nach dem Abendessen); Mahlzeiten vor dem Einkauf zählen zum vorherigen.
  - Vorrat wird angerechnet, Packungsgrößen und Preise gelten pro Markt (Aldi, Lidl, Rewe).
  - Hinweise zum Einfrieren; Liste zum Kopieren oder Drucken.
  - „Eingekauft“ übernimmt alles in den Vorrat.
- **Vorrat**: Mengen mit Haltbarkeitsdatum. Grundvorrat wie Salz, Gewürze und Öl gilt als vorhanden, bis er als leer markiert wird.
- **Personen**:
  - Körperdaten, Aktivität, Kaloriendefizit, Protein- und Fettziele sowie feste tägliche Extras (z. B. Whey nach dem Training).
  - Ziel-Vorlagen (Abnehmen, Gewicht halten, Muskelaufbau), Eingabe als kg pro Woche, Warnungen bei zu strengen Zielen und Erklärungen zu allen Werten.
  - Gewichtsverlauf mit Trend und Anpassungsvorschlag.
- **Zutaten**: Nährwerte, Haltbarkeit, Packungen und Preise ansehen und anpassen, eigene Zutaten anlegen.

## Als App nutzen

1. https://bonsaistupser.github.io/ernaehrungsplaner/ in Chrome, Edge oder Firefox öffnen.
2. In Chrome/Edge über das Installieren-Symbol in der Adressleiste als App installieren. Danach startet der Planer in einem eigenen Fenster und funktioniert auch offline.
3. Daten sind an die Adresse gebunden: Was unter `localhost` gespeichert ist, ist in der Web-App nicht automatisch da. Dort unter „Daten“ eine Sicherung herunterladen und in der Web-App laden.

Die Datenseite erinnert nach zwei Wochen ohne Sicherung daran, eine neue herunterzuladen. Jeder Push auf `main` baut und veröffentlicht die App über GitHub Actions (`.github/workflows/deploy.yml`).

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
src/lib/                      Rechenlogik ohne UI: Ziele, Portionen, Einkauf, Tipps, Planer, Baukasten, Tausch
src/state/                    zustand-Store mit Persistenz, Export/Import und Hooks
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
- Preise: Richtwerte, in der App anpassbar.

Das Ergebnis der Prüfung des ursprünglichen 4-Wochen-Plans steht in [docs/plan-pruefung.md](docs/plan-pruefung.md).

> Der Planer ersetzt keine ärztliche oder ernährungstherapeutische Beratung.
