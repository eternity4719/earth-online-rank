import xlrd, json, sys
cdir, out = sys.argv[1], sys.argv[2]
das = json.load(open('nbs/das.json', encoding='utf-8'))['data']
full = {d['name_text'].strip(): d['name_value'] for d in das}
def norm(s): return s.replace(' ', '').replace('\u3000', '')
def match(short):
    short = norm(short)
    for k, v in full.items():
        if k.startswith(short): return k, v
    raise KeyError(short)
# national single-year ages 15-19 (table 3-1)
s = xlrd.open_workbook(f'{cdir}/A0301.xls').sheet_by_index(0)
nat = {}
for r in range(s.nrows):
    a = s.cell_value(r, 0)
    if isinstance(a, float) and 15 <= a <= 19: nat[int(a)] = [s.cell_value(r, c) for c in (1, 2, 3)]  # total, male, female
share = [sum(nat[a][i] for a in (15, 16, 17)) / sum(nat[a][i] for a in range(15, 20)) for i in range(3)]
# provincial 5-year groups (table 1-5)
s = xlrd.open_workbook(f'{cdir}/A0105.xls').sheet_by_index(0)
hdr = [s.cell_value(3, c) for c in range(s.ncols)]
def col(label): return hdr.index(label)
groups = ['0岁', '1-4岁', '5-9岁', '10-14岁']
s303 = xlrd.open_workbook(f'{cdir}/A0303.xls').sheet_by_index(0)
u16 = {norm(s303.cell_value(r, 0)): s303.cell_value(r, 2) for r in range(6, s303.nrows) if s303.cell_value(r, 0)}
res = []
for r in range(6, s.nrows):
    name = s.cell_value(r, 0)
    if not name: continue
    n = norm(name)
    rec = {}
    for i, sx in enumerate(['total', 'male', 'female']):
        tot = s.cell_value(r, 1 + i)
        u15 = sum(s.cell_value(r, col(g) + i) for g in groups)
        g1519 = s.cell_value(r, col('15-19岁') + i)
        under18 = u15 + g1519 * share[i]
        rec[sx] = {"population": int(tot), "age0_14": int(u15), "age15_19": int(g1519),
                   "under18_est": round(under18), "adult18plus_est": round(tot - under18),
                   "adult18plus_share_est": round((tot - under18) / tot, 5)}
    if n == '全国':
        region, code = '全国（31 个省区市合计）', '000000000000'
    else:
        region, code = match(n)
    res.append({"region": region, "region_code": code, "census_label": n, **rec,
                "check_age0_15_from_table3_3": int(u16[n])})
doc = {
  "_说明": "第七次全国人口普查（2020-11-01 零时，31 个省区市常住人口，不含现役军人和港澳台）分省年龄结构，用来估算各省 18 岁及以上人口比例。",
  "source": {
    "table_1_5": "《中国人口普查年鉴-2020》表 1-5 各地区分年龄、性别的人口 https://www.stats.gov.cn/sj/pcsj/rkpc/7rp/zk/html/A0105.xls",
    "table_3_1": "表 3-1 全国分年龄、性别的人口（单岁）https://www.stats.gov.cn/sj/pcsj/rkpc/7rp/zk/html/A0301.xls",
    "table_3_3": "表 3-3 各地区人口年龄构成(二)（0-15 岁，用于核对）https://www.stats.gov.cn/sj/pcsj/rkpc/7rp/zk/html/A0303.xls"
  },
  "retrieved": "2026-12-02",
  "method": "under18_est = 0-14 岁（表 1-5 的 0、1-4、5-9、10-14 四组相加，精确值）+ 该省 15-19 岁人数 × 全国 15-17 岁占 15-19 岁的比例（表 3-1，分性别各算一个比例）。因为普查年鉴没有分省单岁表，15-19 岁组只能这样拆，所以 18 岁以上人数是估算值，误差来自各省 15-17 岁和 18-19 岁的相对多少与全国不同（大学生多的省份 18-19 岁偏多，会让本估算略低估成人）。",
  "national_share_15_17_in_15_19": {"total": round(share[0], 6), "male": round(share[1], 6), "female": round(share[2], 6)},
  "fields": {
    "population": "普查常住人口（人）", "age0_14": "0-14 岁人口（人，表 1-5 原值相加）", "age15_19": "15-19 岁人口（人，表 1-5 原值）",
    "under18_est": "0-17 岁人口估算（人）", "adult18plus_est": "18 岁及以上人口估算（人）", "adult18plus_share_est": "18 岁及以上占比估算（0-1）",
    "check_age0_15_from_table3_3": "表 3-3 的 0-15 岁人口（人，原值），可用来核对：under18_est 应比它多出约两岁的人"
  },
  "data": res
}
json.dump(doc, open(f'{out}/china_census2020_province_adult_share.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(share); print(res[0]); print([ (x['region'], x['total']['adult18plus_share_est']) for x in res[1:6]])
