import {readFile, mkdir, writeFile, rename} from 'node:fs/promises'
import {build, outputs} from './lib.mjs'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const revision = '56637b5cdf638a553f31d0305f6c7dd4eed1f799'
const baseURL = 'https://raw.githubusercontent.com/Zeyad-Mohamed1/egypt-governorates-cities-villages/' + revision + '/data/'
const sizes = {governorates: 27, cities: 259, centers: 418, localities: 5773}
const json = async path => JSON.parse(await readFile(path, 'utf8'))
const base = {}, edits = {}
const check = process.argv.includes('--check')
await mkdir('.cache', {recursive:true})
for (const [key, size] of Object.entries(sizes)) {
  const path = '.cache/' + key + '.json'
  try {
    base[key] = await json(path)
  } catch (err) {
    if (err.code !== 'ENOENT' || process.argv.includes('--offline')) throw err
    const response = await fetch(baseURL + key + '.json', {signal: AbortSignal.timeout(60000)})
    if (!response.ok) throw Error(key + ': HTTP ' + response.status)
    const body = await response.text()
    base[key] = JSON.parse(body)
    if (base[key].length !== size) throw Error('Unexpected download ' + key)
    await writeFile(path, body)
  }
  if (base[key].length !== size) throw Error('Unexpected upstream size ' + key)
}
for (const key of ['sources', 'corrections', 'newCities', 'additions', 'districts']) {
  edits[key] = await json('edits/' + key + '.json')
}
const data = build(base, edits)
const files = outputs(data)
await mkdir('data', {recursive:true})
for (const [name, body] of Object.entries(files)) {
  if (check) {
    if (await readFile(name, 'utf8') !== body) throw Error('Stale file ' + name)
  } else {
    await writeFile(name + '.tmp', body)
    await rename(name + '.tmp', name)
  }
}
console.log(data.review.counts, {moved: data.review.moved, unresolved: data.review.unresolved.length})
