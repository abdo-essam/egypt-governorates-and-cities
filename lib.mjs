// Project codes are opaque. A historical prefix does not identify the current parent.
const ensure = (condition, message) => { if (!condition) throw Error(message) }
const index = rows => new Map(rows.map(x => [x.code, x]))
const normalize = s => s.replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
const byCode = (a, b) => a.code < b.code ? -1 : Number(a.code > b.code)
const types = ['governorates', 'cities', 'centers', 'localities', 'districts']

export function build(base, edits) {
  const tables = JSON.parse(JSON.stringify({...base, districts: edits.districts}))
  const {governorates, cities, centers, localities, districts} = tables
  const all = index([...cities, ...centers, ...localities])
  const parents = index(centers)
  const ids = new Set()
  const seen = new Set()
  for (const item of [...edits.corrections, ...edits.newCities, ...edits.additions, ...districts]) {
    ensure(item.refs.length && item.refs.every(k => edits.sources[k]?.url.startsWith('https://')),
           'Missing evidence for ' + item.code)
  }
  for (const row of all.values()) {
    row.refs = []
    row.aliases_ar = []
    row.aliases_en = []
  }
  for (const {code, place, from, to, refs} of edits.corrections) {
    const row = all.get(code)
    ensure(row && place === row.name_ar, 'Incorrect source record ' + code)
    ensure(Object.keys(from).length === Object.keys(to).length, 'Invalid edit ' + code)
    for (const [field, value] of Object.entries(to)) {
      const key = code + '/' + field
      ensure(['name_ar','name_en','type','center_code','center_codes'].includes(field), key)
      ensure(!seen.has(key) && field in from && row[field] === from[field], 'Stale edit ' + key)
      seen.add(key)
      if (field.startsWith('name_')) row['aliases_' + field.slice(-2)].push(row[field])
      row[field] = value
    }
    if (to.center_code) row.center_id = parents.get(to.center_code).id
    if (to.name_ar) row.name_ar_search = normalize(row.name_ar)
    if (to.name_en && row.name_en_source) row.name_en_source = 'curated'
    row.refs = [...new Set([...row.refs, ...refs])]
  }
  for (const {code, locality, name_ar, name_en, refs} of edits.newCities) {
    const loc = all.get(locality)
    ensure(loc?.type === 'city' && loc.governorate_code === code.slice(0,4), 'City origin ' + code)
    cities.push({
      id: loc.governorate_id * 1000 + Number(code.slice(-3)), code,
      governorate_id: loc.governorate_id, governorate_code: loc.governorate_code,
      name_ar, name_en, is_capital: 0, center_codes: loc.center_code,
      name_ar_search: normalize(name_ar), location_quality: loc.location_quality,
      latitude: loc.latitude, longitude: loc.longitude,
      refs: [...new Set([...refs, ...loc.refs])], aliases_ar: [], aliases_en: []
    })
  }
  for (const {code, center_code, name_ar, name_en, refs} of edits.additions) {
    const parent = parents.get(center_code)
    ensure(parent?.status === 'active' && code.startsWith(center_code + 'A'), 'Area parent ' + code)
    localities.push({
      id: 200000000 + parent.id * 100 + Number(code.slice(-2)), code, center_id: parent.id, center_code,
      governorate_id: parent.governorate_id, governorate_code: parent.governorate_code,
      type: 'neighborhood', name_ar, name_en, name_en_source: 'curated',
      name_ar_search: normalize(name_ar), notes_ar: null, source: 'review',
      location_quality: 'unknown', latitude: null, longitude: null, area_sqkm: null,
      refs, aliases_ar: [], aliases_en: []
    })
  }

  const children = new Map(centers.map(c => [c.code, []]))
  const unresolved = []
  for (const row of localities) {
    const p = parents.get(row.center_code)
    const reason = p.status === 'split' ? 'split_parent'
      : row.name_ar === 'قرية' ? 'ambiguous_name'
      : /^خارج (الزمام|زمام الشياخات)$/.test(row.name_ar) ? 'outside_boundary' : null
    row.address_status = reason ?? 'listed'
    if (reason && reason !== 'outside_boundary') unresolved.push({
      code: row.code, name_ar: row.name_ar, center_code: p.code, reason,
      successors: centers.filter(c => c.replaces_code === p.code).map(c => c.code)
    })
    children.get(p.code).push(row)
  }
  for (const row of centers) {
    row.locality_count = children.get(row.code).filter(x => x.address_status === 'listed').length
    row.address_status = row.type === 'zemam_out' ? 'outside_boundary'
      : row.status === 'split' ? 'split' : row.locality_count ? 'listed' : 'no_localities'
  }
  const gov = index(governorates)
  for (const key of types) {
    const rows = tables[key]
    const names = new Set()
    ids.clear()
    rows.sort(byCode)
    ensure(index(rows).size === rows.length, 'Repeated code in ' + key)
    for (const row of rows) {
      const k = row.code
      ensure(row.name_ar?.trim() && row.name_en?.trim(), 'Missing name ' + k)
      if (key !== 'districts') {
        ensure(Number.isSafeInteger(row.id) && !ids.has(row.id), 'ID conflict ' + k)
        ids.add(row.id)
      }
      if (key === 'governorates') continue
      ensure(gov.get(row.governorate_code)?.id === row.governorate_id, 'Governorate ' + k)
      const name = (row.center_code || row.governorate_code) + ':' + normalize(row.name_ar)
      ensure(!names.has(name), 'Duplicate within parent ' + name)
      names.add(name)
      if (key === 'localities') {
        const p = parents.get(row.center_code)
        ensure(p.id === row.center_id && p.governorate_id === row.governorate_id, 'Parent ' + k)
      }
      if (key === 'cities') {
        for (const code of row.center_codes.split(';')) {
          const p = parents.get(code)
          ensure(p?.governorate_id === row.governorate_id && p.status === 'active', 'City ' + k)
        }
      }
    }
  }
  const outstanding = centers.filter(x => x.address_status === 'no_localities').map(x => x.code)
  const counts = Object.fromEntries(types.map(k => [k, tables[k].length]))
  const moved = edits.corrections.filter(x => x.to.center_code).length
  const review = {counts, moved, no_localities: outstanding, unresolved}
  const tree = governorates.map(g => ({
    ...g, centers: centers.filter(c => c.governorate_id === g.id).map(c => ({
      ...c, localities: children.get(c.code).sort(byCode)
    }))
  }))
  return {...tables, 'egypt-divisions': tree, review}
}

export function outputs(data) {
  const files = {}
  for (const [key, rows] of Object.entries(data)) {
    files['data/' + key + '.json'] = types.includes(key)
      ? '[\n' + rows.map(x => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n'
      : JSON.stringify(rows, null, key === 'review' ? 2 : 0) + '\n'
  }
  return files
}
