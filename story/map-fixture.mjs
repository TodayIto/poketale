export const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWO48PoqAAUfApErTgB0AAAAAElFTkSuQmCC';
export const status = (region, location) => ({ role: 'char', data: `[Status Window | Region: ${region} | Location: ${location}]` });
export function fakeMaps() {
  const index = { maps: {}, worlds: {}, regions: {} }, worlds = {};
  const add = (region, ko, variants, select, towns) => {
    const id = region === 'kanto' ? 'kanto-johto' : region;
    index.regions[region] = { en: region[0].toUpperCase() + region.slice(1), ko };
    index.worlds[id] = { maps: [region], variants, default: variants[0], select };
    index.maps[region] = { w: 640, h: 510, edge: 0, off: [0, 0], world: id, region,
      variants: Object.fromEntries(variants.map(v => [v, { picture: 'pixel' }])) };
    const places = Object.fromEntries(towns.map(([key, en, ko, x, y]) => [key, {
      kind: 'town', src: 'town', names: { ko, en }, home: region, at: { [region]: [x, y] }, labels: { [region]: { ko: { side: 'S' } } },
    }]));
    const graph = v => ({ on: { [region]: Object.keys(places) }, centers: Object.keys(places), entrances: {}, edges: [], services: [], overlays: [] });
    worlds[id] = { places, variants: Object.fromEntries(variants.map(v => [v, graph(v)])) };
    return worlds[id].variants;
  };
  const k = add('kanto', '관동', ['original', 'johto'], 'start-region', [
    ['oak', 'Oak Town', '나무마을', 320, 250], ['sea', 'Sea Town', '바다마을', 495, 230],
    ['hill', 'Hill Town', '언덕마을', 140, 250], ['star', 'Star Town', '별마을', 310, 80], ['lake', 'Lake Town', '호수마을', 360, 415],
  ]);
  const edge = (to, ...req) => ['oak', to, 'road', req, { kanto: [] }];
  k.original.edges = [edge('sea'), edge('hill', 'kanto-route16'), edge('star', 'surf'), edge('lake', 'surf', 'kanto-route12')];
  k.johto.edges = [edge('sea'), edge('hill')];
  const h = add('hoenn', '호연', ['common'], null, [['low', 'Low', '아래', 100, 150], ['high', 'High', '위', 140, 250]]);
  h.common.services.push({ id: 'mt_chimney_cable_car', mode: 'cable_car', from: ['hoenn', 'low'], to: ['hoenn', 'high'], requires: ['hoenn_route112_magma_gone'] });
  const s = add('sinnoh', '신오', ['dp', 'pt'], 'sinnoh-edition', [['red', 'Red Town', '빨강마을', 100, 150], ['blue', 'Blue Town', '파랑마을', 140, 250]]);
  for (const [v, graph] of Object.entries(s)) graph.edges.push(['red', 'blue', 'road',
    ['sinnoh_national_dex', 'sinnoh_psyduck_cleared', ...(v === 'pt' ? ['sinnoh_verity_mars_defeated', 'sinnoh_distortion_world_exited'] : [])], { sinnoh: [] }]);
  const i = add('sevii', '일곱섬', ['frlg'], null, [['sand', 'Sand', '모래', 100, 100]]);
  index.worlds.sevii.needs = { 'kanto-johto': 'original' };
  index.worlds.sevii.show = 'sevii-first-trip';
  i.frlg.services.push({ id: 'bill_first_visit', from: ['kanto', 'oak'], to: ['sevii', 'sand'], mode: 'boat',
    requires: ['cinnabar_gym_cleared', 'bill_invitation_accepted'], requires_none: ['sevii_first_trip_started'] });
  return { format: 1, index, worlds, art: { surf: {}, roadblocks: {} } };
}
