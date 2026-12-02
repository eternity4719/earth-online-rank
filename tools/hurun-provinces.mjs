// 从胡润百富榜 2026 取各省（按居住地）前 5 名，写回 data/raw/map-richlist/hurun-2026.json 的
// hurun_china_2026_province_top 一项。原始全名单不入库（胡润没有给数据使用许可），只留网页要显示的这些。
// 用法：node tools/hurun-provinces.mjs            直接请求胡润官网接口
//      node tools/hurun-provinces.mjs <文件>     用已经下载好的接口返回 JSON
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const TOP_N = 5;
const PAGE = 'https://www.hurun.net/zh-CN/Rank/HsRankDetails?pagetype=rich&num=ODQWWABC';
const API = 'https://www.hurun.net/zh-CN/Rank/HsRankDetailsList?num=ODQWWABC&search=&offset=0&limit=2000';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(root, 'data/raw/map-richlist/hurun-2026.json');

const raw = process.argv[2]
  ? JSON.parse(readFileSync(process.argv[2], 'utf8'))
  : await (await fetch(API, { headers: { Referer: PAGE, 'User-Agent': 'Mozilla/5.0' } })).json();
if (!raw.rows?.length) throw new Error('胡润接口没有返回名单');

const PROVINCES = ['北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江', '安徽', '福建',
  '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆', '四川', '贵州', '云南', '西藏', '陕西', '甘肃',
  '青海', '宁夏', '新疆', '台湾', '香港', '澳门'];
// 居住地只写了城市、或者省名被「-」断开的，按城市归省（行政区划常识，不是榜单数据）
const CITY = {
  宁波: '浙江', 杭州: '浙江', 深圳: '广东', 东莞: '广东', 中山: '广东', 广州: '广东', 佛山: '广东',
  苏州: '江苏', 常州: '江苏', 南通: '江苏', 成都: '四川', 西安: '陕西', 石家庄: '河北', 厦门: '福建',
  长沙: '湖南', 黄石: '湖北', 海口: '海南', 焦作: '河南', 合肥: '安徽', 鸡西: '黑龙江', 通化: '吉林',
  乌海: '内蒙古', 鄂尔多斯: '内蒙古', 南宁: '广西',
  台北: '台湾', 高雄: '台湾', 台中: '台湾', 台南: '台湾', 桃园: '台湾', 新竹: '台湾', 基隆: '台湾',
};
function provinceOf(place) {
  const s = (place ?? '').replace(/^中国-?/, '').replace(/-/g, '');
  if (!s) return null;
  const p = PROVINCES.find((n) => s.startsWith(n)) ?? (s.startsWith('内蒙') ? '内蒙古' : s.startsWith('黑龙') ? '黑龙江' : null);
  if (p) return p;
  const city = Object.keys(CITY).find((c) => s.includes(c));
  return city ? CITY[city] : null;
}

const byProv = {};
for (const r of raw.rows) {
  const places = r.hs_Character.map((c) => c.hs_Character_Permanent_Cn);
  // 家族上榜的，任何一位成员住在哪个省就算哪个省
  const provs = [...new Set(places.map(provinceOf).filter(Boolean))];
  for (const p of provs) {
    (byProv[p] ??= []).push({
      rank: r.hs_Rank_Rich_Ranking,
      name_zh: r.hs_Rank_Rich_ChaName_Cn,
      name_en: r.hs_Rank_Rich_ChaName_En,
      wealth_cny_100m: r.hs_Rank_Rich_Wealth,
      wealth_usd_million: r.hs_Rank_Rich_Wealth_USD,
      company_zh: r.hs_Rank_Rich_ComName_Cn,
      company_en: r.hs_Rank_Rich_ComName_En,
      residence_zh_raw: places,
      province: p,
    });
  }
}
const entries = [];
for (const p of PROVINCES) {
  const list = (byProv[p] ?? []).sort((a, b) => a.rank - b.rank);
  if (!list.length) continue;
  // 第 5 名有并列的一起收
  const cut = list[Math.min(TOP_N, list.length) - 1].rank;
  entries.push(...list.filter((e) => e.rank <= cut).map((e) => ({ ...e, source_url: PAGE, retrieved: new Date().toISOString().slice(0, 10) })));
}

const out = JSON.parse(readFileSync(outPath, 'utf8'));
out.lists.hurun_china_2026_province_top = {
  title: `胡润百富榜 2026：按居住地归省的各省前 ${TOP_N} 名`,
  note: '居住地取胡润人物资料（是人物当前资料，不一定是发榜时的居住地），按「中国-省-市」归省；只写了城市的按城市归省。家族上榜的，任何一位成员住在哪个省就算哪个省。第 5 名有并列的一起收。',
  entries,
};
// 国服前 10：住在大陆 31 个省区市的人（港澳台在全球榜里单列）
const MAINLAND = new Set(PROVINCES.slice(0, 31));
const seen = new Set();
const mainland = [];
for (const e of Object.values(byProv).flat().filter((x) => MAINLAND.has(x.province)).sort((a, b) => a.rank - b.rank)) {
  if (seen.has(e.rank + e.name_zh)) continue;
  seen.add(e.rank + e.name_zh);
  const { province, ...rest } = e;
  mainland.push({ ...rest, source_url: PAGE, retrieved: new Date().toISOString().slice(0, 10) });
}
out.lists.hurun_china_2026_mainland_residence_top10 = {
  title: '胡润百富榜 2026（官网「中国百富榜」，记录时间 2026-10-13）中居住在大陆的前 10 名',
  note: '去掉居住地在港澳台和境外的人，比如原榜第一张一鸣住在新加坡。',
  entries: mainland.slice(0, 10),
};
writeFileSync(outPath, JSON.stringify(out, null, 2));
const count = Object.fromEntries(PROVINCES.map((p) => [p, entries.filter((e) => e.province === p).length]));
console.log(`写入 ${entries.length} 条；各省人数：${Object.entries(count).map(([k, v]) => `${k}${v}`).join(' ')}`);
const unknownRows = raw.rows.filter((r) => !r.hs_Character.some((c) => provinceOf(c.hs_Character_Permanent_Cn)));
const unknown = unknownRows.length;
const unknownText = [...new Set(unknownRows.flatMap((r) => r.hs_Character.map((c) => c.hs_Character_Permanent_Cn)).filter(Boolean))];
if (unknownText.length) console.log(`归不了省的居住地写法（多半在境外）：${unknownText.join('，')}`);
console.log(`居住地不在中国（含港澳台）或没写的：${unknown} 人，不归任何省`);
