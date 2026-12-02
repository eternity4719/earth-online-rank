import csv, json, sys, os
# usage: wpp_clean.py <dir with filtered csv> <out dir>
src, out = sys.argv[1], sys.argv[2]
LOC = {'900': 'WORLD', '156': 'CHN'}
SEX = {'Male': 'male', 'Female': 'female', 'Both': 'both'}

def rd(name):
    with open(os.path.join(src, name), encoding='utf-8') as f:
        return list(csv.DictReader(f))

# ---------- life tables: qx/lx/ex by loc, sex, year, single age ----------
LT = {}  # LT[loc][sex][year] = {age: row}
for sx in SEX:
    for per in ('1950-2023', '2024-2100'):
        for r in rd(f'WPP2024_Life_Table_Complete_Medium_{sx}_{per}.filtered.csv'):
            LT.setdefault(LOC[r['LocID']], {}).setdefault(SEX[sx], {}).setdefault(int(r['Time']), {})[int(r['AgeGrpStart'])] = r

years = sorted(LT['CHN']['male'])
print('years', years[0], years[-1])

def q(loc, sex, year, age):
    t = LT[loc][sex].get(year)
    return None if t is None else float(t[age]['qx'])

# ---------- period tables, single age, selected years ----------
period = {}
for loc in LT:
    for sex in LT[loc]:
        for y in (2019, 2021, 2023, 2024, 2025, 2026):
            t = LT[loc][sex][y]
            ages = sorted(t)
            period.setdefault(loc, {}).setdefault(sex, {})[str(y)] = {
                'qx': [float(t[a]['qx']) for a in ages],
                'lx': [round(float(t[a]['lx']), 3) for a in ages],
                'ex': [float(t[a]['ex']) for a in ages],
            }
json.dump({
    '_说明': 'UN WPP 2024 单岁时期生命表（Complete life table，中方案），世界（WORLD，LocID 900）和中国（CHN，LocID 156，不含港澳台），分性别。2019、2021、2023 为估计值，2024–2026 为 WPP 2024 的预测值（中方案）。原样摘自 un-wpp/ 下的裁剪 CSV，未做计算。',
    'source': 'United Nations, DESA, Population Division (2024). World Population Prospects 2024, Online Edition. https://population.un.org/wpp/downloads?folder=Standard%20Projections&group=CSV%20format ，文件 WPP2024_Life_Table_Complete_Medium_{Male,Female,Both}_{1950-2023,2024-2100}.csv.gz',
    'license': 'CC BY 3.0 IGO',
    'retrieved': '2026-12-02',
    'fields': {
        'ages': '数组下标即年龄 0..100，100 为开口组 100+',
        'qx': '确切年龄 x 到 x+1 之间的死亡概率（100+ 为 1）',
        'lx': '活到确切年龄 x 的人数（每 100000 名出生者）',
        'ex': 'x 岁时的预期寿命（年）',
    },
    'ages': list(range(0, 101)),
    'data': period,
}, open(os.path.join(out, 'un_wpp_period_life_tables_single_age.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---------- cohort survival (diagonal of period qx) ----------
NOW = 2026
FIRST = NOW - 100  # birth years 1926..2026
coh = {}
for loc in LT:
    for sex in LT[loc]:
        res = {}
        for b in range(FIRST, NOW + 1):
            x = NOW - b  # exact age reached during 2026
            l = 1.0
            approx_years = 0
            for a in range(x):
                ys = (b + a, b + a + 1)  # cohort spends roughly half of age-interval a in each of these calendar years
                if b + a < years[0]:
                    approx_years += 1
                qs = [q(loc, sex, max(y, years[0]), a) for y in ys]
                l *= 1 - sum(qs) / 2
            res[str(b)] = {'age_in_2026': x, 'survival': round(l, 6), 'pre1950_years_filled_with_1950': approx_years}
        coh.setdefault(loc, {})[sex] = res
json.dump({
    '_说明': '用 UN WPP 2024 逐年单岁时期生命表的 qx 沿出生队列（Lexis 图对角线）连乘，得到「某年出生的人里，活到 2026 年所满周岁的比例」。这是从时期表拼出来的队列存活率，不是 WPP 直接发布的数字。',
    'source': '由 un-wpp/WPP2024_Life_Table_Complete_Medium_*.filtered.csv 计算，计算脚本见 README',
    'license': 'CC BY 3.0 IGO（底层数据）',
    'retrieved': '2026-12-02',
    'method': 'survival(b) = Π_{a=0}^{x-1} [1 − (qx(a, b+a) + qx(a, b+a+1)) / 2]，x = 2026 − b。年龄区间 a 跨两个日历年，所以取这两年 qx 的平均。2024 年以后的 qx 是 WPP 2024 中方案预测值，最远用到 2027 年。出生在 1950 年以前的队列，缺 1950 年以前的生命表，那几年用 1950 年的 qx 代替，pre1950_years_filled_with_1950 是被代替的年数；1950 年以前的死亡率多半更高，所以这些队列的存活率会偏高。',
    'fields': {
        'age_in_2026': '该出生年的人在 2026 年内满的周岁数',
        'survival': '同年出生的人里，活到 age_in_2026 岁的比例（0–1），不考虑迁移',
        'pre1950_years_filled_with_1950': '有多少个年龄区间（从 0 岁起算）落在 1950 年以前、只能用 1950 年 qx 代替，0 表示全部用真实年份',
    },
    'data': coh,
}, open(os.path.join(out, 'un_wpp_cohort_survival_to_2026.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---------- population ----------
tot = {}
for r in rd('WPP2024_TotalPopulationBySex.filtered.csv'):
    y = int(r['Time'])
    if 2020 <= y <= 2030:
        tot.setdefault(LOC[r['LocID']], {})[str(y)] = {'total': round(float(r['PopTotal']) * 1000), 'male': round(float(r['PopMale']) * 1000), 'female': round(float(r['PopFemale']) * 1000)}

def adults(fname):
    res = {}
    for r in rd(fname):
        y = r['Time']
        d = res.setdefault(LOC[r['LocID']], {}).setdefault(y, {'total': 0.0, 'adult18plus': 0.0, 'adult18plus_male': 0.0, 'adult18plus_female': 0.0, 'by_age_total_thousands': [0.0] * 101})
        a = int(r['AgeGrpStart'])
        d['total'] += float(r['PopTotal'])
        d['by_age_total_thousands'][a] = float(r['PopTotal'])
        if a >= 18:
            d['adult18plus'] += float(r['PopTotal']); d['adult18plus_male'] += float(r['PopMale']); d['adult18plus_female'] += float(r['PopFemale'])
    for loc in res:
        for y, d in res[loc].items():
            d['adult18plus_share'] = round(d['adult18plus'] / d['total'], 5)
            for k in ('total', 'adult18plus', 'adult18plus_male', 'adult18plus_female'):
                d[k] = round(d[k] * 1000)
    return res

mid = adults('WPP2024_PopulationBySingleAgeSex_Medium_2024-2100.filtered.csv')
jan = adults('WPP2024_Population1JanuaryBySingleAgeSex_Medium_2024-2100.filtered.csv') if os.path.exists(os.path.join(src, 'WPP2024_Population1JanuaryBySingleAgeSex_Medium_2024-2100.filtered.csv')) else {}
json.dump({
    '_说明': 'UN WPP 2024 中方案：世界和中国（不含港澳台）的总人口与 18 岁及以上人口，单位「人」（WPP 原表单位是千人，这里乘了 1000 并取整）。2024 年以后是预测值。',
    'source': 'WPP2024_TotalPopulationBySex.csv.gz（7 月 1 日年中人口）；WPP2024_PopulationBySingleAgeSex_Medium_2024-2100.csv.gz（7 月 1 日，单岁）；WPP2024_Population1JanuaryBySingleAgeSex_Medium_2024-2100.csv.gz（1 月 1 日，单岁）',
    'license': 'CC BY 3.0 IGO',
    'retrieved': '2026-12-02',
    'fields': {
        'total_population_july1': '年中（7 月 1 日）总人口，键为年份',
        'single_age_july1': '年中单岁人口汇总：total 总人口，adult18plus 18 岁及以上，by_age_total_thousands 0..100+ 各岁人口（千人，原值）',
        'single_age_jan1': '1 月 1 日单岁人口汇总，字段同上；2027 年 1 月 1 日可近似看成 2026 年末',
    },
    'total_population_july1': tot,
    'single_age_july1': {loc: {y: v for y, v in d.items() if int(y) <= 2027} for loc, d in mid.items()},
    'single_age_jan1': {loc: {y: v for y, v in d.items() if int(y) <= 2027} for loc, d in jan.items()},
}, open(os.path.join(out, 'un_wpp_population_world_china.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok')
