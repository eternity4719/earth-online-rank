"""从 WPP 2024 单岁完整生命表算各国队列存活率和 2026 年剩余寿命，写 data/raw/countries/wpp-countries.json。

用法：
    python -I build_wpp.py <fetch_wpp.py 的输出目录> <仓库根目录>

流式读 6 个 .csv.gz（不解压到磁盘），只留有 ISO3 代码的地点、中方案、1950-2027 年。
算法和 data/raw/life-population/scripts/wpp_clean.py 相同：
  出生在 b 年的人，2026 年满 x = 2026 - b 岁，
  存活率 = Π_{a=0}^{x-1} [1 - (qx(a, b+a) + qx(a, b+a+1)) / 2]，
  一岁区间跨两个日历年，取两年 qx 的平均；1950 年以前的年份用 1950 年的 qx 代替；2024 年以后是中方案预测。
"""
import csv
import gzip
import json
import os
import sys
from array import array

src, repo = sys.argv[1], sys.argv[2]
NOW, FIRST_B, LAST_B = 2026, 1926, 2008
Y0, Y1 = 1950, 2027
NY, NA = Y1 - Y0 + 1, 101
SEXES = ('Male', 'Female', 'Both')

Q = {}      # (iso3, sex) -> array，下标 (year-Y0)*NA + age
EX = {}     # (iso3, sex) -> {age: ex}，只存 2026 年
INFO = {}   # iso3 -> (LocID, Location, LocTypeName, ISO2)
FILLED = {}  # (iso3, sex) -> 已填的格数，用来核对不缺行
for sx in SEXES:
    for per in ('1950-2023', '2024-2100'):
        fn = os.path.join(src, f'WPP2024_Life_Table_Complete_Medium_{sx}_{per}.csv.gz')
        n = 0
        with gzip.open(fn, 'rt', encoding='utf-8-sig', newline='') as f:
            r = csv.reader(f)
            h = next(r)
            ix = {k: h.index(k) for k in ('LocID', 'ISO3_code', 'ISO2_code', 'Location', 'LocTypeName', 'Variant', 'Time', 'AgeGrpStart', 'qx', 'ex')}
            for row in r:
                iso3 = row[ix['ISO3_code']]
                if not iso3:
                    continue
                t = int(row[ix['Time']])
                if t > Y1 or row[ix['Variant']] != 'Medium':
                    continue
                a = int(row[ix['AgeGrpStart']])
                key = (iso3, sx)
                if key not in Q:
                    Q[key] = array('d', [float('nan')]) * (NY * NA)
                    FILLED[key] = 0
                Q[key][(t - Y0) * NA + a] = float(row[ix['qx']])
                FILLED[key] += 1
                if t == NOW:
                    EX.setdefault(key, {})[a] = float(row[ix['ex']])
                INFO.setdefault(iso3, (row[ix['LocID']], row[ix['Location']], row[ix['LocTypeName']], row[ix['ISO2_code']]))
                n += 1
        print(fn, n, 'rows kept', file=sys.stderr, flush=True)


def surv(key, b):
    q = Q[key]
    x = NOW - b
    l = 1.0
    for a in range(x):
        y1, y2 = max(b + a, Y0), max(b + a + 1, Y0)
        l *= 1 - (q[(y1 - Y0) * NA + a] + q[(y2 - Y0) * NA + a]) / 2
    return l


SEXKEY = {'Male': 'male', 'Female': 'female', 'Both': 'both'}
countries = {}
bad = []
raw_check = {}
for iso3 in sorted(INFO):
    if any(FILLED.get((iso3, sx)) != NY * NA for sx in SEXES):
        bad.append((iso3, [FILLED.get((iso3, sx)) for sx in SEXES]))
        continue
    c = {'name_en': INFO[iso3][1], 'iso2': INFO[iso3][3] or None, 'locId': int(INFO[iso3][0]), 'surv': {}, 'ex2026': {}}
    for sx in SEXES:
        k = (iso3, sx)
        vals = [surv(k, b) for b in range(FIRST_B, LAST_B + 1)]
        # 6 位小数：高死亡率国家早年出生的队列存活率只有万分之几，4 位会被存成 0
        c['surv'][SEXKEY[sx]] = [round(v, 6) for v in vals]
        c['ex2026'][SEXKEY[sx]] = [round(EX[k][a], 1) for a in range(18, 101)]
        if iso3 in ('CHN', 'USA', 'JPN', 'IND', 'DEU'):
            raw_check[f'{iso3} {sx}'] = {'surv1990': vals[1990 - FIRST_B], 'surv1966': vals[1966 - FIRST_B], 'ex2026_age18': EX[k][18], 'ex2026_age60': EX[k][60]}
    countries[iso3] = c

doc = {
    '_说明': {
        '来源': 'United Nations, DESA, Population Division (2024). World Population Prospects 2024, Online Edition. '
              '文件 WPP2024_Life_Table_Complete_Medium_{Male,Female,Both}_{1950-2023,2024-2100}.csv.gz，下载页 https://population.un.org/wpp/downloads?folder=Standard%20Projections&group=CSV%20format ，取得日期 2026-12-02。脚本见 tools/fetch-countries/',
        '许可': 'CC BY 3.0 IGO（下载页原文：「Copyright © 2024 by United Nations, made available under a Creative Commons license CC BY 3.0 IGO」）',
        '国家': 'countries 的键是 WPP 文件里的 ISO3_code，收了所有有 ISO3 代码的地点（国家和有单独数据的地区，如香港 HKG、澳门 MAC、台湾 TWN 等）；中国 CHN 不含港澳台。locId 是 WPP 的 LocID',
        'surv': '出生年 1926..2008 共 83 个（下标 0 = 1926 年出生），每个值是「这一年出生的人里，活到 2026 年所满周岁的比例」，0~1，4 位小数，不扣迁移。male/female/both 分性别',
        'surv 算法': 'survival(b) = Π_{a=0}^{x-1} [1 − (qx(a, b+a) + qx(a, b+a+1)) / 2]，x = 2026 − b。和 data/raw/life-population/un_wpp_cohort_survival_to_2026.json 相同：一岁区间跨两个日历年，取两年 qx 的平均；1950 年以前的年份没有生命表，用 1950 年的 qx 代替（1950 年以前出生的队列因此偏高）；2024 年以后用 WPP 2024 中方案预测，最远用到 2027 年',
        'ex2026': '2026 年时期生命表（WPP 2024 中方案预测）的 ex，年龄 18..100 共 83 个（下标 0 = 18 岁），1 位小数；100 是 100 岁以上开口组',
    },
    'countries': countries,
}
outp = os.path.join(repo, 'data/raw/countries/wpp-countries.json')
os.makedirs(os.path.dirname(outp), exist_ok=True)
with open(outp, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
print('countries', len(countries), 'bytes', os.path.getsize(outp))
print('缺行跳过', bad)
types = {}
for iso3, v in INFO.items():
    types.setdefault(v[2], []).append(iso3)
print({k: len(v) for k, v in types.items()})
print({k: v for k, v in types.items() if k != 'Country/Area'})
for k, v in raw_check.items():
    print(k, v)
