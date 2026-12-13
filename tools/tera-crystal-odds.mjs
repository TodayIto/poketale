import { fileURLToPath } from 'node:url';
import { chanceOfRaid, fetchRaidSource, readRaidSource, sha256, writeRaidSource } from './raid-odds.mjs';
import { englishID } from './sources.mjs';

const SRC = fileURLToPath(new URL('../data/sources/tera-crystal-odds/', import.meta.url));
const FILE = 'groups.json';
const FINDER = { repository: 'Manu098vm/Tera-Finder', commit: 'f9544dd860aff6a5d7d20fd03f68db8ac371ad11', license: 'GPL-3.0' };
const CRAWLER = { repository: 'LegoFigure11/RaidCrawler', commit: '6beb6601e95fcd220807eb2bb9b0698dc20d2226', license: 'GPL-3.0' };
const LOCATIONS = Object.fromEntries(['paldea', 'kitakami', 'blueberry'].map(region => [region, `TeraFinder.Core/Resources/raid_default/${region}_locations.json`]));

const SUBAREAS = [
  { region: 'paldea', place: 'socarrat-trail', area: 18, lottery: 1, ids: [6, 7, 8],
    map: 'https://archives.bulbagarden.net/media/upload/3/36/Paldea_Socarrat_Trail_Map.png',
    sha256: '484671ddcc84a68dcc527ff0a9ebe4eccb11fc2a0e14be71c7d75e10f550cdf5' },
  { region: 'kitakami', place: 'timeless-woods', area: 11, lottery: 2, ids: Array.from({ length: 25 }, (_, i) => i + 1),
    map: 'https://archives.bulbagarden.net/media/upload/8/8b/Kitakami_Timeless_Woods_Map.png',
    sha256: '44178933fe1bb46694b50971c504343129bfa26e1361d31b0c81efc2b5be92f2' },
];
const MAP_INPUTS = ['TeraFinder.Plugins/Utils/ImagesUtil.cs', ...SUBAREAS.map(s => `TeraFinder.Plugins/Resources/${s.region}.jpg`)];
const NAMES = 'TeraFinder.Core/Misc/AreaNames.cs';
const EDITOR = 'TeraFinder.Plugins/Forms/EditorForm.cs';
const SAMPLES = ['newt_56_761_Calm_4_7_4_3_31_25_VL', 'lisa_30_449_Gentle_21_31_25_21_8_31_SL'].map(name => `RaidCrawler.Tests/Blocks/${name}/base`);
const rawUrl = ({ repository, commit }, path) => `https://raw.githubusercontent.com/${repository}/${commit}/${path}`;

function areaNames(source, region) {
  const name = region[0].toUpperCase() + region.slice(1);
  const body = new RegExp(`\\bArea${name}\\s*=\\s*\\[([^\\]]+)\\]`).exec(source)?.[1];
  if (!body) throw new Error(`${region}: 장소 이름 배열이 없습니다`);
  return [...body.matchAll(/"([^"]*)"/g)].map(([, area]) => area);
}

function spawnGroups(locations, names) {
  const groups = new Map();
  for (const key of Object.keys(locations)) {
    const match = /^(\d+)-(\d+)-\d+$/.exec(key);
    const [, area, lottery] = match ?? [];
    if (!names[Number(area)] || !lottery) throw new Error(`테라 결정 출현 지점: ${key}`);
    const id = `${area}-${lottery}`;
    if (!groups.has(id)) groups.set(id, { area: Number(area), lottery: Number(lottery), name: names[Number(area)], points: 0 });
    groups.get(id).points++;
  }
  return [...groups.values()];
}

function activeGroups(data, groups, daily) {
  if (data.length % 0x20 !== 0) throw new Error('팔데아 레이드 저장 자료의 슬롯 길이가 맞지 않습니다');
  const counts = new Map(), seen = new Set();
  for (let i = 0; i < data.length; i += 0x20) {
    if (!data.readUInt32LE(i)) continue;
    const key = `${data.readUInt32LE(i + 4)}-${data.readUInt32LE(i + 8)}`, point = `${key}-${data.readUInt32LE(i + 12)}`;
    if (!Object.hasOwn(groups, point) || seen.has(point)) throw new Error(`팔데아 저장 자료에 모르는 지점 또는 중복 지점: ${point}`);
    seen.add(point);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (seen.size !== daily) throw new Error(`팔데아 저장 자료: 활성 ${seen.size}개, 예상 일일 ${daily}개`);
  return counts;
}

export async function keepCrystalOddsSources() {
  const inputs = [...Object.values(LOCATIONS).concat(NAMES, EDITOR, MAP_INPUTS).map(path => [FINDER, path]), ...SAMPLES.map(path => [CRAWLER, path])];
  const downloaded = await Promise.all(inputs.map(async ([origin, path]) => [path, await fetchRaidSource(rawUrl(origin, path))]));
  const files = Object.fromEntries(downloaded);
  const counts = /var names = new string\[CurrMap switch \{ TeraRaidMapParent\.Paldea => (\d+), TeraRaidMapParent\.Kitakami => (\d+), _ => (\d+) \}\]/.exec(files[EDITOR].toString('utf8'));
  if (!counts) throw new Error('Tera-Finder의 지방별 일일 결정 수를 읽을 수 없습니다');
  const table = {};
  for (const [region, daily] of Object.keys(LOCATIONS).map((region, i) => [region, Number(counts[i + 1])])) {
    const path = LOCATIONS[region];
    const names = areaNames(files[NAMES].toString('utf8'), region), points = JSON.parse(files[path]);
    const groups = spawnGroups(points, names);
    for (const sub of SUBAREAS.filter(s => s.region === region)) {
      const group = groups.find(g => g.area === sub.area && g.lottery === sub.lottery);
      if (!group || new Set(sub.ids).size !== sub.ids.length || sub.ids.some(id => !Object.hasOwn(points, `${sub.area}-${sub.lottery}-${id}`))) {
        throw new Error(`${sub.place}: 출현 지점 ID 불일치`);
      }
      (group.subareas ??= {})[sub.place] = sub.ids;
    }
    if (region === 'paldea') {
      const samples = SAMPLES.map(path => activeGroups(files[path], points, daily));
      for (const group of groups) {
        const key = `${group.area}-${group.lottery}`;
        group.draws = samples[0].get(key) ?? 0;
        if (!samples.every(sample => sample.get(key) === group.draws)) throw new Error(`팔데아 그룹별 일일 추첨 수가 서로 다릅니다: ${key}`);
      }
    }
    table[region] = { daily, groups };
  }
  const text = JSON.stringify(table, null, 2) + '\n';
  writeRaidSource(SRC, FILE, text, {
    teraFinder: { ...FINDER, repository: `https://github.com/${FINDER.repository}` },
    raidCrawler: { ...CRAWLER, repository: `https://github.com/${CRAWLER.repository}` },
    subareas: { boundaries: SUBAREAS.map(({ place, map, sha256 }) => ({ place, map, sha256 })),
      projection: rawUrl(FINDER, MAP_INPUTS[0]),
      rule: '지도 경계 안쪽으로 확인한 SpawnPointID만 하위 장소에 연결. 상위 AreaID와 지방 전체의 지점 수는 그대로 유지한다.' },
    derived: { [FILE]: { from: inputs.map(([origin, path]) => rawUrl(origin, path)),
      sha256_of_source: Object.fromEntries(downloaded.map(([path, bytes]) => [path, sha256(bytes)])),
      rule: '지점 JSON의 AreaID-LotteryGroup-SpawnPointID를 AreaNames로 읽고 그룹마다 지점을 센다. 일일 수는 Tera-Finder의 지방별 레이드 목록 크기. 팔데아 그룹별 추첨 수는 RaidCrawler의 두 판 저장 데이터에서 활성 슬롯을 센 값.' } },
    normalization: 'JSON UTF-8, LF. SHA-256 of upstream uses raw bytes.',
  });
}

export const readCrystalOddsSources = () => JSON.parse(readRaidSource(SRC, FILE));

const nameKey = name => englishID(name.replace(/\bArea (One|Two|Three|Four|Five|Six)\b/i,
  (_, word) => `Area ${['one', 'two', 'three', 'four', 'five', 'six'].indexOf(word.toLowerCase()) + 1}`).replace('Savannna', 'Savanna'));

export function crystalOddsByPlace(maps, places) {
  const out = {};
  for (const [region, { daily, groups }] of Object.entries(maps)) {
    const byName = new Map();
    for (const place of places[region]) for (const en of place.en) {
      const key = nameKey(en);
      if (byName.has(key) && byName.get(key) !== place.id) throw new Error(`${region}: 중복 장소 이름 ${en}`);
      byName.set(key, place.id);
    }
    const matched = new Set(), unmatchedSource = [];
    const local = new Map(places[region].map(p => [p.id, []]));
    for (const group of groups) {
      const id = byName.get(nameKey(group.name));
      if (id) {
        matched.add(id);
        local.get(id).push({ group, count: group.points });
      } else unmatchedSource.push(group.name);
      for (const [sub, ids] of Object.entries(group.subareas ?? {})) {
        if (!local.has(sub)) throw new Error(`${region}: 알 수 없는 하위 장소 ${sub}`);
        local.get(sub).push({ group, count: ids.length });
      }
    }
    const total = groups.reduce((sum, g) => sum + g.points, 0);
    const grouped = groups.every(g => Number.isInteger(g.draws));
    const found = Object.fromEntries([...local].map(([id, own]) => {
      const points = own.reduce((sum, g) => sum + g.count, 0);
      const chance = grouped
        ? 1 - own.reduce((miss, { group, count }) => miss * (1 - chanceOfRaid(group.points, count, group.draws)), 1)
        : chanceOfRaid(total, points, daily);
      return [id, { points, percent: 100 * chance }];
    }).sort(([a], [b]) => a.localeCompare(b)));
    out[region] = { total, daily, grouped, found, unmatchedSource: [...new Set(unmatchedSource)],
      unmatchedPlaces: places[region].filter(p => !matched.has(p.id)).map(p => p.id).sort() };
  }
  return out;
}
