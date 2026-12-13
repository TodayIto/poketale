import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { rows, pokeapiSpecies } from './build-fishing.mjs';
import { chanceOfRaid, fetchRaidSource, readRaidSource, sha256, writeRaidSource } from './raid-odds.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
export const OUT = 'data/dens.json';
const SRC = 'data/sources/dens';
const ODDS_SRC = resolve(root, 'data/sources/den-odds');
const DEN_ARTICLE = 'https://bulbapedia.bulbagarden.net/w/index.php?title=Pok%C3%A9mon_Den&oldid=4676568';
const PKHEX = 'a95509648a4e74fc6bb1cc906e7c89f45a491d64';
const SAVES = `https://raw.githubusercontent.com/kwsch/PKHeX/${PKHEX}/PKHeX.Core/Saves`;
const RAID_LIST = `${SAVES}/Substructures/Gen8/SWSH/RaidSpawnList8.cs`;
const RAID_BLOCKS = `${SAVES}/Access/SaveBlockAccessor8SWSH.cs`;
const FISHING = 'data/sources/fishing';
const COMMIT = '2bf639e5572812a67d2b94903fdcb9d095f5aeb2';
const POKEAPI = `https://raw.githubusercontent.com/PokeAPI/pokeapi/${COMMIT}/data/v2/csv`;
const MAX_RAID = '61';

const VERSIONS = Object.freeze({ 33: null, 34: null, 35: 'armor', 50: 'armor', 36: 'crown', 51: 'crown' });
const RARITY = Object.freeze({ 'max-den-rarity-common': 'common', 'max-den-rarity-rare': 'rare' });
const STAR = /^max-den-rating-([1-5])-star$/;
/** the zone sources' record of the whole files' sha256 (the same commit) */
const zoneSource = () => JSON.parse(readFileSync(resolve(root, 'data/sources/zone/source.json'), 'utf8'));

const sha = text => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
const unrows = list => (list.length ? `${Object.keys(list[0]).join(',')}\n${list.map(r => Object.values(r).join(',')).join('\n')}\n` : '');
const read = (dir, file) => readFileSync(resolve(root, dir, file), 'utf8').replace(/\r\n/g, '\n');

async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.text()).replace(/\r\n/g, '\n');
}

async function keepSources(from) {
  const whole = file => (from ? Promise.resolve(readFileSync(resolve(from, file), 'utf8').replace(/\r\n/g, '\n')) : get(`${POKEAPI}/${file}`));
  const known = zoneSource().derived;
  const encounters = await whole('encounters.csv'), conditions = await whole('encounter_condition_value_map.csv');
  if (sha(encounters) !== known['encounters.zone.csv'].sha256_of_source) throw new Error('encounters.csv: 고정 커밋의 체크섬이 아님');
  if (sha(conditions) !== known['encounter_condition_value_map.zone.csv'].sha256_of_source) throw new Error('encounter_condition_value_map.csv: 고정 커밋의 체크섬이 아님');
  const methodOf = new Map(rows(read(FISHING, 'encounter_slots.csv')).map(r => [r.id, r.encounter_method_id]));
  const dens = rows(encounters).filter(r => methodOf.get(r.encounter_slot_id) === MAX_RAID);
  const ids = new Set(dens.map(r => r.id));
  const files = { 'encounters.dens.csv': unrows(dens), 'encounter_condition_value_map.dens.csv': unrows(rows(conditions).filter(r => ids.has(r.encounter_id))) };
  mkdirSync(resolve(root, SRC), { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(resolve(root, SRC, file), text);
  const source = {
    pokeapi: { repository: 'https://github.com/PokeAPI/pokeapi', commit: COMMIT, path: 'data/v2/csv', license: 'BSD-3-Clause - data/sources/pokeapi/LICENSE.md' },
    shared: 'encounter_slots·location_areas·locations·encounter_condition_values 는 낚시 원본(data/sources/fishing, 같은 커밋)을, pokemon 표는 data/sources/pokeapi 를 같이 씀',
    files: Object.keys(files),
    sha256: Object.fromEntries(Object.entries(files).map(([file, text]) => [file, sha(text)])),
    derived: {
      'encounters.dens.csv': { from: 'encounters.csv', sha256_of_source: sha(encounters), rule: `encounter_slot 의 방법이 max-raid(${MAX_RAID})인 줄만. 줄 내용은 그대로` },
      'encounter_condition_value_map.dens.csv': { from: 'encounter_condition_value_map.csv', sha256_of_source: sha(conditions),
        rule: 'encounters.dens.csv 에 있는 encounter_id 의 줄만. 줄 내용은 그대로' },
    },
  };
  writeFileSync(resolve(root, SRC, 'source.json'), `${JSON.stringify(source, null, 2)}\n`);
}

export function readSources() {
  const source = JSON.parse(read(SRC, 'source.json'));
  return Object.fromEntries(source.files.map(file => {
    const text = read(SRC, file);
    if (sha(text) !== source.sha256[file]) throw new Error(`굴 원본 체크섬 불일치: ${file}`);
    return [file, text];
  }));
}

async function keepDailySource() {
  const url = `${DEN_ARTICLE}&action=raw`;
  const [bytes, list, blocks] = await Promise.all([url, RAID_LIST, RAID_BLOCKS].map(fetchRaidSource));
  const article = bytes.toString('utf8');
  const total = /^There are (\d+) standard Pokémon Dens throughout the \[\[Wild Area\]\]/m.exec(article)?.[1];
  if (!total || !article.includes('a full eight random dens are activated in the Wild Area')) throw new Error('와일드에리어 굴 자료가 달라졌습니다');
  const limits = Object.fromEntries([...list.toString().matchAll(/RaidCountLegal_(O0|R1|R2) = (\d+);/g)].map(([, key, n]) => [key, Number(n)]));
  if (limits.O0 !== Number(total) + 1 || !limits.R1 || !limits.R2 ||
    !['RaidGalar', 'RaidArmor', 'RaidCrown'].every(name => blocks.toString().includes(`RaidSpawnList8 ${name}`))) {
    throw new Error('PKHeX의 본편·갑옷섬·왕관설원 굴 블록이 달라졌습니다');
  }

  writeRaidSource(ODDS_SRC, 'daily.csv', `region,total,daily\ngalar,${total},8\narmor,${limits.R1},8\ncrown,${limits.R2},8\n`, {
    bulbapedia: { title: 'Pokémon Den', url: DEN_ARTICLE, revision: 4676568, section: 'Mechanics / Active and inactive dens, 굴 목록' },
    pkhex: { repository: 'https://github.com/kwsch/PKHeX', commit: PKHEX, license: 'GPL-3.0' },
    research: '사용자 조사 — Bulbapedia Pokémon Den 굴 목록과 PKHeX RaidSpawnList8의 본편·Armor·Crown 세 블록에 같은 규칙 적용. 갑옷섬 90곳과 왕관설원 86곳에서도 각각 하루 8곳을 독립 추첨한다. PKHeX에서는 블록 구분과 크기를 확인했다.',
    exclusions: '감시탑 유적지의 Watchtower Lair(특수 굴)와 거인의 침소 레지기가스 굴 제외. PokeAPI 일반·레어 별 등급 표에 남는 일반 굴은 각각 2곳과 21곳.',
    derived: { 'daily.csv': { from: [url, RAID_LIST, RAID_BLOCKS],
      sha256_of_source: { 'Pokémon Den': sha256(bytes), 'RaidSpawnList8.cs': sha256(list), 'SaveBlockAccessor8SWSH.cs': sha256(blocks) },
      rule: '와일드에리어 일반 굴 99곳과 가득 찬 자연 활성 굴 8곳. DLC는 R1·R2별 일반 굴 수와 사용자 조사 일일 수를 사용하고 각 합계를 PokeAPI와 대조한다.' } },
    normalization: 'CSV UTF-8, LF. SHA-256 of upstream uses raw bytes.',
  });
}

/** Full random batches with documented daily counts. */
export function denDailyCounts() {
  return Object.fromEntries(rows(readRaidSource(ODDS_SRC, 'daily.csv')).map(({ region, total, daily }) => [region, { total: Number(total), daily: Number(daily) }]));
}

/** The dens table from the kept rows */
export function buildDens(files, Dex, counts = denDailyCounts()) {
  const areas = new Map(rows(read(FISHING, 'location_areas.csv')).map(r => [r.id, r]));
  const locations = new Map(rows(read(FISHING, 'locations.csv')).map(r => [r.id, r.identifier]));
  const values = new Map(rows(read(FISHING, 'encounter_condition_values.csv')).map(r => [r.id, r.identifier]));
  const conditions = new Map();
  for (const r of rows(files['encounter_condition_value_map.dens.csv'])) {
    if (!conditions.has(r.encounter_id)) conditions.set(r.encounter_id, []);
    conditions.get(r.encounter_id).push(values.get(r.encounter_condition_value_id));
  }
  const speciesOf = pokeapiSpecies(Dex);
  const zones = new Map();
  for (const r of rows(files['encounters.dens.csv'])) {
    const cond = conditions.get(r.id) ?? [];
    const rarity = cond.map(c => RARITY[c]).find(Boolean), star = cond.map(c => STAR.exec(c)?.[1]).find(Boolean);
    if (!rarity || !star || !Object.hasOwn(VERSIONS, r.version_id)) continue; // special dens, the Regigigas den
    const area = areas.get(r.location_area_id), place = locations.get(area.location_id);
    let zone = zones.get(place);
    if (!zone) zones.set(place, zone = { dens: new Set(), versions: new Set(), dlc: new Set(), common: {}, rare: {} });
    zone.dens.add(area.id);
    zone.versions.add(r.version_id);
    zone.dlc.add(VERSIONS[r.version_id]);
    const table = (zone[rarity][star] ??= new Map());
    const id = speciesOf(r.pokemon_id);
    table.set(id, (table.get(id) ?? 0) + Number(slotRarity(files, r)));
  }
  const totals = {};
  for (const zone of zones.values()) {
    const region = [...zone.dlc][0] ?? 'galar';
    totals[region] = (totals[region] ?? 0) + zone.dens.size;
  }
  for (const [region, { total }] of Object.entries(counts)) {
    if (totals[region] !== total) throw new Error(`${region}: 굴 자료 ${totals[region]}곳, 일일 자료 ${total}곳`);
  }
  const out = {};
  for (const [place, zone] of [...zones].sort(([a], [b]) => a.localeCompare(b))) {

    const whole = zone.dens.size * zone.versions.size;
    const pack = tables => Object.fromEntries(Object.entries(tables).sort(([a], [b]) => a - b).map(([star, table]) => [star,
      [...table].map(([id, sum]) => [id, Math.round((sum / whole) * 10) / 10]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))]));
    const dlc = [...zone.dlc].filter(Boolean);
    const batch = counts[dlc[0] ?? 'galar'];
    const glow = batch ? { glow: 100 * chanceOfRaid(batch.total, zone.dens.size, batch.daily) } : {};
    out[place] = { dens: zone.dens.size, ...(dlc.length ? { dlc: dlc[0] } : {}), ...glow, common: pack(zone.common), rare: pack(zone.rare) };
  }
  return {
    source: `PokeAPI ${COMMIT.slice(0, 12)} data/v2/csv encounters (max-raid 줄, tools/build-dens.mjs)`,
    note: '레이드 굴 표. zones = 구역(PokeAPI location, data/zone.json 장소 id) → dens (굴 수), dlc (armor·crown: 갑옷섬·왕관설원), glow (일일 활성 굴이 하나 이상일 확률 %, 출처 data/sources/den-odds), common·rare = 별(1~5) → [[Showdown 종 id, 그 별 표에서 차지한 몫 %]] (굴·판 평균). 거다이맥스는 종 id 의 gmax 꼴',
    zones: out,
  };
}

let slotTable = null;
function slotRarity(files, r) {
  slotTable ??= new Map(rows(read(FISHING, 'encounter_slots.csv')).map(s => [s.id, s.rarity]));
  return slotTable.get(r.encounter_slot_id) ?? 0;
}

/** One line per zone */
export const serialize = table => `{"source":${JSON.stringify(table.source)},"note":${JSON.stringify(table.note)},\n"zones":{\n`
  + Object.entries(table.zones).map(([place, zone]) => `${JSON.stringify(place)}:${JSON.stringify(zone)}`).join(',\n') + '\n}}\n';

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const at = process.argv.indexOf('--from');
  if (process.argv.includes('--fetch') || at > 0) await keepSources(at > 0 ? process.argv[at + 1] : null);
  if (process.argv.some(arg => arg === '--fetch' || arg === '--fetch-odds')) await keepDailySource();
  const { Dex } = require(resolve(root, 'vendor/pokemon-showdown/dist/sim/index.js'));
  const table = buildDens(readSources(), Dex);
  const text = serialize(table);
  writeFileSync(resolve(root, OUT), text);
  const zones = Object.values(table.zones);
  console.log(`${OUT}: ${(text.length / 1024).toFixed(1)}KB, 구역 ${zones.length}곳, 굴 ${zones.reduce((n, z) => n + z.dens, 0)}개`);
}
