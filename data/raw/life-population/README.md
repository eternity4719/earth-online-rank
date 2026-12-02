# 生命表和人口数据（life-population）

取得日期：2026-12-02。本目录下所有数字都从下列官方文件里读出，没有手填。

## 一、给网页用的干净文件

| 文件 | 内容 | 口径和年份 |
|---|---|---|
| `un_wpp_cohort_survival_to_2026.json` | 世界、中国分性别，1926–2026 年每个出生年的人里活到 2026 年所满周岁的比例 | 用 WPP 2024 逐年单岁时期表沿队列连乘算出，算法见第三节 |
| `un_wpp_period_life_tables_single_age.json` | 世界、中国分性别单岁时期生命表（qx、lx、ex，0–100+ 岁） | WPP 2024，2019、2021、2023 年为估计，2024–2026 年为中方案预测 |
| `un_wpp_population_world_china.json` | 世界、中国总人口和 18 岁及以上人口 | WPP 2024，7 月 1 日年中人口，2020–2030 年；单岁汇总到 2027 年 |
| `who_gho_life_tables.json` | 世界（GLOBAL）、中国（CHN）分性别简略生命表（lx、nqx、ex，19 个年龄组） | WHO GHO，2000–2023 年，时期表 |
| `china_province_population.json` | 31 个省区市年末常住人口和全国年末总人口；2025 年成人数粗估 | 国家统计局，2016–2025 年，单位万人 |
| `china_province_life_expectancy.json` | 31 个省区市平均预期寿命，分男女 | 国家统计局，普查年份 1990、2000、2010、2020 |
| `china_census2020_province_adult_share.json` | 31 个省区市 18 岁及以上人口占比估算，分男女 | 七普 2020-11-01，估算方法见第五节 |

每个 JSON 顶层都有 `_说明`、`source`、`retrieved`、`fields`，字段含义写在文件里。

## 二、原始文件（已裁剪）

| 目录 | 文件 | 原始下载地址 | 裁剪方法 |
|---|---|---|---|
| `un-wpp/` | `WPP2024_Life_Table_Complete_Medium_{Male,Female,Both}_1950-2023_WORLD_CHN.csv` | `https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/CSV_FILES/WPP2024_Life_Table_Complete_Medium_{Male,Female,Both}_1950-2023.csv.gz`（每个约 199 MB 压缩包） | 流式解压，只留 `LocID` 为 900（World）和 156（China）、`Variant=Medium` 的行，列不动。每个文件 14948 行 = 2 地区 × 74 年 × 101 岁，已核对无缺行无重复 |
| `un-wpp/` | `WPP2024_Life_Table_Complete_Medium_{Male,Female,Both}_2024-2030_WORLD_CHN.csv` | 同上目录的 `..._2024-2100.csv.gz`（每个约 204 MB） | 同上，再只留 `Time <= 2030`，每个 1414 行 |
| `un-wpp/` | `WPP2024_PopulationBySingleAgeSex_Medium_2024-2030_WORLD_CHN.csv` | 同上目录的 `WPP2024_PopulationBySingleAgeSex_Medium_2024-2100.csv.gz`（约 67 MB） | 同上，`Time <= 2030` |
| `un-wpp/` | `WPP2024_TotalPopulationBySex_WORLD_CHN.csv` | 同上目录的 `WPP2024_TotalPopulationBySex.csv.gz`（约 17 MB） | 只留 900、156，中方案，1950–2100 年全留 |
| `who-gho/` | `gho_life_tables_CHN_GLOBAL_2000-2023.csv` | `https://ghoapi.azureedge.net/api/LIFE_0000000031`（lx）、`LIFE_0000000030`（nqx）、`LIFE_0000000035`（ex），都加 `?$filter=SpatialDim eq 'CHN' or SpatialDim eq 'GLOBAL'` | API 返回的 JSON 每行取 IndicatorCode、地区、年份、性别、年龄组、数值和 Date 字段，转成 CSV，共 8208 行 |
| `nbs/` | `nbs_fsnd_year_end_population_2016-2025.json`、`nbs_fsnd_life_expectancy_1990-2020.json` | 国家数据 分省年度数据的查询接口，见第四节 | 接口逐省返回的结果摊平成行，去掉空值 |
| `nbs/` | `nbs_national_year_end_population_2020-2025.json`、`nbs_national_age_structure_2020-2025.json` | 同一接口查「年度数据 > 人口」，地区填全国 `000000000000` | 接口原样返回 |
| `nbs/` | `nbs_region_list.json` | `https://data.stats.gov.cn/dg/website/publicrelease/web/external/getDasByDaCatalogId?daCid=a10dceae75d245008bf4b9a0e6fe1d55` | 原样，31 个省区市代码 |
| `census-2020/` | `A0105.xls`、`A0301.xls`、`A0302.xls`、`A0303.xls`、`A0601.xls` | `https://www.stats.gov.cn/sj/pcsj/rkpc/7rp/zk/html/<表号>.xls`（《中国人口普查年鉴-2020》，目录页 `https://www.stats.gov.cn/sj/pcsj/rkpc/7rp/zk/indexch.htm`） | 原样。1-5 各地区分年龄（5 岁组）、性别人口；3-1 全国单岁人口；3-2、3-3 各地区年龄构成；6-1 各地区分年龄、性别的死亡人口（没用上，留着以后自己算分省生命表） |

`scripts/` 里是这次用的处理脚本（Python 3，`census.py` 要 `xlrd`），只作记录：`filter.py` 是 WPP 流式裁剪，`gho.py`、`wpp_clean.py`、`nbs_clean.py`、`census.py` 生成第一节的 JSON，`nbsq3.py` 是国家统计局接口的逐省查询。WPP 裁剪的命令是：

```
curl -s -x http://127.0.0.1:7890 "<上表的 .csv.gz 地址>" | gunzip | python filter.py <输出.csv> <最大年份>
```

WPP 原始 CSV 的列含义见 WPP 的 `Definition of Projection Variants` 和 `Glossary`（https://population.un.org/wpp/glossary-demographic-terms ）：`qx` 是 x 到 x+1 岁之间的死亡概率，`lx` 是每 10 万出生者活到确切年龄 x 的人数，`ex` 是 x 岁时的预期寿命，人口列单位是千人。

## 三、各数据集的口径

### UN World Population Prospects 2024（主力数据）

- 版本：WPP 2024 是目前最新一版（2026-12-02 在下载页上只有 WPP2024 文件，`WPP2026_*` 文件名返回 404）。CSV 的 Last-Modified 是 2024-12-13。
- 地区：World（LocID 900）；China（LocID 156，**不含香港、澳门、台湾**）。
- 生命表：单岁（0–99，100+ 开口），1950–2023 年为估计，2024–2100 年为中方案预测，本目录只留到 2030 年。时期表，按日历年。
- 人口：`TotalPopulationBySex` 和 `PopulationBySingleAgeSex` 是 7 月 1 日年中人口。WPP 另有 1 月 1 日版本（`WPP2024_Population1JanuaryBySingleAgeSex_Medium_2024-2100.csv.gz`），本次下载太慢中途放弃，**未取得**；要用「2026 年末」口径可以取 2026、2027 两个年中值的平均。
- 许可：下载页原文「Copyright © 2024 by United Nations, made available under a Creative Commons license CC BY 3.0 IGO: http://creativecommons.org/licenses/by/3.0/igo/」，建议引用格式「United Nations, Department of Economic and Social Affairs, Population Division (2024). World Population Prospects 2024, Online Edition.」（出处：https://population.un.org/wpp/downloads?folder=Standard%20Projections&group=CSV%20format 页面底部）。开源网站可以用，署名即可。
- 队列存活率（`un_wpp_cohort_survival_to_2026.json`）：WPP 不直接发布队列生命表，这里自己用时期表拼。出生在 b 年的人，在 2026 年满 x = 2026 − b 岁，存活率 = Π_{a=0}^{x−1} [1 − (qx(a, b+a) + qx(a, b+a+1)) / 2]。每个一岁年龄区间跨两个日历年，所以取两年 qx 的平均。2024 年以后用的是中方案预测值，最远用到 2027 年。1950 年以前出生的人（2026 年 77 岁以上），1950 年以前那几年没有生命表，用 1950 年的 qx 代替，被代替的年数记在 `pre1950_years_filled_with_1950`；1950 年以前死亡率多半更高，这些队列的存活率会偏高。这个数是「活到现在的比例」，不扣迁移。

### WHO 全球卫生观察站（GHO）

- 接口：旧的 OData 接口 `https://ghoapi.azureedge.net/api/` 仍然可用，指标代码用 `https://ghoapi.azureedge.net/api/Indicator?$filter=startswith(IndicatorCode,'LIFE_')` 核过：`LIFE_0000000031` = lx，`LIFE_0000000030` = nqx，`LIFE_0000000035` = ex（另有 29 = nMx、32 = ndx、33 = nLx、34 = Tx 没下）。数据行的 `Date` 字段有 2024-09-09、2026-10-01、2026-10-02 三种，大部分是 2026 年 10 月更新的。没有用到 xmart-api-public.who.int。
- 口径：时期简略生命表，19 个年龄组（<1、1–4、5–9 … 80–84、85+），2000–2023 年，男、女、合计。最新年份是 2023 年。
- 许可（重要）：WHO 数据集条款（https://www.who.int/about/policies/publishing/data-policy/terms-and-conditions ）原文：WHO 授予的使用权限于「for public health purposes」；「you may minimally alter or adapt figures and tables in the Datasets to match the style of your publication. Any other alteration or modification of the Datasets (including abbreviations, additions, or deletions) may be made only with the prior written authorization of WHO」；不得用于推广商业企业。署名格式要求「WHO, title of dataset, year, date of access」。**一个娱乐性质的排名网站是否算「公共卫生用途」说不准，而且把 GHO 数据裁剪后放进开源仓库可能算「deletions」。建议网页只用 WPP，WHO 数据只当核对用，要不要留在仓库里请你定。**

### 国家统计局：分省年末常住人口、平均预期寿命

- 来源：国家数据（data.stats.gov.cn）2025 年改版后的新站，分省年度数据 > 人口。旧的 `easyquery.htm` 接口返回 403（WAF 拦截 UrlACL）。
- 年末常住人口：2016–2025 年 31 个省区市全有，单位万人。**2025 年 31 省合计 140289 万，全国年末总人口 140489 万，差 200 万是现役军人等不分省的人口**（全国数在「年度数据 > 人口 > 总人口」，同一接口取得）。
- 平均预期寿命：只有普查年份 1990、2000、2010、2020 有值，分合计、男、女。1990 年没有重庆。2020 年就是七普的分省预期寿命。
- 许可：国家统计局网站《服务条款》（https://www.stats.gov.cn/wzgl/202302/t20230217_1912857.html ）写「用户可以在本网站下载和使用国家统计局发布的统计数据」，转载引用要「在显著位置注明转自（或引自）国家统计局网站」并标明网址，「不得对本网内容原意进行曲解、修改」，且不得「擅自同意他人继续转载、引用本网内容」。所以网页要写明出处；仓库若整体挂开源许可证，最好在许可证里把这些数据排除在外、写明各自的来源条款。

### 七普分省年龄结构（成人占比）

- 来源：《中国人口普查年鉴-2020》表 1-5、3-1、3-3（xls 原件在 `census-2020/`）。
- 口径：2020-11-01 零时，31 个省区市常住人口，合计 1409778724 人，不含现役军人。
- 普查年鉴没有分省单岁表，15–19 岁是一个组，所以分省 18 岁以上人数是估算：0–17 岁 = 0–14 岁（表 1-5 四个组相加，精确）+ 该省 15–19 岁人数 × 全国 15–17 岁占 15–19 岁的比例（表 3-1，合计 0.6091，男 0.6100，女 0.6080）。大学多的省份 18–19 岁偏多，这种拆法会让这些省的成人数略偏低。全国这一行是精确值（全国单岁数据现成）。
- `china_province_population.json` 里的 `adult18plus_2025_est_10k` = 2025 年末常住人口 × 2020 年成人占比，是粗估。全国层面 0–14 岁占比从 2020 年的 17.97%（七普表 3-2）降到 2025 年 11 月的 15.25%（下面的 1% 抽样调查公报），成人占比五年里涨了约两个百分点，各省大致同向。WPP 的中国 18 岁以上占比 2025 年年中是 80.919%，七普估算的全国 2020 年值是 78.886%，可以拿来对照。

### 顺带查到但没做成数据文件的

- 《2025 年全国 1% 人口抽样调查主要数据公报》（国家统计局 2026-05-22，https://www.stats.gov.cn/sj/zxfb/202605/t20260522_1963788.html ）：2025-11-01 零时全国人口 140545 万人；0—14 岁 21436 万人，占 15.25%；60 岁及以上 32122 万人，占 22.86%；注释 [5]「0—15岁人口为23179万人」。只有全国数，没有分省，也没有 18 岁分界。
- 各省也发了自己的 1% 抽样调查公报，比如广东（http://stats.gd.gov.cn/tjgb/content/post_4919997.html ，附件 PDF）：「全省常住人口为 12846 万人」「0-14 岁人口为 2191 万人，占 17.06％」。31 个省逐个收能把成人占比更新到 2025 年，但口径仍是 0–14 / 15–59 / 60+，拆 18 岁还是要估算，这次没做。

## 四、国家统计局新接口的用法（以后更新用）

```
POST https://data.stats.gov.cn/dg/website/publicrelease/web/external/stream/esData
Content-Type: application/json
Referer: https://data.stats.gov.cn/dg/website/page.html

{"cid":"755d5f6efbcf41a6a411ad819aa93c17",
 "indicatorIds":["4810ad6e9ddc41fc804a66134afe587f"],
 "daCatalogId":"",
 "das":[{"text":"广东省","value":"440000000000"}],
 "showType":"1",
 "dts":["2016YY-2025YY"],
 "rootId":"c4d82af16c3d4f0cb4f09d4af7d5888e"}
```

- 一次只能查一个地区（`das` 放多个只返回第一个），所以逐省循环。地区代码在 `nbs/nbs_region_list.json`。
- 指标目录：`GET .../web/external/new/queryIndexTreeAsync?pid=<父节点>&code=6`（6 = 分省年度，3 = 全国年度），指标列表 `GET .../web/external/new/queryIndicatorsByCid?cid=<目录>&dt=2016-2025&name=`。
- 本次用到的 id：分省「总人口」目录 `755d5f6e...`，年末常住人口 `4810ad6e...`；分省「人口平均预期寿命」目录 `96c74b9bdfcf480192ff566bffc50bb0`，指标 `292f0860a4c944bfab80e61eae661059`（合计）、`70551bf07b3346b4a6e6c6406c02c0d5`（男）、`e8be2f4b486648c08dfda43de4deecef`（女）；全国「总人口」目录 `6331ad868e8b4f55b8e9b6e765609ce1`，`rootId` 用 `884c062607104a91967b22742537f44f`，地区填 `{"text":"全国","value":"000000000000"}`。
- 国内站，直连，不要走代理。

## 五、抽查过的数字

| 数字 | 值 | 位置 |
|---|---|---|
| 中国男性 lx(60)，WPP 2023 | 88266.434 | `un-wpp/WPP2024_Life_Table_Complete_Medium_Male_1950-2023_WORLD_CHN.csv` 第 14909 行（LocID 156，Time 2023，AgeGrpStart 60），同行 ex = 19.2891 |
| 中国男性 lx(60)，WPP 2026 预测 | 89040.338 | `un-wpp/WPP2024_Life_Table_Complete_Medium_Male_2024-2030_WORLD_CHN.csv` 第 971 行 |
| 中国男性 lx(60)，WHO 2023 | 87237.79 | `who-gho/gho_life_tables_CHN_GLOBAL_2000-2023.csv` 第 4100 行（LIFE_0000000031，SEX_MLE，AGEGROUP_YEARS60-64） |
| 中国出生时预期寿命，WPP 2023 / WHO 2023 | 77.9529 / 77.93 | 两家 2023 年很接近，而且都比前一年低：WPP 2022 年 78.2021，WHO 2022 年 78.23。WHO 2019–2021 年比 WPP 高 0.4–0.6 岁 |
| 世界出生时预期寿命 2023，WPP / WHO | 73.1694 / 73.31 | |
| 1966 年出生的中国男性活到 2026 年 60 岁的比例 | 0.733113 | `un_wpp_cohort_survival_to_2026.json`；同年女性 0.795203，世界男性 0.660887。时期表 lx(60)/100000 = 0.89，差别来自 1960 年代的高婴幼儿死亡率 |
| 队列算法手算核对 | 2025 年出生的中国男性活到 1 岁：1 − (0.00658835 + 0.00585328)/2 = 0.993779 | 两个 qx 取自 `..._Male_2024-2030_WORLD_CHN.csv` 的 2025、2026 年 0 岁行，和 JSON 里的值一致 |
| 世界年中人口 2026 | 8300678.395 千人 | `un-wpp/WPP2024_TotalPopulationBySex_WORLD_CHN.csv` 第 78 行 |
| 中国年中人口 2026（不含港澳台） | 1412914.089 千人 | 同文件第 229 行 |
| 世界 / 中国 18 岁及以上，2026 年中 | 5897127002 人（71.044%）/ 1151228544 人（81.479%） | `un_wpp_population_world_china.json`，由单岁人口相加 |
| 2025 年末广东常住人口 | 12859 万人 | `nbs/nbs_fsnd_year_end_population_2016-2025.json`；北京 2180，西藏 374 |
| 2025 年末全国总人口 / 31 省合计 | 140489 万 / 140289 万 | 全国数在 `nbs/nbs_national_year_end_population_2020-2025.json` |
| 2020 年分省预期寿命 | 上海 82.55，北京 82.49，广东 79.31，西藏 72.19 | `china_province_life_expectancy.json` |
| 七普全国 0–14 岁 | 253383938 人 | 表 1-5 四个组相加，等于表 3-2 的 0-14 岁原值 |
| 七普全国 18 岁以上占比 | 78.886%（北京 86.40%） | `china_census2020_province_adult_share.json` |

## 六、拿不到的和要注意的

1. **WPP 和国家统计局的中国人口差一千多万**：WPP 2025 年中 1416096.094 千人（约 141610 万，不含港澳台），国家统计局 2025 年末 140489 万。WPP 是联合国自己的估计，不照搬官方数。网页「全国」用哪个要选定一个，别混用。
2. **「本省」没有队列存活率**：分省只有 2020 年时期预期寿命，没有分省生命表。`census-2020/A0601.xls`（分省分年龄死亡人口）加表 1-5 可以自己算 2020 年分省时期表，这次没做。
3. **WHO 是时期表、年龄分组粗**，而且有许可限制（见第三节），不建议直接给网页用。
4. **1 月 1 日口径的 WPP 单岁人口未取得**（下载太慢放弃）。
5. **分省成人占比是 2020 年的估算值**，见第三节；分省 2025 年的年龄结构要逐个收各省 1% 抽样调查公报，未做。
6. **队列存活率是用时期表拼的**，1950 年以前出生的人有一段只能用 1950 年的死亡率代替，偏高；2024 年以后用的是预测值。
7. 国家统计局旧接口 `data.stats.gov.cn/easyquery.htm` 已不可用（403），新站是前端渲染的，用第四节的接口。
