import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

// Array-valued fields (aliases and source keys) retain their JSON representation.
function render(tables) {
  const result = {}
  const sql = ['-- Egypt address directory. Retain the credits in SOURCES.md.',
    'PRAGMA foreign_keys=ON;', 'BEGIN;']
  const cell = x => Array.isArray(x) ? JSON.stringify(x) : x
  const csv = x => '"' + String(cell(x) ?? '').replaceAll('"', '""') + '"'
  const literal = x => x == null ? 'NULL' : typeof x === 'number' ? String(x)
    : "'" + String(cell(x)).replaceAll("'", "''") + "'"
  for (const [name, rows] of Object.entries(tables)) {
    const fields = Object.keys(rows[0])
    const values = rows.map(row => fields.map(k => row[k]))
    result['exports/' + name + '.csv'] = '\uFEFF' + [fields, ...values]
      .map(row => row.map(csv).join(',')).join('\r\n') + '\r\n'
    const columns = fields.map(k => {
      if (k === 'code') return 'code TEXT PRIMARY KEY NOT NULL'
      if (k === 'id') return 'id INTEGER NOT NULL UNIQUE'
      if (k === 'governorate_code') return 'governorate_code TEXT NOT NULL REFERENCES governorates(code)'
      if (k === 'center_code') return 'center_code TEXT NOT NULL REFERENCES centers(code)'
      if (k === 'city_code') return 'city_code TEXT NOT NULL REFERENCES cities(code)'
      if (['latitude','longitude','area_sqkm'].includes(k)) return k + ' REAL'
      return k + (typeof rows.find(r => r[k] != null)?.[k] === 'number' ? ' INTEGER' : ' TEXT')
    })
    if (name === 'city_centers') columns.push('PRIMARY KEY(city_code, center_code)')
    sql.push('CREATE TABLE ' + name + ' (\n  ' + columns.join(',\n  ') + '\n);')
    for (const row of values) {
      sql.push('INSERT INTO ' + name + ' VALUES (' + row.map(literal).join(',') + ');')
    }
  }
  sql.push('CREATE INDEX localities_by_center ON localities(center_code, address_status);',
    'CREATE INDEX centers_by_governorate ON centers(governorate_code);', 'COMMIT;')
  result['exports/egypt-divisions.sql'] = sql.join('\n') + '\n'
  return result
}

function exportFiles(tables) {
  const city_centers = tables.cities.flatMap(city => city.center_codes.split(';')
    .map(center_code => ({city_code: city.code, center_code})))
  return render({...tables, city_centers})
}

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const tables = {}
for (const k of ['governorates','centers','cities','localities','districts']) {
  tables[k] = JSON.parse(await readFile('data/' + k + '.json', 'utf8'))
}
await mkdir('exports', {recursive:true})
for (const [path, data] of Object.entries(exportFiles(tables))) {
  if (process.argv.includes('--check')) {
    if (await readFile(path, 'utf8') !== data) throw Error('Stale file ' + path)
  } else {
    await writeFile(path, data)
  }
}
