# 各国收入、财富分布和队列存活率（国际版数据）

取得日期：2026-12-02。本目录只放整理好的数据，原始文件太大没有进仓库，重跑办法见第五节。

| 文件 | 内容 | 大小 |
|---|---|---|
| `wid-countries.json` | 216 个国家和地区的税前国民收入（`pretax`，网页用这个）、税后国民收入（`income`）、净财富分位门槛（各 127 个分位），本币对美元的购买力平价和市场汇率，20 岁以上人口数，WID 数据质量评分 | 约 1.22 MB（1277337 字节） |
| `wpp-countries.json` | 237 个国家和地区，1926–2008 年每个出生年的人活到 2026 年的比例（男、女、合计），2026 年 18–100 岁的剩余预期寿命（男、女、合计） | 约 700 KB |

两个文件开头都有 `_说明`，字段含义以那里为准。键都是 ISO 3166-1 alpha-3。

## 一、WID 各国分布（`wid-countries.json`）

### 来源和取法

- 文件：<https://wid.world/bulk_download/wid_all_data.zip>（819884358 字节，Last-Modified 2026-11-24 15:32:37 GMT）。
- 没有下整个 zip：先用 HTTP Range 读 zip 末尾的目录，再逐个 Range 取 242 个两字母代码对应的 `WID_data_XX.csv` 和 `WID_metadata_XX.csv` 成员，边下边解压，每个成员解压后的 CRC32 和长度都与 zip 目录核对一致。这些成员压缩后共约 678 MB；本次中途改了一次要留的变量、重下了一半，实际下载约 1 GB。
- WID 有给 R/Stata 包用的按变量取数的接口，但没有公开文档，所以没用。
- 解压后只留下面这些变量的行，存在本机临时目录，没有进仓库：`tdiinc992j`、`tcainc992j`、`tptinc992j`、`thweal992j`、`xlcusp999i`、`xlcusx999i`、`npopul992i`、`inyixx999i`。过滤后的文件第一列是原 CSV 里的行号，下面抽查写的行号就是它。

### 许可

和 `data/raw/income-wealth/README.md`「许可」一节相同：WID 官网上没找到明确的数据许可声明；Our World in Data 转载时把 WID 记为 CC BY 4.0，那是第三方的记录。网页署名「数据来源：World Inequality Database (WID.world)」并链到 wid.world。要确证可以发邮件问 info@wid.world。

### 口径

- 变量、分位、门槛的定义和现有中国数据（`data/raw/income-wealth/wid-thresholds.json`）完全相同：992 = 20 岁以上成年人，j = 夫妻平分；127 个广义分位 p0..p99、p99.1..p99.9、p99.91..p99.99、p99.991..p99.999；门槛值 = 进入「前 (100-X)%」所需的最低值。分位取自批量文件里 `pXpY` 形式的行（如 `p50p51`），只取 127 个相邻分位那一组，不用 `p90p100` 这类组分位。
- 三组门槛：
  - `pretax`：`tptinc992j`，**税前国民收入**（pre-tax national income）。网页让用户填「税前年收入」，和这一组比。国民收入口径把企业留存利润、自有住房虚拟租金等也分摊到个人，养老金按领取算，比工资条上的税前工资宽。
  - `income`：`tdiinc992j`，**税后国民收入（含政府公共支出分摊）**，见下面「重要」一节。
  - `wealth`：`thweal992j`，个人净财富（非金融资产 + 金融资产 − 负债）。
- 年份：每个变量取 127 个分位齐全的最新年份。结果所有 216 个国家的 `tptinc992j` 都是 2025 年，`tdiinc992j` 和 `thweal992j` 都是 2024 年。
- 金额：各国本币，WID 最新价格年的不变价。逐国核了价格指数 `inyixx999i`，216 国全部在 2025 年等于 1，所以 2024 年的门槛已按 2025 年物价表示。
- 换算：`ppp` 是 2025 年 `xlcusp999i`（本币每 1 购买力平价美元），`mer` 是 2025 年 `xlcusx999i`（本币每 1 美元，市场汇率）。216 国都有。
- 成年人数：`npopul992i` 的最新年份，216 国都是 2025 年。
- 币种：取 WID 元数据的 `unit` 字段。荷兰加勒比区（BES）、根西（GGY）、泽西（JEY）三个的 `unit` 是空的，按常识补成 USD、GBP、GBP，`currency_note` 里写了「补」和依据：这三个地区在 WID 里的 2025 年市场汇率，BES 是 1，GGY、JEY 和英国 GB 完全相同。
- 数值保留 5 位有效数字。

### 重要：`tdiinc992j` 是税后国民收入（含政府公共支出分摊），不是「税后可支配收入」

WID 的 `diinc` 是 **post-tax national income，税后国民收入（含政府公共支出分摊）**，等于税后可支配收入再加上政府的实物转移和公共支出（教育、医疗等按规则分摊到个人）。真正的税后可支配收入是 `cainc`。因为这个口径和用户心里的「到手收入」差得远，网页改为让用户填税前年收入、和 `pretax`（`tptinc992j`）比；`income` 留在文件里备查。

- WID codes-dictionary 页（<https://wid.world/codes-dictionary/>）原文：「diinc (=) post-tax national income」「cainc (=) post-tax disposable income」。
- 元数据 `WID_metadata_US.csv`、`WID_metadata_CN.csv` 里 `tdiinc992j` 的 shortname 是「Post-tax national income」，technicaldes 是「[Post-tax national income]=[Post-tax disposable income]+[Public spending]」。

现有的 `data/raw/income-wealth/README.md` 和 `wid-thresholds.json` 的 `_说明` 把 `tdiinc992j` 写成了「税后可支配收入」，是标错了（那两处由维护者另改）。`tcainc992j`（真正的税后可支配收入）放在 `cainc` 字段备用：只有 64 个国家有，主要是欧洲和拉丁美洲，**中国、美国、日本、印度都没有**，其余国家记 null。

### 覆盖

- **216 个国家和地区**，三组门槛都齐：`tptinc992j` 全部是 2025 年，`tdiinc992j` 和 `thweal992j` 全部是 2024 年。**没有缺税前收入的，没有缺 2025 年的，没有缺税后收入或财富的。** 三组门槛都逐个查过单调不减。
- 港澳台在 WID 里是单独的代码（HK、MO、TW），这里照收为 HKG、MAC、TWN；中国 CHN 不含港澳台。网页怎么展示要自己定。
- ISO2→ISO3：先按 `data/raw/worldbank/countries.json` 的 `iso2Code`→`id`；世界银行表里没有的 6 个按 WPP 2024 文件里的 `ISO2_code`→`ISO3_code` 对：AI→AIA（安圭拉）、BQ→BES（荷兰加勒比区）、GG→GGY（根西）、JE→JEY（泽西）、MS→MSR（蒙特塞拉特）、TW→TWN（台湾）。科索沃在 WID 里有 KS、XK 两个代码，数据在 KS 下，按世界银行的 XK 对成 XKX；XK 那份没有数据。
- 没收的两字母代码：
  - 已不存在或不是今天的国家（9 个）：CS 捷克斯洛伐克、DD 民主德国、SU 苏联、YU 南斯拉夫、XC 前捷克斯洛伐克、XE 前埃塞俄比亚（含厄立特里亚）、AN 荷属安的列斯、XI 海峡群岛（根西 + 泽西的合计）、ZZ 桑给巴尔（坦桑尼亚的一部分）。
  - 收入、财富两个变量都没有（17 个）：AS 美属萨摩亚、BL 圣巴泰勒米、CK 库克群岛、EH 西撒哈拉、FK 福克兰群岛、FO 法罗群岛、GU 关岛、MF 法属圣马丁、MP 北马里亚纳群岛、NU 纽埃、PM 圣皮埃尔和密克隆、SH 圣赫勒拿、TK 托克劳、VA 梵蒂冈、VI 美属维尔京群岛、WF 瓦利斯和富图纳、XK 科索沃（见上）。
  - WID 的地区汇总（`XX-PPP`、`XX-MER`）和次国家单位（`CN-UR`、`US-CA`、`DE-BY` 之类）都带「-」，一律没收。

### 数据质量（必须知道）

`quality` 字段：`pretax_p50`、`income_p50`、`wealth_p50` 是所用年份 p50 那一行 `data_quality` 列的值（0~5 分，含义见 <https://wid.world/data-quality/>）；`pretax_avg`、`income_avg`、`wealth_avg` 是元数据里的 `avg_quality`；`pretax_lastScored`、`income_lastScored`、`wealth_lastScored` 是 p50 那一行评分大于 0 的最近年份。

- **税前收入 2025 年 p50 的评分**（网页主用这一组）：
  - 5 分（1 个）：USA
  - 3 分（2 个）：IRL TUR
  - 2 分（3 个）：AUS CAN NZL
  - 1 分（150 个，沿用最近一次观测外推，中国、日本、印度、德国、英国都在这档）
  - 0 分（60 个，没有本国数据，参照别国推的，名单和下面税后收入 0 分的 60 个完全相同）
  - 美国税前收入 p0、p1 门槛是负数（−5459.3、−1596.6 美元），其余 215 国税前门槛没有负数。

- **财富：216 国 2024 年全是 0 分。** 只有 37 国更早的年份有过大于 0 的评分（最近的是美国、印度 2022 年，多数停在 2012–2019 年），**其余 179 国从来没有本国的财富分布数据**，整条序列都是 WID 参照别国推出来的。
- 税后国民收入 2024 年 p50 的评分：
  - 5 分（3 个）：AUS NZL USA
  - 4 分（8 个）：BRA CHL DNK EST FRA ITA NOR SVN
  - 3 分（32 个）：ARG BGR COL COM CRI CYP CZE DEU DOM ECU ESP FIN GRC HRV HUN IRL IRN LTU LUX LVA MEX MLT NLD PER POL ROU SLV SRB SVK SWE TUR URY
  - 2 分（2 个）：CAN TWN
  - 1 分（111 个，沿用最近一次观测外推，中国、日本、印度、英国都在这档）
  - 0 分（60 个，没有本国数据，参照别国推的）：ABW AIA AND ATG BES BHS BLZ BMU BOL BRB CUB CUW CYM DMA ERI FJI FSM GGY GIB GRD GRL GTM GUY HND HTI IMN JAM JEY KIR KNA LBY LCA LIE MAC MCO MHL MSR NCL NIC NRU PAN PLW PRI PRK PRY PYF SLB SMR SOM SUR SXM TCA TON TTO TUV VCT VEN VGB VUT WSM
- 216 国中 214 国财富 p0 门槛是负数（负债大于资产），网页要能处理负值输入。
- 31 个小国小岛的 20 岁以上人口不到 10 万（如 TUV、NRU、MCO），分位门槛的意义有限。

## 二、WPP 各国队列存活和剩余寿命（`wpp-countries.json`）

### 来源

- UN DESA Population Division, *World Population Prospects 2024*，单岁完整生命表，中方案：`WPP2024_Life_Table_Complete_Medium_{Male,Female,Both}_{1950-2023,2024-2100}.csv.gz`，目录 `https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/CSV_FILES/`，下载页 <https://population.un.org/wpp/downloads?folder=Standard%20Projections&group=CSV%20format>。
- 6 个文件共 1209715373 字节，Last-Modified 都是 2024-12-13，每个都用服务器给的 Content-MD5 核对一致。
- 许可：CC BY 3.0 IGO。下载页页底原文「Copyright © 2024 by United Nations, made available under a Creative Commons license CC BY 3.0 IGO: http://creativecommons.org/licenses/by/3.0/igo/」（今天在渲染后的下载页上核过）。引用格式「United Nations, Department of Economic and Social Affairs, Population Division (2024). World Population Prospects 2024, Online Edition.」

### 口径和算法

- 收了文件里所有有 `ISO3_code` 的地点，共 237 个，全是 `LocTypeName = Country/Area`，每个都有 1950–2027 年 0–100+ 岁三种性别的完整行，没有缺行。中国 CHN 不含港澳台，HKG、MAC、TWN 单列。
- `surv`：算法和 `data/raw/life-population/scripts/wpp_clean.py` 完全相同。出生在 b 年的人，2026 年满 x = 2026 − b 岁，存活率 = Π_{a=0}^{x−1} [1 − (qx(a, b+a) + qx(a, b+a+1)) / 2]。一岁区间跨两个日历年，取两年 qx 的平均；1950 年以前的年份用 1950 年的 qx 代替，所以 1950 年以前出生的队列偏高；2024 年以后用中方案预测，最远用到 2027 年。不扣迁移。出生年 1926–2008，共 83 个，4 位小数。
- `ex2026`：2026 年时期生命表（中方案预测）的 ex，18–100 岁，共 83 个，1 位小数，100 是 100 岁以上开口组。

### 和 WID 的对照

WID 的 216 国全在 WPP 里。WPP 多出 21 个（这些在 WID 里没有收入财富数据或不单列）：ASM BLM COK ESH FLK FRO GLP GUF GUM MAF MNP MTQ MYT NIU REU SHN SPM TKL VAT VIR WLF。其中瓜德罗普、法属圭亚那、马提尼克、马约特、留尼汪在 WID 里没有单独代码，算在法国里。

## 三、和现有中国数据的一致性核对

| 核对项 | 本次重算 | 现有数据 | 结果 |
|---|---|---|---|
| 中国 `tptinc992j` 2025 年 p50（`pretax`） | 65001（`WID_data_CN.csv` 第 568830 行 `CN;tptinc992j;p50p51;2025;65001;992;j;1`） | `wid-thresholds.json` 65001 | 一致 |
| 中国 `tptinc992j` 2025 年全部 127 个门槛 | 逐个比 | `wid-thresholds.json` 的值取 5 位有效数字后 | 127 个全部相同；p90 190371.1（第 574258 行）、p99 629488.4（第 578447 行）也和那边 README 的抽查一致 |
| 中国 `tdiinc992j` 2024 年 p50 | 65134.4（`WID_data_CN.csv` 第 475388 行 `CN;tdiinc992j;p50p51;2024;65134.4;992;j;1`） | `wid-thresholds.json` 65134.4 | 一致。JSON 里按 5 位有效数字存为 65134 |
| 中国 `tdiinc992j`、`thweal992j` 2024 年全部 127 个门槛 | 逐个比 | `wid-thresholds.json` 的值取 5 位有效数字后 | 127 + 127 个全部相同 |
| 中国 2025 年 PPP、市场汇率 | 3.395627975463867（第 264553 行）、7.164100170135498（第 264779 行） | README 写的行号和值相同 | 一致 |
| 中国男性 1990 年出生队列活到 2026 年 | 0.9186270048…（JSON 存 0.9186） | `un_wpp_cohort_survival_to_2026.json` 0.918627 | 一致 |
| 中国男性 1966 年出生队列 | 0.7331129… | 0.733113 | 一致 |

## 四、抽查

WID 行号指解压后的 `WID_data_XX.csv`，第 1 行是表头。WPP 行号指解压后的 `..._2024-2100.csv`，第 1 行是表头，男、女、合计三个文件同一地点同一年龄的行号相同。

| 数字 | 值 | 位置 |
|---|---|---|
| 美国 `tptinc992j` 2025 p50 / p90 / p99 | 51872.6 / 177860.2 / 594975.3 美元，评分 5 | `WID_data_US.csv` 第 1179493、1189877、284907 行（p99 那一行在文件前部，WID 的行不是按分位排的） |
| 日本 `tptinc992j` 2025 p50 / p90 | 3914928.1 / 7055973.2 日元 | `WID_data_JP.csv` 第 741482、754688 行 |
| 印度 `tptinc992j` 2025 p50 / p99 | 143766.7 / 3086397.6 卢比 | `WID_data_IN.csv` 第 696183、712167 行 |
| 德国 `tptinc992j` 2025 p50 / p90 | 39871.6 / 98239 欧元 | `WID_data_DE.csv` 第 782303、793711 行 |
| 美国 `tdiinc992j` 2024 p50 / p90 / p99 | 67610.3 / 159682.9 / 474061.5 美元，评分 5 | `WID_data_US.csv` 第 973423、975215、978015 行 |
| 美国 `thweal992j` 2024 p50 | 88338.9 美元，评分 0（2022 年还是 4 分） | 同文件第 1070759 行 |
| 美国成年人 2025 | 265065969 人 | 同文件第 481284 行 |
| 日本 `tdiinc992j` 2024 p50 | 4284552.7 日元 | `WID_data_JP.csv` 第 634600 行 |
| 日本 `thweal992j` 2024 p50 | 11123214.1 日元 | 同文件第 678505 行 |
| 日本 2025 PPP / 市场汇率 | 94.21295166015625 / 143.8081359863281 日元每美元 | 同文件第 203401、203627 行 |
| 印度 `tdiinc992j` 2024 p50 / p99 | 140887 / 2396590.4 卢比 | `WID_data_IN.csv` 第 561810、569145 行 |
| 印度 2025 PPP / 市场汇率 | 20.31497192382813 / 85.70404815673828 | 同文件第 332727、251595 行 |
| 德国 `tdiinc992j` 2024 p50 | 45231.1 欧元，评分 3 | `WID_data_DE.csv` 第 669700 行 |
| 德国 `thweal992j` 2024 p50 | 119954.3 欧元 | 同文件第 713071 行 |
| 美国男性 2026 年 60 岁 ex | 22.6249（JSON 22.6） | `WPP2024_Life_Table_Complete_Medium_Male_2024-2100.csv` 第 4090966 行（合计 24.12，女 25.5489） |
| 日本女性 2026 年 18 岁 ex | 70.4305（JSON 70.4） | `..._Female_2024-2100.csv` 第 2854381 行 |
| 印度合计 2026 年 60 岁 ex | 19.4889（JSON 19.5） | `..._Both_2024-2100.csv` 第 2908862 行 |
| 德国男性 2026 年 60 岁 ex | 22.5355（JSON 22.5） | `..._Male_2024-2100.csv` 第 3577684 行 |
| 1990 年出生活到 2026 年（男） | 美国 0.9549，日本 0.9816，德国 0.9789，印度 0.8401 | `wpp-countries.json`，由生命表 qx 连乘算出 |

## 五、怎么重跑

脚本在 `tools/fetch-countries/`，只用 Python 3 标准库。下载来的文件放本机临时目录（下面用 `%TMP_DIR%` 代替），别放进仓库。

```
# 1. WID：Range 取各国成员，约 680 MB，走代理
set HTTPS_PROXY=http://127.0.0.1:7890
python -I -X utf8 tools/fetch-countries/fetch_wid.py %TMP_DIR%\wid-countries

# 2. WPP：6 个 .csv.gz，约 1.2 GB。population.un.org 单连接很慢，脚本分段并发下；
#    嫌慢可以同时再开一个走代理、倒着下的进程，两个进程互不冲突
python -I -X utf8 tools/fetch-countries/fetch_wpp.py %TMP_DIR%\wpp-countries
python -I -X utf8 tools/fetch-countries/fetch_wpp.py %TMP_DIR%\wpp-countries --proxy http://127.0.0.1:7890 --reverse

# 3. 生成两个 JSON（第三个参数给 WPP 文件，用来补世界银行表里没有的 ISO3）
python -I -X utf8 tools/fetch-countries/build_wid.py %TMP_DIR%\wid-countries . %TMP_DIR%\wpp-countries\WPP2024_Life_Table_Complete_Medium_Both_1950-2023.csv.gz
python -I -X utf8 tools/fetch-countries/build_wpp.py %TMP_DIR%\wpp-countries .
```

- 两个下载脚本都能断点续传：已完成的成员或分段会跳过，中途失败直接重跑。
- `build_wid.py` 会在屏幕上列出跳过的代码、补了币种的国家、以及中国、美国、日本、印度、德国的抽查值和原 CSV 行号；`build_wpp.py` 列出中国、美国、日本、印度、德国 1990、1966 年队列和 18、60 岁 ex 的原始值。
- Python 用 `-I` 时环境变量 `PYTHONIOENCODING` 不生效，中文输出要靠 `-X utf8`。

## 六、未取得和要注意的

1. WID 的明确许可声明：未取得，同 `data/raw/income-wealth/README.md`。
2. 17 个地区 WID 没有收入、财富数据，见第一节；WPP 有其中 16 个的生命表。
3. `tcainc992j`（真正的税后可支配收入）只有 64 国有。
4. 财富分布绝大多数国家是推出来的（见「数据质量」），网页上最好提示。
5. 队列存活率是用时期表拼的，1950 年以前出生的队列偏高，2024 年以后是预测值，同中国数据。
6. 存活率保留 4 位小数，有些国家 1920 年代出生的队列会显示成 0（实际不到万分之一），网页别拿它做除数。
