import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const load = path => JSON.parse(readFileSync(new URL(path, import.meta.url)))
const data = key => load('data/' + key + '.json')
const rows = data('localities')
const cities = data('cities')
const districts = data('districts')
const centers = data('centers')
const review = data('review')
const tree = data('egypt-divisions')
const index = records => new Map(records.map(x => [x.code, x]))
const parents = index(centers)
const places = index(rows)
const byCode = index([...rows, ...centers, ...cities])
const sources = load('edits/sources.json')

test('flat and nested tables agree, including parent IDs, codes and address statuses', () => {
  assert.equal(tree.length, 27)
  assert.deepEqual(tree.map(({centers, ...g}) => g), data('governorates'))
  const found = new Set()
  for (const g of tree) {
    for (const {localities, ...p} of g.centers) {
      assert.deepEqual(p, parents.get(p.code))
      assert.equal(p.governorate_id, g.id)
      assert.equal(p.governorate_code, g.code)
      assert.equal(p.locality_count, localities.filter(x => x.address_status === 'listed').length)
      for (const row of localities) {
        assert(!found.has(row.code))
        found.add(row.code)
        assert.deepEqual(row, places.get(row.code))
        assert.equal(row.center_id, p.id)
        assert.equal(row.center_code, p.code)
        assert.equal(row.governorate_id, g.id)
        assert.equal(row.governorate_code, g.code)
      }
    }
  }
  assert.equal(found.size, rows.length)
  assert.equal(tree.flatMap(g => g.centers).length, centers.length)
})

test('every edit has a source and its proposed value appears in the export', () => {
  for (const edit of load('edits/corrections.json')) {
    const row = byCode.get(edit.code)
    for (const [k,v] of Object.entries(edit.to)) assert.equal(row[k],v)
    assert(edit.refs.every(ref => row.refs.includes(ref)))
  }
  for (const item of [...byCode.values(), ...districts]) {
    for (const ref of item.refs) assert.equal(new URL(sources[ref].url).protocol,'https:')
  }
  for (const item of load('edits/additions.json')) {
    const row = places.get(item.code)
    assert.equal(row.latitude, null)
    assert.equal(row.longitude, null)
    assert.equal(row.center_code, item.center_code)
  }
})

test('all 31 formerly empty units have evidence, ambiguous records remain discoverable', () => {
  const added = centers.filter(x => x.source === 'update_2023')
  assert.equal(added.length, 31)
  for (const c of added) {
    assert(c.locality_count > 0)
    assert(rows.some(x => x.center_code === c.code && x.refs.length))
  }
  const legacy = rows.filter(x => parents.get(x.center_code).status === 'split')
  assert(legacy.length < 98)
  for (const row of legacy) {
    assert.equal(row.address_status, 'split_parent')
    assert(review.unresolved.some(x => x.code === row.code && x.successors.length > 0))
  }
  assert.deepEqual(review.no_localities, ['EG2109'])
  assert.equal(places.get('EG340611').address_status,'ambiguous_name')
  assert(rows.filter(x => x.name_ar.startsWith('خارج ')).every(x => x.address_status !== 'listed' || !x.name_ar.includes('زمام')))
})

test('corrected localities and search aliases from the baseline audit', () => {
  for (const [k,p] of Object.entries({EG190508:'EG19C02', EG290210:'EG29C01', EG320216:'EG32C01',
    EG1511P01:'EG1503', EG160604:'EG16C01', EG240832:'EG24C05', EG240841:'EG24C04'})) {
    assert.equal(places.get(k).center_code,p)
  }
  for (const k of ['EG340504','EG350102']) assert.equal(places.get(k).type,'village')
  const amal = places.get('EG012616')
  assert.equal(amal.name_ar, 'مدينة الأمل الجديدة')
  assert(amal.aliases_ar.includes('عزبة الهجانة'))
  assert.equal(amal.name_ar_search,'مدينه الامل الجديده')
  assert.equal(districts.length,38)
  for (const n of ['السلام أول','السلام ثان','شرق مدينة نصر','غرب مدينة نصر']) {
    assert(districts.some(x => x.name_ar === n))
  }
})

test('city list uses active units, while separate city and locality codes are preserved', () => {
  for (const row of cities) {
    for (const c of row.center_codes.split(';')) {
      assert.equal(parents.get(c).status,'active')
      assert.equal(parents.get(c).governorate_code,row.governorate_code)
    }
  }
  for (const item of load('edits/newCities.json')) {
    assert.equal(places.get(item.locality).type,'city')
    assert.equal(byCode.get(item.code).center_codes,places.get(item.locality).center_code)
  }
  assert.equal(cities.filter(x => x.governorate_code === 'EG35').length,9)
  for (const n of ['أبو زنيمة','مسير','برج البرلس','ميت سلسيل']) {
    assert(cities.some(row => row.name_ar === n))
  }
})
