// 把 data/raw 下整理好的 JSON 压成网页用的文件：
//   site/data.json     全世界、中国各省、国家列表、全球富豪榜
//   site/c/<ISO3>.json 每个可选国家一份：收入和财富分布、生命表、本国富豪榜，网页选到哪国才加载
//   site/globe.json    首屏点阵地球的陆地光点
// 只读 data/raw 里入库的派生文件，不联网。跑法：node tools/build-data.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = (p) => JSON.parse(readFileSync(join(root, 'data/raw', p), 'utf8'));

const wid = raw('income-wealth/wid-thresholds.json');
const widC = raw('countries/wid-countries.json').countries;
const wppC = raw('countries/wpp-countries.json').countries;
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

const BIRTH0 = 1926; // 存活率数组从这一年出生算起，到 2008 年
const AGE0 = 18;     // 剩余寿命数组从 18 岁算起，到 100 岁

// ---------- 全世界的分布 ----------
const th = (region, variable, year) => {
  const s = wid.series[region][variable][year];
  if (!s) throw new Error(`WID 缺 ${region} ${variable} ${year}`);
  return s.thresholds.map(([p, v]) => [p, Number(v.toPrecision(5))]);
};
const cohortArr = (reg, sex) => Array.from({ length: 2008 - BIRTH0 + 1 }, (_, i) => cohort.data[reg][sex][BIRTH0 + i].survival);
const exArr = (reg, sex) => period.data[reg][sex]['2026'].ex.slice(AGE0).map((x) => Math.round(x * 10) / 10);
const SEXES = ['male', 'female', 'both'];
const world = {
  pretax: { PPP: th('WO-PPP', 'tptinc992j', '2025'), MER: th('WO-MER', 'tptinc992j', '2025') },
  wealth: { PPP: th('WO-PPP', 'thweal992j', '2024'), MER: th('WO-MER', 'thweal992j', '2024') },
  adults: wid.aggregates['WO-PPP'].npopul992i['2025'],
  surv: Object.fromEntries(SEXES.map((s) => [s, cohortArr('WORLD', s)])),
  ex: Object.fromEntries(SEXES.map((s) => [s, exArr('WORLD', s)])),
};

// ---------- 富豪条目 ----------
// 全球榜的美元身家取整到十亿，小国首富最多差三成；改用人民币字段除以榜单自己的隐含汇率（按前 10 名算）
const g10 = rich.hurun_global_2026.entries.slice(0, 10);
const GLOBAL_CNY_PER_USD = g10.reduce((s, e) => s + e.wealth_cny_100m * 1e8, 0) / g10.reduce((s, e) => s + e.wealth_usd_billion * 1e9, 0);
const hasHan = (s) => /[一-鿿]/.test(s ?? '');
const richOf = (e) => {
  const cny = e.wealth_cny_100m * 1e8;
  // 胡润中文字段里的外国公司名常是去掉空格的英文（MetaPlatforms），这种用英文原名
  const coEn = e.company_en ?? e.company_zh ?? '';
  return {
    zh: e.name_zh, en: e.name_en ?? e.name_zh, cny,
    usd: e.wealth_usd_billion != null ? cny / GLOBAL_CNY_PER_USD : e.wealth_usd_million * 1e6,
    coZh: hasHan(e.company_zh) ? e.company_zh : coEn, coEn,
  };
};

// ---------- 中国各省 ----------
// [简称, 英文名, 方块列, 方块行]；台港澳没有统计局分省数据，只放方块和首富
const PROV = {
  '110000': ['北京', 'Beijing', 6, 2], '120000': ['天津', 'Tianjin', 6, 3], '130000': ['河北', 'Hebei', 5, 3],
  '140000': ['山西', 'Shanxi', 5, 2], '150000': ['内蒙古', 'Inner Mongolia', 5, 1], '210000': ['辽宁', 'Liaoning', 7, 2],
  '220000': ['吉林', 'Jilin', 7, 1], '230000': ['黑龙江', 'Heilongjiang', 8, 0], '310000': ['上海', 'Shanghai', 8, 6],
  '320000': ['江苏', 'Jiangsu', 7, 5], '330000': ['浙江', 'Zhejiang', 7, 6], '340000': ['安徽', 'Anhui', 6, 5],
  '350000': ['福建', 'Fujian', 6, 7], '360000': ['江西', 'Jiangxi', 6, 6], '370000': ['山东', 'Shandong', 6, 4],
  '410000': ['河南', 'Henan', 5, 4], '420000': ['湖北', 'Hubei', 5, 5], '430000': ['湖南', 'Hunan', 5, 6],
  '440000': ['广东', 'Guangdong', 5, 7], '450000': ['广西', 'Guangxi', 4, 6], '460000': ['海南', 'Hainan', 4, 8],
  '500000': ['重庆', 'Chongqing', 4, 4], '510000': ['四川', 'Sichuan', 3, 4], '520000': ['贵州', 'Guizhou', 4, 5],
  '530000': ['云南', 'Yunnan', 3, 5], '540000': ['西藏', 'Xizang', 1, 3], '610000': ['陕西', 'Shaanxi', 4, 3],
  '620000': ['甘肃', 'Gansu', 3, 2], '630000': ['青海', 'Qinghai', 2, 3], '640000': ['宁夏', 'Ningxia', 4, 2],
  '650000': ['新疆', 'Xinjiang', 2, 2], '710000': ['台湾', 'Taiwan', 7, 7], '810000': ['香港', 'Hong Kong', 6, 8],
  '820000': ['澳门', 'Macao', 5, 8],
};
// 省会（首府）的大致经纬度，只用来让地球转过去、打锁定标记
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
for (const e of rich.hurun_china_2026_province_top.entries) (richProv[e.province] ??= []).push(richOf(e));

const provinces = Object.entries(PROV).map(([code, [zh, en, col, row]]) => {
  const inc = nbs.provinces.find((p) => p.code === code);
  const pop = popByCode[code];
  return {
    code, zh, en, col, row, lat: CAPITAL[code][0], lon: CAPITAL[code][1],
    incomeMean: inc ? inc['2025'].all : null,
    incomeRatio: inc ? Math.round((inc['2025'].all / natMean) * 10000) / 10000 : null,
    pop: pop ? pop.year_end_resident_population_10k['2025'] * 1e4 : null,
    adults: pop ? Math.round(pop.adult18plus_2025_est_10k * 1e4) : null,
    lifeExp2020: lifeByCode[code]?.['2020']?.both ?? null,
    richest: richProv[zh] ?? [],
  };
});

// ---------- 国家列表 ----------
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
const wb = Object.fromEntries(wbCountries[1].filter((c) => c.region.id && c.region.id !== 'NA').map((c) => [c.id, c]));
// 世界银行国家表里没有的几处，补中文名、首府坐标（只用于地球定位）
const EXTRA = {
  TWN: { zh: '中国台湾', lat: 25.03, lon: 121.56, region: 'EAS' },
  AIA: { zh: '安圭拉', lat: 18.22, lon: -63.05, region: 'LCN' },
  BES: { zh: '荷兰加勒比区', lat: 12.15, lon: -68.27, region: 'LCN' },
  GGY: { zh: '根西', lat: 49.45, lon: -2.54, region: 'ECS' },
  JEY: { zh: '泽西', lat: 49.19, lon: -2.11, region: 'ECS' },
  MSR: { zh: '蒙特塞拉特', lat: 16.74, lon: -62.19, region: 'LCN' },
  // 下面这几个世界银行表里有名字、但经纬度是空的
  CUW: { lat: 12.11, lon: -68.93 }, GIB: { lat: 36.14, lon: -5.35 }, PSE: { lat: 31.9, lon: 35.2 },
  SXM: { lat: 18.03, lon: -63.05 }, CHI: { lat: 49.45, lon: -2.54 }, MAF: { lat: 18.07, lon: -63.08 },
};
// 世界银行的中文国名有繁体、多余空格和正式全称，换成常用叫法
const ZH_FIX = {
  AND: '安道尔', CZE: '捷克', DOM: '多米尼加', EGY: '埃及', FSM: '密克罗尼西亚', GNB: '几内亚比绍', IRN: '伊朗',
  NRU: '瑙鲁', PRK: '朝鲜', KOR: '韩国', RUS: '俄罗斯', SOM: '索马里', SVK: '斯洛伐克', SYR: '叙利亚', VEN: '委内瑞拉',
  VGB: '英属维尔京群岛', YEM: '也门', BRN: '文莱', PSE: '巴勒斯坦',
};
const REGION_EN = {
  EAS: 'East Asia & Pacific', ECS: 'Europe & Central Asia', LCN: 'Latin America & Caribbean',
  MEA: 'Middle East, North Africa, Afghanistan & Pakistan', NAC: 'North America', SAS: 'South Asia', SSF: 'Sub-Saharan Africa',
};
const regions = Object.fromEntries(Object.entries(REGION_EN).map(([id, en]) => [id, { en, zh: Object.values(wb).find((c) => c.region.id === id)?.region.value ?? en }]));

// WID 的英文国名有些是统计口径的写法，换成常用叫法
const EN_FIX = {
  USA: 'United States', SWZ: 'Eswatini', KOR: 'South Korea', PRK: 'North Korea', LAO: 'Laos', VNM: 'Vietnam',
  RUS: 'Russia', SYR: 'Syria', BRN: 'Brunei', CIV: "Côte d'Ivoire", COG: 'Congo (Brazzaville)', COD: 'DR Congo',
  // 港澳台的英文名照数据来源世界银行的写法
  IRN: 'Iran', TUR: 'Türkiye', CZE: 'Czechia', MAC: 'Macao SAR, China', HKG: 'Hong Kong SAR, China', TWN: 'Taiwan, China',
  VGB: 'British Virgin Islands', CHI: 'Channel Islands', MAF: 'Saint Martin (French part)', SXM: 'Sint Maarten', PSE: 'Palestine',
};
const isos = new Set([...Object.keys(wb), ...Object.keys(widC)]);
const countries = [...isos].map((iso) => {
  const w = wb[iso];
  const x = EXTRA[iso] ?? {};
  return {
    iso3: iso, iso2: w?.iso2Code ?? widC[iso]?.iso2 ?? null,
    zh: ZH_FIX[iso] ?? (w?.name ?? x.zh ?? widC[iso]?.name_en ?? iso).trim(),
    en: EN_FIX[iso] ?? widC[iso]?.name_en ?? wppC[iso]?.name_en ?? w?.name ?? iso,
    region: w?.region.id ?? x.region ?? null,
    lat: w?.latitude ? +w.latitude : x.lat ?? null,
    lon: w?.longitude ? +w.longitude : x.lon ?? null,
    gni: gni[iso]?.value ?? null, gniYear: gni[iso]?.year ?? null,
    pop: popW[iso]?.value ?? null,
    // 可选作「国服」：WID 有收入财富分布、WPP 有生命表
    sel: Boolean(widC[iso] && wppC[iso]),
  };
}).filter((c) => c.lat != null);
const noZh = countries.filter((c) => c.sel && c.zh === c.en).map((c) => c.iso3);

// ---------- 每个国家一份 ----------
const byCountryRich = {};
for (const e of rich.hurun_global_2026_by_country.entries) (byCountryRich[e.iso3] ??= []).push(richOf(e));
byCountryRich.CHN = rich.hurun_china_2026_mainland_residence_top10.entries.map(richOf);
// 港澳台的国服榜和区服方块用同一张百富榜（2026-10），免得同一个人在两处身家、排名不一样
byCountryRich.HKG = richProv['香港'] ?? [];
byCountryRich.TWN = richProv['台湾'] ?? [];
byCountryRich.MAC = richProv['澳门'] ?? [];

// 写之前先自检，数据有坑就别生成
const problems = [];
const checkTh = (name, t) => {
  if (!t) return;
  if (t.length !== 127) problems.push(`${name} 门槛不是 127 项`);
  for (let i = 0; i < t.length; i++) {
    if (!Number.isFinite(t[i][1])) problems.push(`${name} 第 ${i} 项不是数`);
    if (i && t[i][1] < t[i - 1][1]) problems.push(`${name} 第 ${i} 项比上一项小`);
  }
};
checkTh('world.pretax.PPP', world.pretax.PPP); checkTh('world.pretax.MER', world.pretax.MER);
checkTh('world.wealth.PPP', world.wealth.PPP); checkTh('world.wealth.MER', world.wealth.MER);

rmSync(join(root, 'site/c'), { recursive: true, force: true });
mkdirSync(join(root, 'site/c'));
let written = 0;
let bytes = 0;
for (const c of countries.filter((x) => x.sel)) {
  const w = widC[c.iso3];
  const p = wppC[c.iso3];
  const file = {
    iso3: c.iso3, cur: w.currency, ppp: w.ppp, mer: w.mer, adults: w.adults,
    pretax: w.pretax.th, wealth: w.wealth?.th ?? null,
    surv: p.surv, ex: p.ex2026,
    rich: byCountryRich[c.iso3] ?? [],
  };
  checkTh(`${c.iso3}.pretax`, file.pretax);
  checkTh(`${c.iso3}.wealth`, file.wealth);
  for (const s of SEXES) {
    if (file.surv[s]?.length !== 2008 - BIRTH0 + 1) problems.push(`${c.iso3} surv.${s} 长度不对`);
    if (file.ex[s]?.length !== 100 - AGE0 + 1) problems.push(`${c.iso3} ex.${s} 长度不对`);
  }
  if (!(file.ppp > 0 && file.mer > 0 && file.adults > 0)) problems.push(`${c.iso3} 换算系数或人口缺失`);
  if (file.rich.some((r) => !(r.cny > 0 && r.usd > 0))) problems.push(`${c.iso3} 富豪身家缺失`);
  const s = JSON.stringify(file);
  writeFileSync(join(root, `site/c/${c.iso3}.json`), s);
  written++;
  bytes += s.length;
}

if (problems.length) {
  console.error(`数据自检没通过（${problems.length} 处）：\n${problems.slice(0, 30).join('\n')}`);
  process.exit(1);
}

// 不写构建日期：产物要能逐字节复现，CI 才能比对仓库里的文件是不是最新的
const out = {
  birth0: BIRTH0, age0: AGE0, lifeYear: 2026,
  world,
  provinces, countries, regions,
  rich: { world: rich.hurun_global_2026.entries.map(richOf) },
  population: {
    // 页头在线人数按这两个年中值匀速推算
    worldMid2026: wpp.total_population_july1.WORLD['2026'].total,
    worldMid2027: wpp.total_population_july1.WORLD['2027'].total,
  },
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

const kb = (f) => (readFileSync(join(root, f)).length / 1024).toFixed(0);
console.log(`site/data.json ${kb('site/data.json')} KB：${provinces.length} 个省级方块，${countries.length} 个国家和地区（${countries.filter((c) => c.gni).length} 个有 GNI）`);
console.log(`site/c/ ${written} 个国家文件，平均 ${(bytes / written / 1024).toFixed(1)} KB；有本国富豪榜的 ${Object.keys(byCountryRich).length} 个`);
console.log(`site/globe.json ${kb('site/globe.json')} KB：${pts.length / 2} 个陆地光点`);
if (noZh.length) console.log(`没有中文名、显示成英文的国家：${noZh.join(' ')}`);
const noRichProv = provinces.filter((p) => !p.richest.length).map((p) => p.zh);
console.log(`没有人上榜的省份：${noRichProv.join('、') || '无'}`);
