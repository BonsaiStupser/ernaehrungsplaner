# Prüfung des 4-Wochen-Plans

Stand: Dezember 2026. Die Werte stammen aus `npm run analyze`. Grundlage sind die Startrezepte in `src/data/recipes.json` und die neutralen Startpersonen (Person 1: Mann, 80 kg; Person 2: Frau, 63 kg; je Gewicht halten, 1,0 g Protein/kg). Wer eigene Werte einträgt, bekommt die Auswertung in der App.

## Was geändert wurde

| Befund im Ausgangsplan                                                                         | Änderung                                                                                                                                          |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Es gab nur Gerichtnamen, keine Mengen, Zutaten oder Kochschritte.                              | 111 vollständige Rezepte mit festen Mengen für 2 Portionen, Kochschritten und Tipps.                                                              |
| Der Nährstoff-Check war nur eine grobe Schätzung.                                              | Berechnung von 32 Nährstoffen aus USDA-Daten, pro Person und Tag.                                                                                 |
| Minestrone wurde mit zwei Eiern serviert (passt geschmacklich nicht).                          | Dazu gibt es jetzt Hüttenkäse-Kräuterbrot.                                                                                                        |
| W4-Mittwoch hatte zweimal Gurkensalat.                                                         | Lachs-Frikadellen kommen jetzt mit grünem Bohnensalat.                                                                                            |
| Einige Snacks hatten zu wenig Eiweiß.                                                          | Mit Hüttenkäse oder Skyr ergänzt.                                                                                                                 |
| Angebrochene Packungen blieben übrig.                                                          | Frisches und Konserven auf ganze Packungen gerundet (höchstens ±25 %), Fleisch immer ganze Packung. Lagerware wie Reis und Couscous wird gewogen. |
| Pute (800-g-Packung) und Hähnchen (600-g-Packung) ergaben 400 g bzw. 300 g Fleisch pro Person. | Beide in 400-g-Packungen, also 200 g pro Person (15 Rezepte).                                                                                     |
| Snacks mit griechischem Joghurt hatten 250 g pro Person (bis 450 kcal).                        | Joghurt auch im 150-g-Becher: Snacks mit 150 g pro Person, andere Rezepte auf ganze Becher gerundet.                                              |
| Bulgur                                                                                         | Durch Couscous ersetzt.                                                                                                                           |
| Gekocht wird mit normalen Produkten.                                                           | Normales Rinderhack, normale Sojasauce und übliche Salzmengen; Frischkäse, Mozzarella, Kokosmilch und Joghurt in normaler statt Light-Variante.   |

## Ergebnis (Durchschnitt pro Tag über 4 Wochen, alle vier Mahlzeiten geplant, Aufteilung 50 % / 50 %)

| Nährstoff       | Person 1     | Ziel    | Person 2     | Ziel    |
| --------------- | ------------ | ------- | ------------ | ------- |
| Energie         | 2.266 kcal   | 2.630   | 2.266 kcal   | 1.990   |
| Protein         | 173 g        | ≥ 80    | 173 g        | ≥ 63    |
| Ballaststoffe   | 41 g         | 30      | 41 g         | 30      |
| Natrium         | **3.058 mg** | ≤ 2.000 | **3.058 mg** | ≤ 2.000 |
| Calcium         | 1.236 mg     | 1.000   | 1.236 mg     | 1.000   |
| Eisen           | 20,7 mg      | 11      | 20,7 mg      | 16      |
| Jod (Schätzung) | 208 µg       | 150     | 208 µg       | 150     |
| Vitamin D       | **8,3 µg**   | 20      | **8,3 µg**   | 20      |
| EPA + DHA       | 1.028 mg     | 250     | 1.028 mg     | 250     |

Alle anderen Vitamine und Mineralstoffe liegen bei beiden deutlich über 100 % des Referenzwerts.

## Bewertung und Empfehlungen

- **Portionen:** Gekocht wird immer das ganze Rezept. Jede Person bekommt einen festen Anteil (Standard 50 % / 50 %, einstellbar unter „Personen“); deshalb sind die Werte oben für beide gleich. Wer weniger braucht, stellt dort einen kleineren Anteil ein. Mit nur zwei oder drei Mahlzeiten am Tag liegt die Energie entsprechend niedriger; die Tagesbilanz im Wochenplan zeigt die Lücke.
- **Protein:** Die Rezepte sind eiweißreich. Die Startwerte (1,0 g/kg) werden deutlich überschritten, was für gesunde Erwachsene unbedenklich ist.
- **Salz:** Die Rezepte sind normal gesalzen. Der Natriumwert liegt damit über dem Orientierungswert der DGE (6 g Salz ≈ 2.400 mg Natrium). Die größten Quellen sind Jodsalz, Sojasauce, Brühe, Hüttenkäse, Brot und Käse.
- **Vitamin D:** Im Winter ist der Bedarf über Lebensmittel nicht zu decken, auch nicht mit zwei Portionen Fettfisch pro Woche. Den Spiegel ärztlich bestimmen lassen und nach Absprache ergänzen.
- **Jod:** Die Versorgung hängt stark von Jodsalz und Seefisch ab. Beim Brotkauf auf Jodsalz achten und 1–2× pro Woche Seefisch einplanen.
