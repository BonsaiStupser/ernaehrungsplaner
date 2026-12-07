#!/usr/bin/env python3
"""Erzeugt src/data/ingredients.json aus data/ingredients.csv und USDA FoodData Central.

Quelle der Nährwerte: USDA FoodData Central, SR Legacy (April 2018), gemeinfrei (CC0).
Die CSV ordnet jeder Zutat einen SR-Legacy-Eintrag (fdc_id) zu. Optional:
  scale     – Faktor auf alle USDA-Werte (z. B. Brot aus Mehl, Kokosmilch light)
  override  – feste Werte pro 100 g für deutsche Produkte, z. B. "kcal=67 protein=12"
  iodine    – Jod in µg/100 g (Schätzwert, USDA enthält kein Jod)
  use_up    – „ja“/„nein“: angebrochene Packung im Rezept aufbrauchen (leer = Standard der App)

Aufruf:
  python3 scripts/build_ingredients.py            # lädt die USDA-Daten bei Bedarf herunter
  python3 scripts/build_ingredients.py <usda-dir> # nutzt ein entpacktes SR-Legacy-Verzeichnis
"""

from __future__ import annotations

import csv
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT / "data" / "ingredients.csv"
OUT_PATH = ROOT / "src" / "data" / "ingredients.json"
CACHE_DIR = ROOT / ".cache" / "usda"
USDA_URL = "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip"

# App-Schlüssel -> (USDA nutrient_id, Faktor zur App-Einheit)
NUTRIENTS: dict[str, tuple[int, float]] = {
    "kcal": (1008, 1),
    "protein": (1003, 1),
    "fat": (1004, 1),
    "carbs": (1005, 1),
    "fiber": (1079, 1),
    "sugar": (2000, 1),
    "satFat": (1258, 1),
    "sodium": (1093, 1),
    "potassium": (1092, 1),
    "calcium": (1087, 1),
    "magnesium": (1090, 1),
    "phosphorus": (1091, 1),
    "iron": (1089, 1),
    "zinc": (1095, 1),
    "copper": (1098, 1),
    "manganese": (1101, 1),
    "selenium": (1103, 1),
    "vitA": (1106, 1),
    "vitD": (1114, 1),
    "vitE": (1109, 1),
    "vitK": (1185, 1),
    "vitC": (1162, 1),
    "thiamin": (1165, 1),
    "riboflavin": (1166, 1),
    "niacin": (1167, 1),
    "pantothenic": (1170, 1),
    "vitB6": (1175, 1),
    "folate": (1190, 1),
    "vitB12": (1178, 1),
    "ala": (1404, 1),
}
# EPA + DHA in mg (USDA liefert g)
EPA_DHA = (1278, 1272)
# Falls ALA (n-3) fehlt, wird PUFA 18:3 gesamt genommen.
ALA_FALLBACK = 1270


def usda_dir(arg: str | None) -> Path:
    if arg:
        return Path(arg)
    target = CACHE_DIR / "FoodData_Central_sr_legacy_food_csv_2018-04"
    if not target.exists():
        print("Lade USDA SR Legacy herunter …", file=sys.stderr)
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(USDA_URL) as resp:
            data = resp.read()
        zipfile.ZipFile(io.BytesIO(data)).extractall(CACHE_DIR)
    return target


def load_usda(base: Path, wanted: set[str]) -> tuple[dict[str, str], dict[str, dict[int, float]]]:
    names: dict[str, str] = {}
    with open(base / "food.csv", newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["fdc_id"] in wanted:
                names[row["fdc_id"]] = row["description"]
    values: dict[str, dict[int, float]] = {fid: {} for fid in wanted}
    with open(base / "food_nutrient.csv", newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            fid = row["fdc_id"]
            if fid in values and row["amount"]:
                values[fid][int(row["nutrient_id"])] = float(row["amount"])
    return names, values


def parse_packs(spec: str) -> list[dict]:
    stores = {"A": "Aldi", "L": "Lidl", "R": "Rewe"}
    packs = []
    for part in filter(None, spec.split(",")):
        store, rest = part.split("=")
        amount, price = rest.split("@")
        packs.append({"store": stores[store], "amount": float(amount), "price": float(price)})
    return packs


def rnd(x: float) -> float:
    if x == 0:
        return 0
    if abs(x) >= 100:
        return round(x, 1)
    if abs(x) >= 1:
        return round(x, 2)
    return round(x, 4)


def main() -> None:
    with open(CSV_PATH, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f, delimiter=";"))
    base = usda_dir(sys.argv[1] if len(sys.argv) > 1 else None)
    names, values = load_usda(base, {r["fdc"] for r in rows})

    out = []
    seen = set()
    for r in rows:
        if r["id"] in seen:
            raise SystemExit(f"Doppelte Zutat-ID: {r['id']}")
        seen.add(r["id"])
        fid = r["fdc"]
        if fid not in names:
            raise SystemExit(f"USDA-Eintrag {fid} für {r['id']} nicht gefunden")
        src = values[fid]
        scale = float(r["scale"] or 1)
        n: dict[str, float] = {}
        for key, (nid, factor) in NUTRIENTS.items():
            n[key] = src.get(nid, 0.0) * factor * scale
        if not src.get(1404) and src.get(ALA_FALLBACK):
            n["ala"] = src[ALA_FALLBACK] * scale
        n["epaDha"] = sum(src.get(nid, 0.0) for nid in EPA_DHA) * 1000 * scale
        n["iodine"] = float(r["iodine"] or 0)
        overridden = []
        for pair in filter(None, r["override"].split(" ")):
            k, v = pair.split("=")
            if k not in n:
                raise SystemExit(f"Unbekannter Nährstoff '{k}' bei {r['id']}")
            n[k] = float(v)
            overridden.append(k)

        source = f"USDA SR Legacy {fid}: {names[fid]}"
        if scale != 1:
            source += f" × {scale}"
        if overridden:
            source += f"; angepasst an deutsche Produkte: {', '.join(overridden)}"

        item = {
            "id": r["id"],
            "name": r["name"],
            "group": r["group"],
            "shop": r["shop"],
            "shelfDays": int(r["shelf"]),
            "staple": r["staple"] == "yes",
            "nutrients": {k: rnd(v) for k, v in n.items()},
            "source": source,
            "packs": parse_packs(r["packs"]),
        }
        if r["piece_g"]:
            item["piece"] = {"grams": float(r["piece_g"]), "label": r["piece_label"]}
        if r.get("use_up"):
            item["useUp"] = r["use_up"] == "ja"
        out.append(item)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(out)} Zutaten nach {OUT_PATH.relative_to(ROOT)} geschrieben")


if __name__ == "__main__":
    main()
