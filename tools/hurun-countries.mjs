// 从胡润全球富豪榜 2026 取全世界前 10 和各国（按居住地）前 5，写回 data/raw/map-richlist/hurun-2026.json。
// 中国大陆不在这里取，用百富榜（tools/hurun-provinces.mjs），那张榜收的中国人多得多。
// 原始全名单不入库。用法：node tools/hurun-countries.mjs [已下载的接口 JSON]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const TOP_N = 5;
const PAGE = 'https://www.hurun.net/zh-CN/Rank/HsRankDetails?pagetype=global&num=ND88BFWM';
const API = 'https://www.hurun.net/zh-CN/Rank/HsRankDetailsList?num=ND88BFWM&search=&offset=0&limit=5000';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(root, 'data/raw/map-richlist/hurun-2026.json');

const raw = process.argv[2]
  ? JSON.parse(readFileSync(process.argv[2], 'utf8'))
  : await (await fetch(API, { headers: { Referer: PAGE, 'User-Agent': 'Mozilla/5.0' } })).json();
if (!raw.rows?.length) throw new Error('胡润接口没有返回名单');

// 居住地（中文）开头 → ISO3。先认港澳台，再认中国大陆，最后认外国。
const SPECIAL = [[/^(中国-?)?(台湾|中国台湾)/, 'TWN'], [/^(中国-?)?香港/, 'HKG'], [/^(中国-?)?澳门/, 'MAC']];
const CN_PROV = /^(中国|北京|天津|河北|山西|内蒙|辽宁|吉林|黑龙|上海|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|广西|海南|重庆|四川|贵州|云南|西藏|陕西|甘肃|青海|宁夏|新疆)/;
const ALIAS = {
  美国: 'USA', 加州: 'USA', 印度: 'IND', 德国: 'DEU', 英国: 'GBR', 联合王国: 'GBR', 俄罗斯: 'RUS', 瑞士: 'CHE',
  巴西: 'BRA', 意大利: 'ITA', 法国: 'FRA', 加拿大: 'CAN', 澳大利亚: 'AUS', 新加坡: 'SGP', 印度尼西亚: 'IDN', 泰国: 'THA',
  日本: 'JPN', 瑞典: 'SWE', 土耳其: 'TUR', 西班牙: 'ESP', 韩国: 'KOR', 南韩: 'KOR', 以色列: 'ISR', 墨西哥: 'MEX',
  摩纳哥: 'MCO', 沙特阿拉伯: 'SAU', 阿拉伯联合酋长国: 'ARE', 阿联酋: 'ARE', 迪拜: 'ARE', 马来西亚: 'MYS', 智利: 'CHL',
  菲律宾: 'PHL', 丹麦: 'DNK', 挪威: 'NOR', 捷克: 'CZE', 奥地利: 'AUT', 波兰: 'POL', 荷兰: 'NLD', 尼德兰: 'NLD',
  阿根廷: 'ARG', 南非: 'ZAF', 哈萨克斯坦: 'KAZ', 芬兰: 'FIN', 乌克兰: 'UKR', 尼日利亚: 'NGA', 埃及: 'EGY', 比利时: 'BEL',
  秘鲁: 'PER', 爱尔兰: 'IRL', 越南: 'VNM', 新西兰: 'NZL', 希腊: 'GRC', 罗马尼亚: 'ROU', 斯洛伐克: 'SVK', 匈牙利: 'HUN',
  哥伦比亚: 'COL', 巴哈马: 'BHS', 卡塔尔: 'QAT', 黎巴嫩: 'LBN', 塞浦路斯: 'CYP', 摩洛哥: 'MAR', 开曼群岛: 'CYM',
  委内瑞拉: 'VEN', 格鲁吉亚: 'GEO', 葡萄牙: 'PRT', 阿尔及利亚: 'DZA', 保加利亚: 'BGR', 坦桑尼亚: 'TZA', 尼泊尔: 'NPL',
  亚美尼亚: 'ARM', 巴拿马: 'PAN', 阿尔巴尼亚: 'ALB', 列支敦士登: 'LIE', 科威特: 'KWT',
};
// 少数只写了英文城市的
const EN_CITY = { Bengaluru: 'IND', 'New Delhi': 'IND', Hyderabad: 'IND', Kolkata: 'IND', Bikaner: 'IND', Kozhikode: 'IND',
  Chandigarh: 'IND', Indore: 'IND', USA: 'USA', Redmond: 'USA', 'Santa Clara': 'USA' };
// 国名和城市明显属于两个国家的写法（胡润原文如此）。不猜这些人实际住哪，直接不归入任何国家。
// 有可能成立的不放进来：美国确有叫巴黎、维也纳的城市，英国王室属地（根西、泽西、马恩岛）按英国算。
const CONFLICT = new Set([
  '挪威-纽约', '尼德兰-加德满都', '瑞士-莫斯科', '瑞士-圣保罗', '比利时-伦敦', '英国-莫斯科', '英国-巴黎', '意大利-巴黎',
  '俄罗斯-Grimisuat', '英国-斯卡尼亚-隆德', '英国-拿骚', '英国-大开曼岛', '英国-内卡群岛', '美国-威尼托-威尼斯',
  '阿拉伯联合酋长国-曼谷', '印度尼西亚-西班牙', '澳大利亚-斯科内', '德国-伯克郡-斯劳',
]);
function countryOf(place) {
  const s = (place ?? '').trim();
  if (!s || CONFLICT.has(s)) return null;
  for (const [re, iso] of SPECIAL) if (re.test(s)) return iso;
  if (CN_PROV.test(s)) return 'CHN';
  // 长名字先试，免得「印度尼西亚」被「印度」截走
  const zh = Object.keys(ALIAS).sort((a, b) => b.length - a.length).find((k) => s.startsWith(k));
  if (zh) return ALIAS[zh];
  const en = Object.keys(EN_CITY).find((k) => s.startsWith(k));
  return en ? EN_CITY[en] : null;
}

const entry = (r) => ({
  rank: r.hs_Rank_Global_Ranking,
  name_zh: r.hs_Rank_Global_ChaName_Cn, name_en: r.hs_Rank_Global_ChaName_En,
  wealth_cny_100m: r.hs_Rank_Global_Wealth, wealth_usd_billion: r.hs_Rank_Global_Wealth_USD,
  company_zh: r.hs_Rank_Global_ComName_Cn, company_en: r.hs_Rank_Global_ComName_En,
  residence_zh_raw: r.hs_Character.map((c) => c.hs_Character_Permanent_Cn),
});
const rows = [...raw.rows].sort((a, b) => a.hs_Rank_Global_Ranking - b.hs_Rank_Global_Ranking);
const byCountry = {};
const unknown = [];
for (const r of rows) {
  const isos = [...new Set(r.hs_Character.map((c) => countryOf(c.hs_Character_Permanent_Cn)).filter(Boolean))];
  if (!isos.length) unknown.push(r.hs_Character.map((c) => c.hs_Character_Permanent_Cn || '（空）').join('/'));
  for (const iso of isos) (byCountry[iso] ??= []).push({ ...entry(r), iso3: iso });
}
const entries = [];
for (const [iso, list] of Object.entries(byCountry)) {
  if (iso === 'CHN') continue;
  const cut = list[Math.min(TOP_N, list.length) - 1].rank; // 第 5 名有并列的一起收
  entries.push(...list.filter((e) => e.rank <= cut));
}

const today = new Date().toISOString().slice(0, 10);
const out = JSON.parse(readFileSync(outPath, 'utf8'));
out.lists.hurun_global_2026 = {
  title: '胡润全球富豪榜 2026（官网「全球榜」，记录时间 2026-03-05）前 10 名',
  note: '财富字段：wealth_cny_100m 是人民币亿元，wealth_usd_billion 是十亿美元。',
  source_url: PAGE, retrieved: today,
  entries: rows.slice(0, 10).map(entry),
};
out.lists.hurun_global_2026_by_country = {
  title: `胡润全球富豪榜 2026：按居住地归国的各国前 ${TOP_N} 名（中国大陆除外）`,
  note: '居住地取胡润人物资料的中文字段，按开头的国名或地区名归国；港澳台单列；家族上榜的，任何一位成员住在哪国就算哪国；第 5 名有并列的一起收。',
  source_url: PAGE, retrieved: today,
  entries,
};
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(`全球榜 ${rows.length} 人，归不了国的 ${unknown.length} 人；写入 ${Object.keys(byCountry).length - 1} 个国家和地区共 ${entries.length} 条`);
// 归不了国的居住地原文列出来，别名表漏了什么一眼能看到（空的不列）
const unknownText = [...new Set(unknown.filter((u) => !/^（空）(\/（空）)*$/.test(u)))];
if (unknownText.length) console.log(`归不了国的居住地写法：${unknownText.join('，')}`);
