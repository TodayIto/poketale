import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { rows } from './build-fishing.mjs';
import { speciesOf } from './build-encounters.mjs';
import { crystalOddsByPlace, keepCrystalOddsSources, readCrystalOddsSources } from './tera-crystal-odds.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
export const OUT = 'data/tera-crystals.json';
const SRC = 'data/sources/tera-crystals';

const PKHEX_COMMIT = '6c9583883c7551ac74a4b74180cead249d4277b8';
const PKHEX = `https://raw.githubusercontent.com/kwsch/PKHeX/${PKHEX_COMMIT}/PKHeX.Core/Resources`;
export const REGIONS = Object.freeze({ paldea: 'legality/wild/Gen9/encounter_gem_paldea.pkl', kitakami: 'legality/wild/Gen9/encounter_gem_kitakami.pkl',
  blueberry: 'legality/wild/Gen9/encounter_gem_blueberry.pkl' });
const SIZE = 0x18;
export const STARS = Object.freeze([1, 2, 3, 4, 5, 6]);

const sha = data => createHash('sha256').update(typeof data === 'string' ? data.replace(/\r\n/g, '\n') : data).digest('hex');
const unrows = list => (list.length ? `${Object.keys(list[0]).join(',')}\n${list.map(r => Object.values(r).join(',')).join('\n')}\n` : '');
const read = file => readFileSync(resolve(root, file), 'utf8').replace(/\r\n/g, '\n');

/** One region's file -> its records as stored */
export function decodeTera(region, buf) {
  if (!buf.length || buf.length % SIZE) throw new Error(`${region}: ${buf.length} 바이트 - ${SIZE} 바이트 칸의 묶음이 아님`);
  return Array.from({ length: buf.length / SIZE }, (_, i) => {
    const d = buf.subarray(i * SIZE, (i + 1) * SIZE);
    return { region, slot: i, species: d.readUInt16LE(0), form: d[2], gender: d[3], ability: d[4], perfect: d[5], shiny: d[6], level: d[7],
      move1: d.readUInt16LE(8), move2: d.readUInt16LE(10), move3: d.readUInt16LE(12), move4: d.readUInt16LE(14), tera: d[16], index: d[17], stars: d[18],
      weight: d[19], minScarlet: d.readInt16LE(20), minViolet: d.readInt16LE(22) };
  });
}

async function keepSources(from) {
  const bins = {};
  for (const [region, path] of Object.entries(REGIONS)) {
    if (from) bins[region] = readFileSync(resolve(from, path.split('/').pop()));
    else {
      const response = await fetch(`${PKHEX}/${path}`);
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      bins[region] = Buffer.from(await response.arrayBuffer());
    }
  }
  const csv = unrows(Object.entries(bins).flatMap(([region, buf]) => decodeTera(region, buf)));
  mkdirSync(resolve(root, SRC), { recursive: true });
  writeFileSync(resolve(root, SRC, 'slots.csv'), csv);
  const source = {
    game: 'Scarlet / Violet + The Teal Mask + The Indigo Disk - Tera Raid Battles (the games\' own, not distribution raids)',
    pkhex: { repository: 'https://github.com/kwsch/PKHeX', commit: PKHEX_COMMIT, path: 'PKHeX.Core/Resources',
      license: 'GPL-3.0 (PKHeX 저장소) - 우리 AGPL-3.0 와 함께 쓸 수 있음. 게임에서 뽑은 테라 레이드 표만 쓰고 PKHeX 코드는 쓰지 않음 (풀기는 tools/build-tera-crystals.mjs)' },
    files: ['slots.csv'],
    sha256: { 'slots.csv': sha(csv) },
    derived: {
      'slots.csv': { from: Object.values(REGIONS), sha256_of_source: Object.fromEntries(Object.entries(REGIONS).map(([region, path]) => [path, sha(bins[region])])),
        rule: '0x18 바이트 칸 (PKHeX EncounterTera9 차례) 을 tools/build-tera-crystals.mjs (decodeTera) 로 풀어 칸 값 그대로 CSV 로 - 모든 칸, region 은 파일 이름' },
    },
    normalization: 'UTF-8, CRLF normalized to LF before hashing',
  };
  writeFileSync(resolve(root, SRC, 'source.json'), `${JSON.stringify(source, null, 2)}\n`);
}

/** The kept CSV, checked against its source.json */
export function readSources() {
  const source = JSON.parse(read(`${SRC}/source.json`));
  const text = read(`${SRC}/slots.csv`);
  if (sha(text) !== source.sha256['slots.csv']) throw new Error('테라 결정 원본 체크섬 불일치: slots.csv');
  return rows(text);
}

/** Gender byte (stored + 1): 0 any, 1 male, 2 female, 3 genderless */
const GENDER = Object.freeze({ 0: null, 1: 'M', 2: 'F', 3: null });

export function regionZonePlaces() {
  const zone = JSON.parse(read('data/zone.json')), encounters = JSON.parse(read('data/encounters.json'));
  const blueberry = new Set(encounters.games.sv.places.filter(p => p.part === 'blueberry').map(p => p.en));
  const { paldea, kitakami } = zone.games.sv;
  if (![...blueberry].every(en => paldea.places.some(p => p.en[0] === en))) throw new Error('블루베리 장소가 data/zone.json 팔데아 장소에 없음');
  return {
    paldea: paldea.places.filter(p => !blueberry.has(p.en[0])),
    kitakami: kitakami.places,
    blueberry: paldea.places.filter(p => blueberry.has(p.en[0])),
  };
}

export const regionPlaces = () => Object.fromEntries(Object.entries(regionZonePlaces()).map(([region, places]) => [region, places.map(p => p.id).sort()]));

/** The crystal table from the kept records */
export function buildTeraCrystals(records, Dex, places = regionPlaces()) {
  const species = speciesOf(Dex), moves = new Map(Dex.moves.all().filter(m => m.num > 0 && !m.isZ && !m.isMax).map(m => [m.num, m.id]));
  const odds = crystalOddsByPlace(readCrystalOddsSources(), regionZonePlaces());
  const glow = Object.fromEntries(Object.entries(odds).map(([region, { found }]) => [region,
    Object.fromEntries(Object.entries(found).filter(([id]) => places[region].includes(id)).map(([id, { percent }]) => [id, percent]))]));
  const out = Object.fromEntries(Object.keys(REGIONS).map(region => [region, Object.fromEntries(STARS.map(s => [s, []]))]));
  for (const r of records) {
    const stars = Number(r.stars), s = Number(r.minScarlet) !== -1, v = Number(r.minViolet) !== -1;
    if (Number(r.index) !== 0 || !STARS.includes(stars) || !(s || v)) continue;
    if (Number(r.tera) !== 1) throw new Error(`${r.region} ${r.slot}: 테라 타입이 무작위(1)가 아님 (${r.tera})`);
    const moveIds = [1, 2, 3, 4].map(n => Number(r[`move${n}`])).filter(Boolean).map(n => {
      if (!moves.has(n)) throw new Error(`${r.region} ${r.slot}: 기술 번호 ${n} 이 Showdown 에 없음`);
      return moves.get(n);
    });
    out[r.region][stars].push([species(Number(r.species), Number(r.form)), Number(r.level), Number(r.perfect), Number(r.ability), GENDER[Number(r.gender)] ?? null,
      s && v ? 'sv' : s ? 's' : 'v', moveIds]);
  }
  for (const region of Object.values(out)) for (const list of Object.values(region)) list.sort((a, b) => a[0].localeCompare(b[0]) || JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return {
    source: `PKHeX ${PKHEX_COMMIT.slice(0, 12)} legality/wild/Gen9/encounter_gem_*.pkl (tools/build-tera-crystals.mjs)`,
    note: '테라 결정 (탐사 중 테라 레이드) 보스 표. regions = 지방 (paldea 팔데아 · kitakami 북신의 고장 · blueberry 블루베리 아카데미) → 별 (1~6) → '
      + '[Showdown 종 id, 잡는 레벨, 31 보장 수, 특성 (0 1·2 · 1 1·2·숨 · 2 1 · 3 2 · 4 숨), 성별 (M/F/null), 판 (sv 둘 다 · s 스칼렛 · v 바이올렛), [기술 id]]. '
      + '가중치는 모두 같음. places = 지방 → data/zone.json 장소 id (새 규칙의 6★ 검은 결정은 glow > 0인 곳만). '
      + 'glow = 지방 → 장소별 하루 결정이 하나 이상일 확률 % (data/sources/tera-crystal-odds). 배포·7★ 레이드는 없음. tools/build-tera-crystals.mjs 로 만든다 (손으로 고치지 않는다)',
    places,
    glow,
    regions: out,
  };
}

/** One line per region and stars */
export const serialize = table => `{"source":${JSON.stringify(table.source)},"note":${JSON.stringify(table.note)},\n"places":${JSON.stringify(table.places)},\n"glow":${JSON.stringify(table.glow)},\n"regions":{\n`
  + Object.entries(table.regions).map(([region, stars]) => `${JSON.stringify(region)}:{\n`
    + Object.entries(stars).map(([s, list]) => `${JSON.stringify(s)}:${JSON.stringify(list)}`).join(',\n') + '\n}').join(',\n') + '\n}}\n';

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const at = process.argv.indexOf('--from');
  if (process.argv.includes('--fetch') || at > 0) await keepSources(at > 0 ? process.argv[at + 1] : null);
  if (process.argv.some(arg => arg === '--fetch' || arg === '--fetch-odds')) await keepCrystalOddsSources();
  const { Dex } = require(resolve(root, 'vendor/pokemon-showdown/dist/sim/index.js'));
  const table = buildTeraCrystals(readSources(), Dex);
  const text = serialize(table);
  writeFileSync(resolve(root, OUT), text);
  const counts = Object.entries(table.regions).map(([region, stars]) => `${region} ${Object.values(stars).reduce((n, list) => n + list.length, 0)}`).join(', ');
  console.log(`${OUT}: ${(text.length / 1024).toFixed(1)}KB — ${counts}`);
}
