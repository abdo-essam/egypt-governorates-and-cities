# Egypt Governorates and Cities · محافظات ومدن مصر

دليل عناوين مصري بالعربية والإنجليزية. يضم المحافظات والمدن والمراكز والأقسام والقرى والشياخات ومناطق محلية. آخر مراجعة لهذه النسخة كانت في 25 ديسمبر 2026. **التغطية جزئية**، وبعض الأسماء والإحداثيات ترجع إلى عام 2017.

A bilingual address directory for Egypt. Download the tables directly, or browse the [nested JSON](data/egypt-divisions.json) for governorate → center or police district → locality. The independent city list and Cairo municipal districts have separate files.

| Table | Rows | Download |
| --- | ---: | --- |
| المحافظات · Governorates | 27 | [JSON](data/governorates.json) · [CSV](exports/governorates.csv) |
| المدن · Cities | 275 | [JSON](data/cities.json) · [CSV](exports/cities.csv) |
| المراكز والأقسام والوحدات الأخرى · Centers and districts, including legacy records | 418 | [JSON](data/centers.json) · [CSV](exports/centers.csv) |
| القرى والمدن والشياخات والمناطق · Localities | 5,814 | [JSON](data/localities.json) · [CSV](exports/localities.csv) |
| أحياء القاهرة الإدارية · Cairo municipal districts | 38 | [JSON](data/districts.json) · [CSV](exports/districts.csv) |
| ربط المدن بالمراكز والأقسام · City to center links | 367 | [CSV](exports/city_centers.csv) |

[SQLite import script](exports/egypt-divisions.sql) · [Unresolved records](data/review.json) · [Attribution and reuse](SOURCES.md) · [Original audit in Arabic](egypt-data-audit.md)

## ما الذي تغير؟

- صححنا تبعية 122 سجلًا محليًا، وأضفنا 16 مدينة إلى قائمة المدن و41 منطقة إلى السجلات المحلية. لكل مركز وقسم من الوحدات الـ31 التي كانت فارغة سجلات تابعة الآن، وقد تظل التغطية ناقصة.
- من أمثلة التصحيح نقل أم عزام إلى مركز القصاصين الجديدة، وتنيدة إلى مركز بلاط، وإدراج أبو زنيمة ضمن المدن. يظل اسم عزبة الهجانة متاحًا للبحث عن مدينة الأمل الجديدة.
- أضفنا [أحياء القاهرة](data/districts.json) بحسب [تقسيم المحافظة](https://www.cairo.gov.eg/ar/governorate-entities/areas/). يعرض هذا الملف الأحياء الإدارية منفصلة عن أقسام الشرطة.
- ما زالت 29 تبعية قديمة بحاجة إلى مراجعة بعد تقسيم وحدات، وسجل واحد اسمه «قرية» يحتاج إلى تمييز. احتفظنا بها في [قائمة المراجعة](data/review.json). أبقينا كود مركز الجيزة القديم `EG2109` للتوافق. استخدم `EG21C01` لأبو النمرس.

## Using the data

Join on explicit fields such as `governorate_code` and `center_code`. Original IDs and codes are retained even after reassignment. Names repeat and code prefixes can describe an older parent. The city list overlaps with localities. Its `center_codes` field uses a semicolon separator for cities spanning multiple jurisdictions.

For address forms, show centers and localities with `address_status === "listed"` and allow free text for missing addresses. A listed record may still need review. Search `aliases_ar` and `aliases_en` alongside the current names. Coordinates for newly added areas are null when unknown.

```python
import json
from pathlib import Path

rows = json.loads(Path("data/localities.json").read_text(encoding="utf-8"))
villages = [r["name_ar"] for r in rows
            if r["center_code"] == "EG19C02"
            and r["type"] == "village" and r["address_status"] == "listed"]
assert "أم عزام" in villages
```

Import the SQL into a new SQLite database with `sqlite3 egypt.db < exports/egypt-divisions.sql`. CSV and SQL store arrays as JSON text. The SQL includes a normalized `city_centers` table.

## Coverage and corrections

This is a community dataset. The review checks records against selected sources and preserves the original 2017 base with later corrections. The publication date does not establish nationwide currency. The locality table contains 4,506 rows classified as villages, 1,062 as neighborhoods or areas, 235 as cities and 11 as other. These are data labels, not official totals. Coverage of hamlets, informal areas and new developments varies. Coordinates and areas may be approximate. No boundary polygons were updated.

Each edited record has `refs` pointing to [sources](edits/sources.json). An empty list indicates no targeted edit here. Some references describe civil registration or police jurisdictions. The [change list](edits/corrections.json) shows the exact fields checked. To report an error, include the code, the proposed change, a dated source and any former names. Never infer the current parent from the nearest point alone.

## Rebuild and test

Node.js 20+ and Python 3 use only standard libraries. Run the tests on the included files without network access.

```sh
node --test test.mjs
node export.mjs --check
python3 verify_exports.py
```

To rebuild from the [pinned upstream version](https://github.com/Zeyad-Mohamed1/egypt-governorates-cities-villages/tree/56637b5cdf638a553f31d0305f6c7dd4eed1f799), run `node build.mjs` followed by `node export.mjs`. The first build fetches four JSON files into `.cache/`. Use `node build.mjs --offline --check` with that cache to verify the checked-in data without rewriting it. Keep the [source credits](SOURCES.md) with redistributed copies.
