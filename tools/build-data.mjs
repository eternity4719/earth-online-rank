// 把 data/raw 下整理好的 JSON 压成网页用的一份 site/data.json。
// 只读 data/raw 里入库的派生文件，不联网。跑法：node tools/build-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = (p) => JSON.parse(readFileSync(join(root, 'data/raw', p), 'utf8'));

const wid = raw('income-wealth/wid-thresholds.json');
const nbs = raw('income-wealth/nbs-income-2025.json');
const cohort = raw('life-population/un_wpp_cohort_survival_to_2026.json');
const period = raw('life-population/un_wpp_period_life_tables_single_age.json');
const wpp = raw('life-population/un_wpp_population_world_china.json');
const provPop = raw('life-population/china_province_population.json');
const provLife = raw('life-population/china_province_life_expectancy.json');
const rich = raw('map-richlist/hurun-2026.json').lists;
const wbGni = raw('worldbank/NY.GNP.PCAP.PP.CD.json');
const wbPop = raw('worldbank/SP.POP.TOTL.json');
const wbCountries = raw('worldbank/countries.json');

// ---------- 收入、财富分位门槛 ----------
const thresholds = (region, variable, year) => {
  const s = wid.series[region][variable][year];
  if (!s) throw new Error(`WID 缺 ${region} ${variable} ${year}`);
  return s.thresholds.map(([p, v]) => [p, Math.round(v * 100) / 100]);
};
const dist = {
  income: {
    variable: 'tdiinc992j', year: 2024,
    CN: thresholds('CN', 'tdiinc992j', '2024'),
    'WO-PPP': thresholds('WO-PPP', 'tdiinc992j', '2024'),
    'WO-MER': thresholds('WO-MER', 'tdiinc992j', '2024'),
  },
  wealth: {
    variable: 'thweal992j', year: 2024,
    CN: thresholds('CN', 'thweal992j', '2024'),
    'WO-PPP': thresholds('WO-PPP', 'thweal992j', '2024'),
    'WO-MER': thresholds('WO-MER', 'thweal992j', '2024'),
  },
  priceYear: 2025,
  // 1 美元折多少元，2025 年
  cnyPerUsd: { PPP: wid.conversion.xlcusp999i['2025'], MER: wid.conversion.xlcusx999i['2025'] },
  // WID 的 20 岁以上成年人数，2025 年
  adults: { CN: wid.aggregates.CN.npopul992i['2025'], WO: wid.aggregates['WO-PPP'].npopul992i['2025'] },
};

// ---------- 省份 ----------
// 方块图坐标 [列, 行]，按大致地理位置排；台港澳没有统计局分省数据，只放方块和首富
const PROV = {
  '110000': ['北京', 6, 2], '120000': ['天津', 6, 3], '130000': ['河北', 5, 3], '140000': ['山西', 5, 2],
  '150000': ['内蒙古', 5, 1], '210000': ['辽宁', 7, 2], '220000': ['吉林', 7, 1], '230000': ['黑龙江', 8, 0],
  '310000': ['上海', 8, 6], '320000': ['江苏', 7, 5], '330000': ['浙江', 7, 6], '340000': ['安徽', 6, 5],
  '350000': ['福建', 6, 7], '360000': ['江西', 6, 6], '370000': ['山东', 6, 4], '410000': ['河南', 5, 4],
  '420000': ['湖北', 5, 5], '430000': ['湖南', 5, 6], '440000': ['广东', 5, 7], '450000': ['广西', 4, 6],
  '460000': ['海南', 4, 8], '500000': ['重庆', 4, 4], '510000': ['四川', 3, 4], '520000': ['贵州', 4, 5],
  '530000': ['云南', 3, 5], '540000': ['西藏', 1, 3], '610000': ['陕西', 4, 3], '620000': ['甘肃', 3, 2],
  '630000': ['青海', 2, 3], '640000': ['宁夏', 4, 2], '650000': ['新疆', 2, 2],
  '710000': ['台湾', 7, 7], '810000': ['香港', 6, 8], '820000': ['澳门', 5, 8],
};

// 省会（首府）的大致经纬度 [纬度, 经度]，只用来让地球转过去、打锁定标记
const CAPITAL = {
  '110000': [39.9, 116.4], '120000': [39.1, 117.2], '130000': [38.0, 114.5], '140000': [37.9, 112.5],
  '150000': [40.8, 111.7], '210000': [41.8, 123.4], '220000': [43.9, 125.3], '230000': [45.8, 126.6],
  '310000': [31.2, 121.5], '320000': [32.1, 118.8], '330000': [30.3, 120.2], '340000': [31.8, 117.3],
  '350000': [26.1, 119.3], '360000': [28.7, 115.9], '370000': [36.7, 117.0], '410000': [34.8, 113.7],
  '420000': [30.6, 114.3], '430000': [28.2, 112.9], '440000': [23.1, 113.3], '450000': [22.8, 108.4],
  '460000': [20.0, 110.3], '500000': [29.6, 106.5], '510000': [30.7, 104.1], '520000': [26.6, 106.7],
  '530000': [25.0, 102.7], '540000': [29.7, 91.1], '610000': [34.3, 108.9], '620000': [36.1, 103.8],
  '630000': [36.6, 101.8], '640000': [38.5, 106.3], '650000': [43.8, 87.6],
  '710000': [25.0, 121.5], '810000': [22.3, 114.2], '820000': [22.2, 113.5],
};

const natMean = nbs.national_2025.mean.all;
const popByCode = Object.fromEntries(provPop.provinces.map((p) => [p.region_code.slice(0, 6), p]));
const lifeByCode = Object.fromEntries(provLife.provinces.map((p) => [p.region_code.slice(0, 6), p]));

const richProv = {};
for (const e of rich.hurun_china_2026_province_top.entries) {
  (richProv[e.province] ??= []).push(e);
}
const richEntry = (e) => ({
  name: e.name_zh, wealth: e.wealth_cny_100m * 1e8, rank: e.rank,
  company: e.company_zh, residence: (e.residence_zh_raw ?? [e.residence_zh]).filter(Boolean)[0] ?? '',
});

const provinces = Object.entries(PROV).map(([code, [short, col, row]]) => {
  const inc = nbs.provinces.find((p) => p.code === code);
  const pop = popByCode[code];
  const life = lifeByCode[code];
  return {
    code, short, col, row, lat: CAPITAL[code][0], lon: CAPITAL[code][1],
    name: inc?.name ?? pop?.region ?? short,
    incomeMean: inc ? inc['2025'].all : null,
    incomeRatio: inc ? Math.round((inc['2025'].all / natMean) * 10000) / 10000 : null,
    pop: pop ? pop.year_end_resident_population_10k['2025'] * 1e4 : null,
    adults: pop ? Math.round(pop.adult18plus_2025_est_10k * 1e4) : null,
    lifeExp2020: life?.['2020']?.both ?? null,
    richest: (richProv[short] ?? []).map(richEntry),
  };
});
const missingRich = provinces.filter((p) => !p.richest.length).map((p) => p.short);

// ---------- 存活与预期寿命 ----------
const surv = {};
const ex = {};
for (const reg of ['WORLD', 'CHN']) {
  for (const sex of ['male', 'female', 'both']) {
    surv[`${reg}.${sex}`] = Object.fromEntries(
      Object.entries(cohort.data[reg][sex]).map(([y, v]) => [y, v.survival]));
    ex[`${reg}.${sex}`] = period.data[reg][sex]['2026'].ex.map((x) => Math.round(x * 10) / 10);
  }
}

// ---------- 世界各国 ----------
const latest = (j) => {
  const by = {};
  for (const r of j[1]) {
    if (r.value == null) continue;
    const y = +r.date;
    if (!by[r.countryiso3code] || by[r.countryiso3code].year < y) by[r.countryiso3code] = { year: y, value: r.value };
  }
  return by;
};
const gni = latest(wbGni);
const popW = latest(wbPop);
const countries = wbCountries[1]
  .filter((c) => c.region.id && c.region.id !== 'NA' && c.latitude && c.longitude)
  .map((c) => ({
    iso3: c.id, name: c.name, region: c.region.id,
    lat: +c.latitude, lon: +c.longitude,
    gni: gni[c.id]?.value ?? null, gniYear: gni[c.id]?.year ?? null,
    pop: popW[c.id]?.value ?? null,
  }));
// 世界方块图：按首都经纬度落到 5°×5° 的格子上，撞格的往最近的空格挪。
// 人口多的先占位，所以大国基本在原位，欧洲、加勒比这些密的地方会向外摊开。
const CELL = 5;
const taken = new Set();
const ring = (c0, r0, d) => {
  const out = [];
  for (let dc = -d; dc <= d; dc++) for (let dr = -d; dr <= d; dr++) {
    if (Math.max(Math.abs(dc), Math.abs(dr)) === d) out.push([c0 + dc, r0 + dr]);
  }
  // 同一圈里先放离原点直线距离近的，再优先左右挪（东西向比南北向更不容易让人认错位置）
  return out.sort((a, b) => (Math.hypot(a[0] - c0, (a[1] - r0) * 1.4) - Math.hypot(b[0] - c0, (b[1] - r0) * 1.4)));
};
for (const c of [...countries].sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0))) {
  const c0 = Math.round((c.lon + 180) / CELL);
  const r0 = Math.round((75 - c.lat) / CELL);
  for (let d = 0; ; d++) {
    const hit = ring(c0, r0, d).find(([cc, rr]) => !taken.has(`${cc},${rr}`));
    if (hit) { taken.add(`${hit[0]},${hit[1]}`); [c.col, c.row] = hit; break; }
  }
}
const minCol = Math.min(...countries.map((c) => c.col));
const minRow = Math.min(...countries.map((c) => c.row));
for (const c of countries) { c.col -= minCol; c.row -= minRow; }

const regionNames =Object.fromEntries(wbCountries[1].filter((c) => c.region.id && c.region.id !== 'NA').map((c) => [c.region.id, c.region.value]));

// ---------- 首富 ----------
const richOut = {
  world: rich.hurun_global_2026.entries.slice(0, 10).map(richEntry),
  china: rich.hurun_china_2026_mainland_residence_top10.entries.map(richEntry),
  source: {
    world: { title: rich.hurun_global_2026.title, url: 'https://www.hurun.net/zh-CN/Rank/HsRankDetails?pagetype=global' },
    china: { title: rich.hurun_china_2026_mainland_residence_top10.title, url: 'https://www.hurun.net/zh-CN/Rank/HsRankDetails?pagetype=rich' },
    province: { title: rich.hurun_china_2026_province_top.title, url: 'https://www.hurun.net/zh-CN/Rank/HsRankDetails?pagetype=rich' },
  },
};

const out = {
  built: new Date().toISOString().slice(0, 10),
  dist,
  nbs: { natMean, natMedian: nbs.national_2025.median.all, year: 2025 },
  provinces,
  life: { surv, ex, year: 2026 },
  population: {
    // 页头在线人数按这两个年中值匀速推算
    worldMid2026: wpp.total_population_july1.WORLD['2026'].total,
    worldMid2027: wpp.total_population_july1.WORLD['2027'].total,
    chinaTotal: provPop.national.year_end_total_population_10k['2025']['年末总人口 (万人)'] * 1e4,
  },
  countries, regionNames,
  rich: richOut,
};

writeFileSync(join(root, 'site/data.json'), JSON.stringify(out));

// ---------- 点阵地球 ----------
// 在球面上按斐波那契螺旋均匀撒点，落在陆地上的留下。只用陆地轮廓（Natural Earth 1:50m land），
// 不含任何国界，所以画出来是一团光点，不是政区图。
const land = JSON.parse(readFileSync(join(root, 'data/raw/globe/ne_50m_land.geojson'), 'utf8'));
const rings = [];
for (const f of land.features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) {
    const outer = poly[0];
    let [x0, y0, x1, y1] = [180, 90, -180, -90];
    for (const [x, y] of outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    rings.push({ box: [x0, y0, x1, y1], poly });
  }
}
const inRing = (ring, x, y) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const onLand = (lon, lat) => rings.some(({ box, poly }) =>
  lon >= box[0] && lon <= box[2] && lat >= box[1] && lat <= box[3]
  && inRing(poly[0], lon, lat) && !poly.slice(1).some((hole) => inRing(hole, lon, lat)));
const N = 30000;
const pts = [];
const golden = Math.PI * (3 - Math.sqrt(5));
for (let i = 0; i < N; i++) {
  const y = 1 - (2 * (i + 0.5)) / N;
  const lat = (Math.asin(y) * 180) / Math.PI;
  const lon = ((((i * golden * 180) / Math.PI) % 360) + 540) % 360 - 180;
  if (lat < -60) continue; // 南极洲不画，省点数
  if (onLand(lon, lat)) pts.push(Math.round(lat * 10), Math.round(lon * 10));
}
writeFileSync(join(root, 'site/globe.json'), JSON.stringify(pts));
console.log(`site/globe.json ${(readFileSync(join(root, 'site/globe.json')).length / 1024).toFixed(0)} KB：${pts.length / 2} 个陆地光点`);
const kb = (readFileSync(join(root, 'site/data.json')).length / 1024).toFixed(0);
console.log(`site/data.json ${kb} KB：${provinces.length} 个省级方块，${countries.length} 个国家和地区`);
console.log(`有 GNI 的国家 ${countries.filter((c) => c.gni).length} 个；没有首富的省份：${missingRich.join('、') || '无'}`);
const noLife = provinces.filter((p) => p.incomeMean && p.lifeExp2020 == null).map((p) => p.short);
if (noLife.length) console.log(`没取到 2020 年预期寿命：${noLife.join('、')}`);
