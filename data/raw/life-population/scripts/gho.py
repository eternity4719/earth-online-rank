import json, csv, sys
src, out = sys.argv[1], sys.argv[2]
IND = {'LIFE_0000000031': 'lx', 'LIFE_0000000030': 'nqx', 'LIFE_0000000035': 'ex'}
AGES = ['00-01','01-04','05-09','10-14','15-19','20-24','25-29','30-34','35-39','40-44','45-49','50-54','55-59','60-64','65-69','70-74','75-79','80-84','85PLUS']
SEX = {'SEX_MLE': 'male', 'SEX_FMLE': 'female', 'SEX_BTSX': 'both'}
rows = []
for code in IND:
    for x in json.load(open(f'{src}/{code}.json', encoding='utf-8'))['value']:
        rows.append([code, IND[code], x['SpatialDim'], x['TimeDim'], x['Dim1'], x['Dim2'], x['NumericValue'], x['Value'], x['Date']])
rows.sort(key=lambda r: (r[0], r[2], r[3], r[4], AGES.index(r[5].replace('AGEGROUP_YEARS', ''))))
with open(f'{out}/who-gho/gho_life_tables_CHN_GLOBAL_2000-2023.csv', 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f); w.writerow(['IndicatorCode', 'measure', 'SpatialDim', 'TimeDim', 'Dim1_SEX', 'Dim2_AGEGROUP', 'NumericValue', 'Value', 'Date'])
    w.writerows(rows)
res = {}
for code, m, loc, yr, sx, ag, num, val, dt in rows:
    t = res.setdefault(loc, {}).setdefault(str(yr), {}).setdefault(SEX[sx], {'lx': [None]*19, 'nqx': [None]*19, 'ex': [None]*19})
    t[m][AGES.index(ag.replace('AGEGROUP_YEARS', ''))] = num
doc = {
  "_说明": "WHO 全球卫生观察站（GHO）时期简略生命表，地区 GLOBAL（全世界）和 CHN（中国），2000–2023 年，分性别。由 who-gho/gho_life_tables_CHN_GLOBAL_2000-2023.csv 原样转成嵌套结构，未做任何计算。",
  "source": "WHO Global Health Observatory OData API, https://ghoapi.azureedge.net/api/{LIFE_0000000031|LIFE_0000000030|LIFE_0000000035}?$filter=SpatialDim eq 'CHN' or SpatialDim eq 'GLOBAL'",
  "retrieved": "2026-12-02",
  "fields": {
    "age_start": "年龄组起点（岁）。19 组：0、1、5、10……80、85；85 为开口组 85+。",
    "age_label": "GHO 原始年龄组代码去掉 AGEGROUP_YEARS 前缀",
    "lx": "LIFE_0000000031：活到确切年龄 x 的人数（每 100000 名出生者）",
    "nqx": "LIFE_0000000030：在 x 到 x+n 岁之间死亡的概率（0–1）；85+ 组为 1",
    "ex": "LIFE_0000000035：x 岁时的预期寿命（年）"
  },
  "age_start": [0, 1] + list(range(5, 90, 5)),
  "age_label": AGES,
  "data": res
}
json.dump(doc, open(f'{out}/who_gho_life_tables.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(rows), {k: sorted(v) [-3:] for k, v in res.items()})
