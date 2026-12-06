import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { speciesOf } from './build-encounters.mjs';
import { rows, readSources as fishingSources } from './build-fishing.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIR = 'data/sources/wild-tera';
export const OUT = 'data/wild-tera.json';
export const COMMIT = '6c9583883c7551ac74a4b74180cead249d4277b8';
export const RESOURCE = 'PKHeX.Core/Resources/legality/wild/Gen9/encounter_fixed_paldea.pkl';
const SOURCE_SHA = 'ab94f889b346e5dd4b6278846c8502d9b48afdc23dc7aaacdf57c6a42a93c45e';
const SOURCE_URL = `https://raw.githubusercontent.com/kwsch/PKHeX/${COMMIT}/${RESOURCE}`;
const TYPES = ['Normal','Fighting','Flying','Poison','Ground','Rock','Bug','Ghost','Steel','Fire','Water','Grass','Electric','Psychic','Ice','Dragon','Dark','Fairy'];
const sha = value => createHash('sha256').update(value).digest('hex');
const read = file => readFileSync(resolve(ROOT, file), 'utf8').replace(/\r\n/g, '\n');

/** PKHeX EncounterFixed9: 20-byte records, GemType 2..19 or 101 (Stellar). */
export function decodeWildTera(data) {
  if (!data.length || data.length % 20) throw new Error('Invalid fixed-spawn table size');
  const result = [];
  for (let i = 0; i < data.length; i += 20) {
    const b = data.subarray(i, i + 20), tera = b[5];
    if (tera < 2) continue; // Ordinary fixed spawns are not glowing wild Tera Pokémon.
    if (!(tera >= 2 && tera <= 19) && tera !== 101) throw new Error(`Unknown GemType ${tera}`);
    result.push({ id: sha(b).slice(0, 16), species: b.readUInt16LE(0), form: b[2], level: b[3], perfect: b[4], tera,
      gender: b[6], ability: b[7] === 255 ? -1 : b[7],
      move1: b.readUInt16LE(8), move2: b.readUInt16LE(10), move3: b.readUInt16LE(12), move4: b.readUInt16LE(14),
      location1: b[16], location2: b[17], location3: b[18], location4: b[19] });
  }
  return result;
}

export async function fetchSource(file = null) {
  let bytes;
  if (file) bytes = readFileSync(resolve(ROOT, file));
  else {
    const response = await fetch(SOURCE_URL);
    if (!response.ok) throw new Error(`${SOURCE_URL}: ${response.status}`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (sha(bytes) !== SOURCE_SHA) throw new Error('Fixed-spawn source checksum mismatch');
  const records = decodeWildTera(bytes);
  const csv = `${Object.keys(records[0]).join(',')}\n${records.map(r => Object.values(r).join(',')).join('\n')}\n`;
  mkdirSync(resolve(ROOT, DIR), { recursive: true });
  writeFileSync(resolve(ROOT, DIR, 'slots.csv'), csv);
  writeFileSync(resolve(ROOT, DIR, 'source.json'), JSON.stringify({ repository: 'https://github.com/kwsch/PKHeX', commit: COMMIT,
    resource: RESOURCE, sha256_of_source: SOURCE_SHA, license: 'GPL-3.0; game encounter data, no PKHeX code copied',
    parser: 'EncounterFixed9.cs / IGemType.cs; decoded by tools/build-wild-tera.mjs',
    selection: 'Only specified Tera types (GemType 2..19 and Stellar 101); preserve all listed met-location areas.',
    files: ['slots.csv'], sha256: { 'slots.csv': sha(csv) }, names: 'data/sources/fishing/pkhex/text_sv_00000_{en,ko}.txt' }, null, 2) + '\n');
}

export function readSource() {
  const meta = JSON.parse(read(`${DIR}/source.json`)), text = read(`${DIR}/slots.csv`);
  if (sha(text) !== meta.sha256['slots.csv']) throw new Error('Wild Tera CSV checksum mismatch');
  return rows(text);
}

export function buildWildTera(source, Dex, names) {
  const species = speciesOf(Dex), moves = new Map(Dex.moves.all().map(m => [m.num, m.id]));
  const entries = new Map(), places = new Map();
  for (const row of source) {
    const tera = Number(row.tera), teraType = tera === 101 ? 'Stellar' : TYPES[tera - 2];
    if (!teraType) throw new Error(`Unknown Tera type ${tera}`);
    const locations = [1,2,3,4].map(n => Number(row[`location${n}`])).filter(Boolean);
    if (!locations.length) throw new Error(`No location: ${row.id}`);
    const moveIds = [1,2,3,4].map(n => Number(row[`move${n}`])).filter(Boolean).map(n => {
      if (!moves.has(n)) throw new Error(`Unknown move ${n}`);
      return moves.get(n);
    });
    entries.set(row.id, { id: row.id, species: species(Number(row.species), Number(row.form)), level: Number(row.level),
      teraType, perfect: Number(row.perfect), gender: Number(row.gender), ability: Number(row.ability), moves: moveIds, locations });
    for (const id of locations) {
      const en = names.en[id]?.trim(), ko = names.ko[id]?.trim();
      if (!en || !ko) throw new Error(`Missing SV location name ${id}`);
      const region = id >= 132 && id <= 171 ? 'kitakami' : 'paldea'; // Blueberry uses Paldea in PokéTale's world model.
      const key = `${region}|${en}`;
      if (!places.has(key)) places.set(key, { id: `sv-${id}`, region, en: [en], ko: [ko], locations: [], encounters: [] });
      const place = places.get(key);
      if (!place.locations.includes(id)) place.locations.push(id);
      if (!place.encounters.includes(row.id)) place.encounters.push(row.id);
    }
  }
  return { source: { repository: 'kwsch/PKHeX', commit: COMMIT, resource: RESOURCE },
    note: 'Fixed wild Tera spawns. Locations are valid met-location areas, not exact map coordinates. No spawn percentages are supplied by the source.',
    encounters: [...entries.values()], places: [...places.values()] };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const fileAt = process.argv.indexOf('--source-file');
  if (fileAt >= 0 || process.argv.includes('--fetch')) await fetchSource(fileAt >= 0 ? process.argv[fileAt + 1] : null);
  const { Dex } = createRequire(import.meta.url)(resolve(ROOT, 'vendor/pokemon-showdown/dist/sim/index.js'));
  const names = fishingSources();
  const table = buildWildTera(readSource(), Dex, Object.fromEntries(['en','ko'].map(lang =>
    [lang, names[`pkhex/text_sv_00000_${lang}.txt`].replace(/\r/g, '').split('\n')])));
  writeFileSync(resolve(ROOT, OUT), JSON.stringify(table, null, 2) + '\n');
  console.log(`${OUT}: ${table.encounters.length} encounters (${table.encounters.filter(e => e.teraType === 'Stellar').length} Stellar), ${table.places.length} named areas`);
}
