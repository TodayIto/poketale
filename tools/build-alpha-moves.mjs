import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { binLinker, decodeZa, speciesOf } from './build-encounters.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const output = resolve(root, 'data/alpha-moves.json');
export const source = JSON.parse(readFileSync(resolve(root, 'data/sources/alpha-moves/source.json'), 'utf8'));
const showdown = process.env.SHOWDOWN_DIR || resolve(root, 'vendor/pokemon-showdown');
export const { Dex } = createRequire(import.meta.url)(resolve(showdown, 'dist/sim/index.js'));

async function readInputs(dir) {
  const files = {};
  for (const [path, sha] of Object.entries(source.sha256_of_source)) {
    let data;
    if (dir) data = readFileSync(resolve(dir, path));
    else {
      const response = await fetch(`https://raw.githubusercontent.com/kwsch/PKHeX/${source.commit}/${path}`);
      if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
      data = Buffer.from(await response.arrayBuffer());
    }
    assert.equal(createHash('sha256').update(data).digest('hex'), sha, path);
    files[basename(path)] = data;
  }
  return files;
}

function* wildLA(data) {
  for (const area of binLinker(data)) {
    const header = (area[0] + 2) & ~1;
    for (let i = 0; i < area[header + 1]; i++) {
      const offset = header + 2 + i * 8;
      if (area[offset + 3] !== 0) yield { species: area.readUInt16LE(offset), form: area[offset + 2] };
    }
  }
}

function personalRow(data, size, formOffset, species, form) {
  const first = data.readUInt16LE(species * size + formOffset);
  const count = data[species * size + formOffset + 2];
  const index = first && form && form < count ? first + form - 1 : species;
  return data.subarray(index * size, (index + 1) * size);
}

// Extract only the ordered move names that label the 61 bits in personal_la.
function shopMoves(text) {
  const list = text.match(/MoveShopMoves\s*=>\s*\[([^\]]+)\]/)?.[1];
  assert.ok(list, 'Missing MoveShopMoves');
  const ids = [...list.matchAll(/Move\.(\w+)/g)].map(([, name]) => {
    const move = Dex.moves.get(name);
    assert.ok(move.exists, `Unknown MoveShop move: ${name}`);
    return move.id;
  });
  assert.equal(ids.length, 61);
  assert.equal(new Set(ids).size, ids.length);
  return ids;
}

function build(files) {
  const speciesID = speciesOf(Dex);
  const shop = shopMoves(files['PersonalInfo8LA.cs'].toString('utf8'));
  const moves = new Map(Dex.moves.all().map(m => [m.num, m.id]));
  const zaSlots = ['encounter_za.pkl', 'encounter_hyperspace_za.pkl']
    .flatMap(file => decodeZa({ za: files[file] })).filter(slot => slot.alpha === 1);

  function table(slots, expectedCount, readMoves, sharedForms = {}) {
    const seen = new Set(), entries = new Map(), forms = {};
    for (const { species, form } of slots) {
      const key = `${species}/${form}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const id = speciesID(species, form);
      (forms[id] ??= []).push(form);
      const value = readMoves(species, form);
      if (entries.has(id)) assert.deepEqual(entries.get(id), value, `Conflicting moves for ${id} (${key})`);
      entries.set(id, value);
    }
    assert.equal(seen.size, expectedCount, 'Wild species/form count');
    const shared = Object.entries(forms).filter(([, list]) => list.length > 1);
    for (const [, list] of shared) list.sort((a, b) => a - b);
    assert.deepEqual(Object.fromEntries(shared), sharedForms, 'Forms sharing a Showdown ID');
    return Object.fromEntries([...entries].sort(([a], [b]) => a.localeCompare(b, 'en')));
  }

  const la = table(wildLA(files['encounter_la.pkl']), 259, (species, form) => {
    const row = personalRow(files.personal_la, 0xb0, 0x1e, species, form);
    const bits = row.readBigUInt64LE(0xa8);
    return shop.filter((_, i) => bits & (1n << BigInt(i))).sort();
  });
  const za = table(zaSlots, 379, (species, form) => {
    const row = personalRow(files.personal_za, 0x50, 0x18, species, form);
    const num = row.readUInt16LE(0x4e);
    assert.ok(num && moves.has(num), `Unknown AlphaMove ${num} for ${species}/${form}`);
    return moves.get(num);
  }, source.showdown.sharedFormsZA);
  return { la, za };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values } = parseArgs({ options: { fetch: { type: 'boolean' }, 'source-dir': { type: 'string' } } });
  if (!!values.fetch === !!values['source-dir']) throw new Error('Specify --fetch or --source-dir <PKHeX checkout>');
  const { la, za } = build(await readInputs(values['source-dir']));
  const lines = table => Object.entries(table).map(([id, value]) => `    "${id}": ${JSON.stringify(value)}`).join(',\n');
  writeFileSync(output, `{\n  "la": {\n${lines(la)}\n  },\n  "za": {\n${lines(za)}\n  }\n}\n`);
  console.log(`data/alpha-moves.json: LA ${Object.keys(la).length}, Z-A ${Object.keys(za).length} Showdown IDs`);
}
