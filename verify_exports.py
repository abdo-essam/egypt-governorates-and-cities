"""Check that CSV, SQLite and JSON represent the same records. No dependencies."""
import csv
import json
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parent
EXPORT = ROOT / 'exports'


def field(value):
    if isinstance(value, list):
        return json.dumps(value, separators=(',', ':'), ensure_ascii=False)
    return value


def verify():
    db = sqlite3.connect(':memory:')
    db.row_factory = sqlite3.Row
    db.executescript((EXPORT / 'egypt-divisions.sql').read_text(encoding='utf-8'))
    assert db.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
    assert not db.execute('PRAGMA foreign_key_check').fetchall()
    links = []
    for name in ('governorates', 'centers', 'cities', 'localities', 'districts', 'city_centers'):
        if name == 'city_centers':
            rows = links
        else:
            rows = json.loads((ROOT / 'data' / (name + '.json')).read_text(encoding='utf-8'))
        if name == 'cities':
            links = [dict(city_code=x['code'], center_code=code)
                     for x in rows for code in x['center_codes'].split(';')]
        with (EXPORT / (name + '.csv')).open(encoding='utf-8-sig', newline='') as file:
            csv_rows = list(csv.DictReader(file))
        sql_rows = db.execute(f'SELECT * FROM {name} ORDER BY rowid').fetchall()
        assert len(rows) == len(csv_rows) == len(sql_rows), name
        for i, (original, csv_row, sql_row) in enumerate(zip(rows, csv_rows, sql_rows)):
            values = {k: field(v) for k, v in original.items()}
            assert values == dict(sql_row), (name, i, 'SQL')
            assert {k: '' if v is None else str(v) for k, v in values.items()} == csv_row, (name, i, 'CSV')
        print(f'{name}: {len(rows)} rows match')
    db.close()


if __name__ == '__main__':
    verify()
