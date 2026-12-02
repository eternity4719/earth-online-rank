"""把 fetch_wid.py 取下的过滤 CSV 整理成 data/raw/countries/wid-countries.json。

用法：
    python -I build_wid.py <fetch_wid.py 的输出目录> <仓库根目录> [<WPP 的 1950-2023 生命表 .csv.gz，用来补 ISO2→ISO3>]

只读不写下载来的文件；输出只有 <仓库根目录>/data/raw/countries/wid-countries.json。
屏幕上会打印：覆盖国家数、缺收入/缺财富/用了税前收入的名单、中国 tdiinc992j 2024 p50 的核对值。
"""
import csv
import gzip
import json
import math
import os
import sys
from collections import defaultdict

src, repo = sys.argv[1], sys.argv[2]
wpp_gz = sys.argv[3] if len(sys.argv) > 3 else None
RETRIEVED = '2026-12-02'

# ---------- 127 个广义分位 ----------
G = [float(i) for i in range(100)] + [99 + i / 10 for i in range(1, 10)] + [99.9 + i / 100 for i in range(1, 10)] + [99.99 + i / 1000 for i in range(1, 10)]
G = [round(g, 3) for g in G]
assert len(G) == 127
NEXT = {g: (G[i + 1] if i + 1 < len(G) else 100.0) for i, g in enumerate(G)}


def fmt(x):
    s = f'{x:.3f}'.rstrip('0').rstrip('.')
    return s


GP = {f'p{fmt(g)}p{fmt(NEXT[g])}': g for g in G}  # 'p50p51' -> 50.0
assert len(GP) == 127


def sig5(v):
    if v == 0 or not math.isfinite(v):
        return 0 if v == 0 else v
    d = 5 - int(math.floor(math.log10(abs(v)))) - 1
    r = round(v, d)
    return int(r) if d <= 0 else r


# ---------- 不算国家的两字母代码 ----------
# WID_countries.csv 里两字母、不带「-」的代码全是国家或地区，但有几类不是今天的国家：
NOT_COUNTRY = {
    'CS': '捷克斯洛伐克（已解体）', 'DD': '民主德国（已不存在）', 'SU': '苏联（已解体）', 'YU': '南斯拉夫（已解体）',
    'XC': '前捷克斯洛伐克（历史合并口径）', 'XE': '前埃塞俄比亚（含厄立特里亚的历史口径）', 'AN': '荷属安的列斯（2010 年已解散）',
    'XI': '海峡群岛（根西 GG + 泽西 JE 的合计）', 'ZZ': '桑给巴尔（坦桑尼亚的一部分）',
}

# ---------- ISO2 -> ISO3 ----------
wb = json.load(open(os.path.join(repo, 'data/raw/worldbank/countries.json'), encoding='utf-8'))[1]
iso3_wb = {c['iso2Code']: c['id'] for c in wb if c['region']['id'] != 'NA'}
iso3_wpp = {}
if wpp_gz:
    with gzip.open(wpp_gz, 'rt', encoding='utf-8-sig', newline='') as f:
        r = csv.reader(f)
        h = next(r)
        i2, i3, it = h.index('ISO2_code'), h.index('ISO3_code'), h.index('Time')
        for row in r:
            if row[it] != '1950':
                continue
            if row[i2] and row[i3]:
                iso3_wpp[row[i2]] = row[i3]
WID_ALIAS = {'KS': 'XK'}  # WID 里科索沃有 KS、XK 两个代码，世界银行用 XK

# ISO 4217 本币代码：WID 元数据 unit 拿不到时按常识补（键为 ISO3），会在 currency_note 里标「补」
# 依据：这几个地区 WID 的 2025 年市场汇率 xlcusx999i 和对应货币国完全相同（BQ = 1 即美元；GG、JE 与英国 GB 相同）
CURRENCY_FALLBACK = {
    'BES': ('USD', '补：WID 元数据 unit 为空；荷兰加勒比区法定货币是美元，WID 的 2025 年市场汇率 xlcusx999i 为 1'),
    'GGY': ('GBP', '补：WID 元数据 unit 为空；根西用英镑（及本地发行的等值根西镑），WID 的 2025 年市场汇率 xlcusx999i 与英国 GB 相同'),
    'JEY': ('GBP', '补：WID 元数据 unit 为空；泽西用英镑（及本地发行的等值泽西镑），WID 的 2025 年市场汇率 xlcusx999i 与英国 GB 相同'),
}

wid_countries = {r['alpha2']: r for r in csv.DictReader(open(os.path.join(src, 'WID_countries.csv'), encoding='utf-8'), delimiter=';')}


def load_data(code):
    p = os.path.join(src, 'data', f'WID_data_{code}.filtered.csv')
    if not os.path.exists(p):
        return None
    d = defaultdict(lambda: defaultdict(dict))  # d[var][year][percentile] = (value, quality, line)
    with open(p, encoding='utf-8') as f:
        next(f)
        for line in f:
            ln, ctry, var, pc, yr, val, age, pop, q = line.rstrip('\n').split(';')
            if val == '':
                continue
            d[var][int(yr)][pc] = (float(val), q, int(ln))
    return d


def load_meta(code):
    p = os.path.join(src, 'meta', f'WID_metadata_{code}.filtered.csv')
    if not os.path.exists(p):
        return {}
    return {r['variable']: r for r in csv.DictReader(open(p, encoding='utf-8', newline=''), delimiter=';')}


def thresholds(d, var):
    """最新的、127 个分位齐全的年份。返回 (year, [[g, v]...], p50 那行的 (值, 质量, 行号)) 或 None。"""
    if var not in d:
        return None
    for y in sorted(d[var], reverse=True):
        row = d[var][y]
        if all(k in row for k in GP):
            th = sorted(([GP[k], row[k][0]] for k in GP), key=lambda t: t[0])
            return y, th, row['p50p51']
    return None


def series_value(d, var, year=None):
    if var not in d:
        return None, None
    ys = sorted(d[var])
    y = year if year is not None else ys[-1]
    v = d[var].get(y, {}).get('p0p100')
    return (v[0], y) if v else (None, None)


countries = {}
report = defaultdict(list)
checks = {}
for code, info in sorted(wid_countries.items()):
    if '-' in code:
        continue
    if code in NOT_COUNTRY:
        report['不算国家，跳过'].append(f'{code} {info["shortname"]}（{NOT_COUNTRY[code]}）')
        continue
    d = load_data(code)
    if d is None:
        report['zip 里没有数据文件'].append(code)
        continue
    meta = load_meta(code)
    key2 = WID_ALIAS.get(code, code)
    iso3, iso3_src = iso3_wb.get(key2), 'worldbank'
    if not iso3:
        iso3, iso3_src = iso3_wpp.get(key2), 'wpp'
    if not iso3:
        report['ISO3 对不上，跳过'].append(f'{code} {info["shortname"]}')
        continue

    inc = thresholds(d, 'tdiinc992j')
    inc_var = 'tdiinc992j'
    if inc is None:
        inc = thresholds(d, 'tptinc992j'); inc_var = 'tptinc992j'
    wea = thresholds(d, 'thweal992j')
    cai = thresholds(d, 'tcainc992j')
    pre = thresholds(d, 'tptinc992j')
    if inc is None and wea is None:
        report['收入、财富都没有，跳过'].append(f'{code} {info["shortname"]}')
        continue

    ppp, ppp_y = series_value(d, 'xlcusp999i', 2025)
    mer, mer_y = series_value(d, 'xlcusx999i', 2025)
    adults, adults_y = series_value(d, 'npopul992i')
    # 价格年：inyixx999i 等于 1 的年份
    py = [y for y, row in d.get('inyixx999i', {}).items() if 'p0p100' in row and abs(row['p0p100'][0] - 1) < 1e-9]
    price_year = max(py) if py else None

    unit = None
    for v in (inc_var, 'thweal992j', 'tptinc992j'):
        u = (meta.get(v) or {}).get('unit', '')
        if len(u) == 3 and u.isupper():
            unit = u; break
    note = None
    if unit is None:
        unit, note = CURRENCY_FALLBACK.get(iso3, (None, '未取得'))

    def pack(t, var):
        if t is None:
            return None
        y, th, p50 = t
        return {'var': var, 'year': y, 'th': [[g if g != int(g) else int(g), sig5(v)] for g, v in th]}

    def mono(t):
        return t is None or all(t[1][i][1] <= t[1][i + 1][1] + 1e-9 for i in range(len(t[1]) - 1))

    def last_scored(var):
        """p50 那一行评分大于 0 的最近年份，返回 [年份, 评分] 或 None。"""
        for y in sorted(d.get(var, {}), reverse=True):
            r = d[var][y].get('p50p51')
            if r and r[1] not in ('', '0'):
                return [y, int(r[1])]
        return None

    q = {
        'income_p50': int(inc[2][1]) if inc and inc[2][1] != '' else None,
        'income_lastScored': last_scored(inc_var) if inc else None,
        'pretax_p50': int(pre[2][1]) if pre and pre[2][1] != '' else None,
        'pretax_lastScored': last_scored('tptinc992j') if pre else None,
        'pretax_avg': float(meta['tptinc992j']['avg_quality']) if pre and meta.get('tptinc992j', {}).get('avg_quality') else None,
        'wealth_lastScored': last_scored('thweal992j') if wea else None,
        'wealth_p50': int(wea[2][1]) if wea and wea[2][1] != '' else None,
        'income_avg': float(meta[inc_var]['avg_quality']) if inc and meta.get(inc_var, {}).get('avg_quality') else None,
        'wealth_avg': float(meta['thweal992j']['avg_quality']) if wea and meta.get('thweal992j', {}).get('avg_quality') else None,
    }
    # 两个 WID 代码对到同一个 ISO3（比如科索沃的 KS、XK）时别静默互相覆盖
    if iso3 in countries:
        raise SystemExit(f'{code} 和别的 WID 代码都对到 {iso3}，请在 WID_ALIAS 里定好用哪一个')
    countries[iso3] = {
        'iso2': code, 'name_en': info['shortname'], 'currency': unit, 'currency_note': note,
        'income': pack(inc, inc_var),
        'wealth': pack(wea, 'thweal992j'),
        'cainc': pack(cai, 'tcainc992j'),
        'pretax': pack(pre, 'tptinc992j'),
        'ppp': sig5(ppp) if ppp is not None else None,
        'mer': sig5(mer) if mer is not None else None,
        'adults': int(round(adults)) if adults is not None else None,
        'adultsYear': adults_y,
        'priceYear': price_year,
        'quality': q,
    }
    if iso3_src != 'worldbank':
        report['ISO3 取自 WPP（世界银行表里没有）'].append(f'{code}->{iso3} {info["shortname"]}')
    if inc is None:
        report['缺收入'].append(f'{iso3} {info["shortname"]}')
    elif inc_var == 'tptinc992j':
        report['收入用了税前 tptinc992j'].append(f'{iso3} {info["shortname"]} {inc[0]}')
    elif inc[0] != 2024:
        report['tdiinc992j 最新年份不是 2024'].append(f'{iso3} {inc[0]}')
    if wea is None:
        report['缺财富'].append(f'{iso3} {info["shortname"]}')
    elif wea[0] != 2024:
        report['财富最新年份不是 2024'].append(f'{iso3} {wea[0]}')
    if cai is None:
        report['没有 tcainc992j'].append(iso3)
    if pre is None:
        report['缺税前收入 tptinc992j'].append(f'{iso3} {info["shortname"]}')
    elif pre[0] != 2025:
        report['tptinc992j 最新年份不是 2025'].append(f'{iso3} {pre[0]}')
    if pre is not None and not mono(pre):
        report['税前门槛不单调'].append(iso3)
    if not mono(inc) or not mono(wea):
        report['门槛不单调'].append(iso3)
    if ppp is None or mer is None:
        report['缺 2025 年换算系数'].append(f'{iso3} ppp={ppp} mer={mer}')
    if price_year != 2025:
        report['价格年不是 2025'].append(f'{iso3} {price_year}')
    if adults is None:
        report['缺成年人数'].append(iso3)
    elif adults_y != 2025:
        report['成年人数年份不是 2025'].append(f'{iso3} {adults_y}')
    if note:
        report['币种补'].append(f'{iso3} {note}')
    if code in ('CN', 'US', 'JP', 'IN', 'DE'):
        checks[code] = {
            'income': (inc_var, inc[0], dict((k, d[inc_var][inc[0]][k]) for k in ('p50p51', 'p90p91', 'p99p99.1'))) if inc else None,
            'pretax': (pre[0], dict((k, d['tptinc992j'][pre[0]][k]) for k in ('p50p51', 'p90p91', 'p99p99.1'))) if pre else None,
            'wealth': (wea[0], dict((k, d['thweal992j'][wea[0]][k]) for k in ('p50p51', 'p90p91', 'p99p99.1'))) if wea else None,
            'ppp': (ppp, d['xlcusp999i'][2025]['p0p100'][2] if ppp is not None else None),
            'mer': (mer, d['xlcusx999i'][2025]['p0p100'][2] if mer is not None else None),
            'adults': (adults, adults_y, d['npopul992i'][adults_y]['p0p100'][2] if adults is not None else None),
            'unit': unit,
        }

cd = json.load(open(os.path.join(src, 'central_directory.json'), encoding='utf-8'))
doc = {
    '_说明': {
        '来源': 'World Inequality Database (WID.world) 批量数据 https://wid.world/bulk_download/wid_all_data.zip ，'
              f'zip 的 Last-Modified 为 {cd["last_modified"]}；取得日期 {RETRIEVED}。用 HTTP Range 只取了各国的 WID_data_XX.csv 和 WID_metadata_XX.csv 成员，解压后 CRC32 与 zip 目录核对一致。脚本见 tools/fetch-countries/',
        '许可': 'WID 官网没有找到明确的数据许可声明（详见 data/raw/income-wealth/README.md「许可」）；Our World in Data 的数据管线把 WID 记为 CC BY 4.0。网页署名「数据来源：World Inequality Database (WID.world)」并链到 wid.world',
        '国家': 'countries 的键是 ISO 3166-1 alpha-3。WID 用两字母代码（基本是 ISO 3166-1 alpha-2），先按 data/raw/worldbank/countries.json 的 iso2Code→id 对照，世界银行表里没有的再按 WPP 2024 生命表里的 ISO2_code→ISO3_code 对照。WID 的地区汇总（XX-PPP 之类）、次国家单位（CN-UR、US-CA 之类）、已不存在的国家（苏联、南斯拉夫等）和海峡群岛合计、桑给巴尔都没收。中国（CHN）也在里面，口径和 data/raw/income-wealth/wid-thresholds.json 相同',
        'income': '收入分位门槛。var 是用的 WID 变量：优先 tdiinc992j（税后国民收入，含政府公共支出分摊）；没有的国家退而用 tptinc992j（税前国民收入），以 var 字段为准。year 是 127 个分位齐全的最新年份。th = [[分位 X, 门槛值], ...] 共 127 项，X 取 0..99、99.1..99.9、99.91..99.99、99.991..99.999；门槛值 = 进入「前 (100-X)%」所需的最低值。992 = 20 岁以上成年人，j = 夫妻平分',
        'tdiinc992j 的含义（重要）': 'WID 的 diinc 是「post-tax national income」（税后国民收入），不是可支配收入：它等于税后可支配收入加上政府的实物转移和公共支出（教育、医疗等按规则分摊到个人）。WID codes-dictionary 原文：「diinc (=) post-tax national income」「cainc (=) post-tax disposable income」；元数据 technicaldes 原文：「[Post-tax national income]=[Post-tax disposable income]+[Public spending]」。真正的税后可支配收入是 tcainc992j，覆盖的国家少，放在 cainc 字段里备用，没有的记 null',
        'pretax': '税前国民收入（tptinc992j，pre-tax national income）分位门槛，结构同 income，取 127 个分位齐全的最新年份（应为 2025），没有就记 null。国民收入口径：把企业留存利润、自有住房虚拟租金等也分摊到个人，养老金按领取算，比工资条上的税前工资宽',
        'wealth': '个人净财富（thweal992j，非金融资产 + 金融资产 - 负债）分位门槛，结构同 income，没有就记 null',
        '单位与价格': '金额都是该国本币（currency，ISO 4217），WID 最新价格年的不变价：priceYear 是该国价格指数 inyixx999i 等于 1 的年份，全部应为 2025，所以 2024 年的门槛也已按 2025 年物价表示',
        'ppp': '2025 年本币每 1 美元（购买力平价），WID 变量 xlcusp999i；折成美元 = 本币金额 / ppp',
        'mer': '2025 年本币每 1 美元（市场汇率），WID 变量 xlcusx999i',
        'adults': 'WID 的 20 岁以上人口数 npopul992i，adultsYear 是取值年份（有数据的最新年份）',
        'currency_note': 'null = 币种取自 WID 元数据的 unit 字段；以「补」开头 = 元数据里没有，按 ISO 4217 常识补的',
        'quality': 'WID 数据质量评分（0~5，https://wid.world/data-quality/ ）：income_p50 / pretax_p50 / wealth_p50 是所用年份 p50 那一行 data_quality 列的值；income_lastScored / pretax_lastScored / wealth_lastScored 是 p50 那一行评分大于 0 的最近年份和评分（[年份, 分]，没有就是 null）——各国财富 2024 年全是 0 分，看这个才知道最后一个有本国依据的年份；income_avg / pretax_avg / wealth_avg 是元数据里该变量的 avg_quality（WID 给的整段序列平均分）。0 分的财富是参照别国推出来的，不是本国的分布数据',
        '数值精度': '门槛、ppp、mer 保留 5 位有效数字；adults 取整',
    },
    'countries': countries,
}
os.makedirs(os.path.join(repo, 'data/raw/countries'), exist_ok=True)
outp = os.path.join(repo, 'data/raw/countries/wid-countries.json')
with open(outp, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
print('countries', len(countries), 'bytes', os.path.getsize(outp))
for k, v in report.items():
    print(f'== {k} ({len(v)})')
    print('  ' + '; '.join(v))
print('== 抽查（值, data_quality, 原 CSV 行号）')
for k, v in checks.items():
    print(k, json.dumps(v, ensure_ascii=False))
