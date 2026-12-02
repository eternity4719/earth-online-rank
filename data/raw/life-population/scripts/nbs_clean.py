import json, sys
out = sys.argv[1]
pop = json.load(open(f'{out}/nbs/nbs_fsnd_year_end_population_2016-2025.json', encoding='utf-8'))['rows']
le = json.load(open(f'{out}/nbs/nbs_fsnd_life_expectancy_1990-2020.json', encoding='utf-8'))['rows']
nat = json.load(open(f'{out}/nbs/nbs_national_year_end_population_2020-2025.json', encoding='utf-8'))['data']
cen = {d['region_code']: d for d in json.load(open(f'{out}/china_census2020_province_adult_share.json', encoding='utf-8'))['data']}
regions = {}
for r in pop:
    if not r['value']: continue
    g = regions.setdefault(r['region_code'], {"region": r['region'].strip(), "region_code": r['region_code'], "year_end_resident_population_10k": {}})
    g["year_end_resident_population_10k"][r['year'][:4]] = float(r['value'])
for code, g in regions.items():
    c = cen[code]
    g["census2020_adult18plus_share_est"] = c['total']['adult18plus_share_est']
    g["adult18plus_2025_est_10k"] = round(g["year_end_resident_population_10k"]["2025"] * c['total']['adult18plus_share_est'], 1)
natv = {b['code'][:4]: {v['i_showname'].strip(): float(v['value']) for v in b['values']} for b in nat}
prov = list(regions.values())
doc = {
  "_说明": "国家统计局分省年度数据：各省区市年末常住人口（万人），2016–2025 年；附全国年末总人口。2025 年为最新年份。adult18plus_2025_est_10k 是用 2020 年七普的 18 岁以上占比乘 2025 年末常住人口得到的粗估，五年间老龄化会让真实成人比例更高。",
  "source": "国家统计局 国家数据 分省年度数据 > 人口 > 总人口 > 年末常住人口(万人)，https://data.stats.gov.cn/dg/website/page.html#/pc/national/fsYearData ；接口 POST https://data.stats.gov.cn/dg/website/publicrelease/web/external/stream/esData（逐省查询，原始返回整理在 nbs/nbs_fsnd_year_end_population_2016-2025.json）",
  "retrieved": "2026-12-02",
  "fields": {
    "year_end_resident_population_10k": "年末常住人口，单位万人，键为年份",
    "census2020_adult18plus_share_est": "七普 2020 年 18 岁及以上占比估算，见 china_census2020_province_adult_share.json",
    "adult18plus_2025_est_10k": "2025 年末 18 岁及以上人口粗估（万人）= 2025 年末常住人口 × 2020 年成人占比，保留 1 位小数"
  },
  "sum_31_provinces_2025_10k": sum(g["year_end_resident_population_10k"]["2025"] for g in prov),
  "national": {"source": "国家数据 年度数据 > 人口 > 总人口（含现役军人，口径与 31 省合计不同）", "year_end_total_population_10k": natv},
  "provinces": prov
}
json.dump(doc, open(f'{out}/china_province_population.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
# life expectancy
L = {}
key = {'平均预期寿命 (岁)': 'both', '男性平均预期寿命 (岁)': 'male', '女性平均预期寿命 (岁)': 'female'}
for r in le:
    if not r['value']: continue
    g = L.setdefault(r['region_code'], {"region": r['region'].strip(), "region_code": r['region_code']})
    g.setdefault(r['year'][:4], {})[key[r['indicator']]] = float(r['value'])
doc2 = {
  "_说明": "国家统计局分省人口平均预期寿命（岁），普查年份 1990、2000、2010、2020。2020 年数据来自第七次全国人口普查，是省级对照用的时期指标，不是队列指标。1990 年没有重庆（1997 年设直辖市）。",
  "source": "国家统计局 国家数据 分省年度数据 > 人口 > 人口平均预期寿命（平均预期寿命/男性/女性），https://data.stats.gov.cn/dg/website/page.html#/pc/national/fsYearData ；原始返回在 nbs/nbs_fsnd_life_expectancy_1990-2020.json",
  "retrieved": "2026-12-02",
  "fields": {"<年份>": "{both: 合计, male: 男, female: 女}，单位岁"},
  "provinces": list(L.values())
}
json.dump(doc2, open(f'{out}/china_province_life_expectancy.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(doc['sum_31_provinces_2025_10k'], natv.get('2025'))
print([(g['region'], g['year_end_resident_population_10k']['2025'], g['adult18plus_2025_est_10k']) for g in prov if g['region'] in ('广东省', '北京市', '西藏自治区')])
print([(g['region'], g.get('2020')) for g in L.values() if g['region'] in ('广东省', '上海市')])
