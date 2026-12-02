# 地图底图与富豪榜：来源、许可与合规评估

取数日期：2026-12-02。本目录只放地图底图和富豪榜两类原始数据。数字和名字都从原始页面或其数据接口读出，没有凭记忆填写。

## 一、文件清单

网站最后没有用真地图（改用方块示意图和点阵地球），下表前三行和 `richlist.json`（含福布斯数据）都被 `.gitignore` 排除，不在仓库里，只是取数时的记录。仓库里实际有的是这份说明和 `hurun-2026.json`（网页用的富豪榜，由 `tools/hurun-*.mjs` 生成）。

| 文件 | 大小（字节） | 内容 | 来源 |
|---|---|---|---|
| `world_ne10m_chn-pov_simplified5pct.geojson` | 595024 | 世界国家级（admin 0）边界，中国视角，246 个要素 | Natural Earth 10m 中国视角包，经 mapshaper 简化 |
| `ne50m_maritime_indicator_chn_south-china-sea-dashes.geojson` | 4375 | 南海断续线，9 段 | Natural Earth 50m「maritime indicators China supplement」 |
| `ne_10m_admin_0_countries_chn.README.html` / `.VERSION.txt` | 39383 / 7 | Natural Earth 原包附带的说明和版本号（5.1.1） | 同上原包 |
| `richlist.json` | 77972 | 富豪榜最小数据集，每条带 `source_url` 和 `retrieved` | Forbes、胡润官网 |

SHA256：

- `world_ne10m_chn-pov_simplified5pct.geojson`：`ca7334947854bbe48863d2c21dcf428ab7db7df6feae0d636052ad43b7168588`
- `ne50m_maritime_indicator_chn_south-china-sea-dashes.geojson`：`4e3b6ec53aa1686767d42e1d87d75b5bd9acfb93bc64159f27f1b9e0559539b1`
- `richlist.json`：`1f765fca0613c872d5f107a63ee44ef28259e4351c6b205720093488734a4d24`

**故意没放进来的**：

- Natural Earth 原始压缩包（4904124 字节，SHA256 `16e7589083527d01208b9f645fc8643c767170258e9d13b59d37bc5a1f6a8758`）。太大，只留转换结果，原址见下文。
- 阿里云 DataV 的中国分省 GeoJSON（582522 字节，SHA256 `99adfeded5223848bbe37a0a12f8023e11ee12161c7800521c27db42fdeac275`）。页面写明「仅供学习交流使用」，不适合放进公开仓库，理由见第二节第 2 条。
- Forbes、胡润的完整榜单原始 JSON。两家都没有开放数据许可，Forbes 条款明确禁止存入数据库和再分发，所以只留下网页要显示的那几十条。

## 二、地图底图

### 1. Natural Earth 中国视角（已下载，公有领域）

- **下载页**：https://www.naturalearthdata.com/blog/admin-0-countries-point-of-views/ 。页面列出 33 种视角，中国视角写作「Download countries (China POV) (4.68 MB) version 5.1.1」。
- **实际下载地址**：`https://naciscdn.org/naturalearth/10m/cultural/ne_10m_admin_0_countries_chn.zip`。页面上的链接是 `https://www.naturalearthdata.com/http//www.naturalearthdata.com/download/10m/cultural/ne_10m_admin_0_countries_chn.zip`，2026-12-02 实测返回 500，换成 naciscdn 的同名文件就能下。
- **只有 1:10m 有视角版**。1:110m 和 1:50m 的 admin 0 下载页只有默认版和 lakes 版。所以这里用 10m 原包，再用 mapshaper 0.6.121 简化：`-simplify 5% keep-shapes`，坐标保留 3 位小数，只留 `ADMIN, NAME, NAME_ZH, ISO_A2, ISO_A3, ADM0_A3, SOVEREIGNT, TYPE, CONTINENT` 这几个字段。
- **南海断续线**单独一个文件：`https://www.naturalearthdata.com/http//www.naturalearthdata.com/download/50m/cultural/ne_50m_admin_0_boundary_lines_maritime_indicator_chn.zip`（下载页 https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-boundary-lines-2/ ，写作「maritime indicators China supplement」，版本 5.1.0）。本目录这份是从官方 GitHub 仓库 nvkelso/natural-earth-vector 的 `50m_cultural/` 取的同名 shapefile 转成的。

**许可原文**（https://www.naturalearthdata.com/about/terms-of-use/ ）：

> All versions of Natural Earth raster + vector map data found on this website are in the public domain. You may use the maps in any manner, including modifying the content and design, electronic dissemination, and offset printing. … No permission is needed to use Natural Earth. Crediting the authors is unnecessary.

**用点落区检查画法**（下表是 10m 原始数据的结果。简化后的文件复查了台北、藏南、阿克赛钦，结果相同；香港、澳门面积小，简化后原检查点会落到海里，换内陆点能落进 HKG）：

| 检查点 | 落在哪个要素 |
|---|---|
| 台北、台中 | CHN（中华人民共和国）。数据里没有单独的 TWN 要素，台湾并在中国的多边形里 |
| 达旺、伊塔那加（藏南） | CHN |
| 阿克赛钦两个点、沙克斯甘 | CHN |
| 香港、澳门 | 各自单独一个要素（HKG、MAC），`SOVEREIGNT` 字段为 China |
| 西沙永兴岛 | CHN |
| 黄岩岛 | 单独一个要素 `Scarborough Reef`，`TYPE` 为 Indeterminate，没有并进中国 |
| 钓鱼岛 | 不在任何要素里，10m 数据没有画这个岛 |
| 南沙 | 中国多边形里有十几个小岛，最南到北纬 9.68 度 |
| 克什米尔：斯利那加、列城、锡亚琴 | IND；穆扎法拉巴德、吉尔吉特：PAK |

**断续线**：国家边界文件里没有。另一个文件有 9 段，全在南海，最北一段在北纬 20.9 到 21.7 度（巴士海峡）。台湾以东那一段没有，对照下面 DataV 的数据，它有 10 段，多出的一段在东经 122.5 到 122.8 度、北纬 23.5 到 24.6 度。

### 2. 阿里云 DataV.GeoAtlas（下载过，不建议用于公开仓库）

- 地址：`https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json`，582522 字节，直连可下。
- 内容：35 个要素，是 31 个省级行政区加台湾省、香港、澳门，再加一个 `adcode` 为 `100000_JD` 的要素，它就是 10 段断续线。点落区检查：达旺、伊塔那加在西藏自治区，阿克赛钦和沙克斯甘在新疆，台北和钓鱼岛在台湾省。海南省有 133 个多边形，最南到北纬 3.82 度。
- **页面原文**（https://datav.aliyun.com/portal/school/atlas/area_selector ，无头 Chrome 渲染后读取）：「本页面数据来源于高德开放平台，该版本数据更新于2021.5，仅供学习交流使用。」数据版本显示为 `areas_v3`。
- 数据的上游是高德。高德开放平台服务协议（https://lbs.amap.com/pages/terms/ ）第 7.3 条写明：「未经高德事先书面同意，您不得为任何目的超出我们提供的授权范围使用本服务及相关内容，更不得对本服务及相关内容进行包括但不限于爬取、存储、缓存、下载、镜像、复制、截图、修改、改编、汇编……传播、出版、发行……等任何侵害高德……合法权利及相关权益的行为。」这份协议管的是高德开放平台的接口，DataV 页面本身没有另给再分发许可。
- **结论**：画法完整，但「仅供学习交流使用」加上数据停在 2021 年 5 月，放进公开仓库再分发没有许可依据。本目录不收这份文件。

### 3. 天地图「行政区划可视化」（推荐，但要手工下载）

- 地址：https://cloudcenter.tianditu.gov.cn/administrativeDivision 。从 http://lbs.tianditu.gov.cn/server/administrative2.html 的「天地图省市县行政区划可视化数据（点击下载）」进入。
- **页面原文**：「下载区域 省 市 县」「下载格式 GeoJSON」「注：1.数据更新时间：2026年10月 2.更新内容：局部数据更新 3.该数据仅供地图可视化使用」「审图号：GS（2024）0650号」。
- 下载要在网页上拖动滑块完成拼图验证，所以这次没有下。脚本绕过验证码不合适，请人工选「中国 / 省 / GeoJSON」下载后放到本目录，记下文件大小和 SHA256。文件大小、要素数、画法都还没核，下载后照上面的点落区方法核一遍。
- 天地图版权声明（https://www.tianditu.gov.cn/about/copyright ）原文：「转载或引用本网站所有内容须注明“转自（或引自）天地图”字样，并标明本网网址www.tianditu.gov.cn。」
- 天地图服务条款（https://www.tianditu.gov.cn/about/service ）第一条有一项：「不得利用“天地图”散布广告以及其它商业化的宣传。」本项目如果放广告，要先想清楚这一条。
- 另有行政区划 API（`api.tianditu.gov.cn/v2/administrative`），要申请 key，适合运行时调用，不适合把结果存进仓库。
- 天地图首页网页源码里的地图审图号是 GS（2026）4921号，这是它在线地图服务的审图号，和上面 GeoJSON 页面标的 GS（2024）0650号不是同一个。

### 4. 自然资源部标准地图服务（只有图片）

- 任务里给的 `bzdt.ch.mapplus.cn` 在本机解析不到域名。自然资源部官网首页（https://www.mnr.gov.cn/ ）现在链到 http://bzdt.ch.mnr.gov.cn/ 。
- 该站首页 meta 描述原文：「标准地图依据中国和世界各国国界线画法标准编制而成，可用于新闻宣传用图、书刊报纸插图、广告展示背景图、工艺品设计底图等，也可作为编制公开版地图的参考底图。社会公众可以免费浏览、下载标准地图，直接使用标准地图时需要标注审图号。」
- 下载格式只有 JPG 和 EPS（下载弹窗原文「请选择一种下载格式 JPG格式 EPS格式」），没有矢量 GeoJSON，做不了「点国家出数据」的交互，只能当静态底图。

### 5. GitHub 上常见的开源中国地图

- 常见的 china.json 多数来自 ECharts 早年附带的地图或 DataV，一般不带许可证。这次没有逐个仓库核对。
- ECharts 在 5.0 版删掉了 `map` 目录（GitHub API 实测：4.9.0 标签下有 `map/js`、`map/json`，master 下 404）。维护者在 apache/echarts#15119（2021-06-10）回答：「We don't recommend using these map data anymore because they may have issues.」

### 6.《地图管理条例》和《地图审核管理规定》怎么管

《地图管理条例》（国务院令第 664 号，2016-01-01 施行，全文 https://www.gov.cn/zhengce/zhengceku/2015-12/14/content_10403.htm ）。国家法律法规数据库的检索接口 2026-12-02 返回它的效力状态为 3（有效）。相关条款原文：

- 第二条：「在中华人民共和国境内从事向社会公开的地图的编制、审核、出版和互联网地图服务以及监督检查活动，应当遵守本条例。」
- 第八条第二款：地图上不得表示「（一）危害国家统一、主权和领土完整的」等内容。
- 第九条第二款：「编制涉及中华人民共和国国界的世界地图、全国地图，应当完整表示中华人民共和国疆域。」
- 第十五条：「国家实行地图审核制度。向社会公开的地图，应当报送有审核权的测绘地理信息行政主管部门审核。但是，景区图、街区图、地铁线路图等内容简单的地图除外。地图审核不得收取费用。」
- 第十六条第一款：「展示或者登载不属于出版物的地图的，由展示者或者登载者送审」。
- 第十七条：全国地图、世界地图由国务院测绘地理信息行政主管部门审核。
- 第二十二条：「经审核批准的地图，应当在地图或者附着地图图形的产品的适当位置显著标注审图号。」
- 第四十九条：「应当送审而未送审的，责令改正，给予警告，没收违法地图或者附着地图图形的产品，可以处10万元以下的罚款」。

《地图审核管理规定》（原国土资源部令第 77 号，2018-01-01 施行，全文 http://www.gov.cn/gongbao/content/2018/content_5271747.htm ）。这次只核了 2018 年公报版，之后有没有修正没有核。

- 第六条：「下列地图不需要审核：（一）直接使用测绘地理信息主管部门提供的具有审图号的公益性地图；（二）景区地图、街区地图、公共交通线路图等内容简单的地图；（三）法律法规明确应予公开且不涉及国界、边界、历史疆界、行政区域界线或者范围的地图。」
- 第十条第二款：「使用示意性世界地图、中国地图和地方地图」「利用测绘地理信息主管部门具有审图号的公益性地图且未对国界、行政区域界线或者范围、重要地理信息数据等进行编辑调整」这两种情形，可以不提供测绘资质证书。**它免的只是资质证书，不是审核本身**，所以标「示意图」不等于不用送审。

### 7. 合规判断和推荐方案

1. **世界地图**：任何画出国界的世界地图都属于第十七条要审核的「世界地图」。Natural Earth 中国视角的台湾、藏南、阿克赛钦画法和中国口径一致，但它不是按「中国国界线画法标准样图」做的，也没有审图号。已知差异：钓鱼岛没画，黄岩岛单列，断续线缺台湾以东一段。公开展示有被认定「应当送审而未送审」的风险。
2. **中国分省地图**：分省图的外轮廓就是国界，绕不开第九条「完整表示中华人民共和国疆域」，也属于第十七条的全国地图。「只画分省、不画国界」这个办法不成立。
3. **推荐**：
   - 中国分省图用天地图「行政区划可视化」的 GeoJSON。它是自然资源部系统发布的公益性数据，标了审图号 GS（2024）0650号，用途写的就是「仅供地图可视化使用」。使用时几何不简化、不改边界，图上显著标注「审图号：GS（2024）0650号」和「数据来源：天地图 www.tianditu.gov.cn」，南海诸岛和断续线照原数据画出。
   - 但要知道：把它重新着色做成分级统计图，算不算第六条的「直接使用」，条文没说清。这是本方案剩下的主要风险，要稳妥就向自然资源部地图技术审查中心咨询，或者把成品送审（第十五条写明审核不收费）。
   - 世界层面不画国界多边形。点国家的交互改用国家列表或网格、按经纬度放的圆点，或者用标准地图服务的 JPG 原图当静态背景、上面叠可点的圆点，背景图本身不改，并标它自带的审图号。Natural Earth 文件留作开发和内部对照用。如果一定要画世界国界，就以本目录的中国视角文件为底，补上断续线，整图送审。
4. **网站放在 GitHub Pages 不等于不受管**：条例第二条按「在中华人民共和国境内从事」来管，项目维护者在境内、读者主要在大陆，按受管来准备更稳妥。这一条是我的判断，没有找到针对境外托管的明文。

## 三、富豪榜

### 1. 取到了什么

| 榜单 | 页面 | 数据怎么取的 | 条数 | 榜单时点 |
|---|---|---|---|---|
| Forbes World's Billionaires 2026 | https://www.forbes.com/billionaires/ | 页面背后的 JSON 接口；无头 Chrome 渲染页面核对了前 13 名 | 3428 | 页面原文「We used stock prices and exchange rates from March 1, 2026」；接口 date 字段是 2026-03-10 |
| Forbes Real-Time Billionaires | https://www.forbes.com/real-time-billionaires/ | 页面背后的 JSON 接口 | 3360 | 快照时间 2026-12-02T01:35:02Z |
| 胡润全球富豪榜（官网「全球榜」2026 年） | https://www.hurun.net/zh-CN/Rank/HsRankDetails?pagetype=global&num=ND88BFWM | 页面表格调用的 `/zh-CN/Rank/HsRankDetailsList` 接口 | 4020 | 记录时间 2026-03-05 |
| 胡润百富榜（官网「中国百富榜」2026 年） | https://www.hurun.net/zh-CN/Rank/HsRankDetails?pagetype=rich&num=ODQWWABC | 同上 | 1528 | 记录时间 2026-10-13 |
| 胡润百富榜（官网「中国百富榜」2025 年） | https://www.hurun.net/zh-CN/Rank/HsRankDetails?pagetype=rich&num=ODQWW2BI | 同上 | 1433 | 记录时间 2025-10-28 |

任务要的是胡润百富榜 2025，官网上 2026 年版已经发布，两年都整理了，网站建议用 2026 年版。

**单位**：Forbes 的 `net_worth_usd_billion` 是十亿美元。胡润中文页的财富字段显示单位是「亿」（人民币亿元）。美元字段在英文页上，百富榜显示为「Mn」（百万美元），全球榜显示为「B」（十亿美元），两个榜单位不一样。

### 2. richlist.json 里的内容

每个榜都只保留前 10 名，名次并列的一并列出。

- `forbes_world_2026`：1 Elon Musk 839，2 Larry Page 257，3 Sergey Brin 237，4 Jeff Bezos 224，5 Mark Zuckerberg 222，6 Larry Ellison 190，7 Bernard Arnault & family 171，8 Jensen Huang 154，9 Warren Buffett 149，10 Amancio Ortega 148（单位十亿美元）。
- `forbes_world_realtime`：1 Elon Musk 892.466，2 Jeff Bezos 380.682，3 Larry Page 247.762，4 Sergey Brin 228.075，5 Mark Zuckerberg 222.541，6 Michael Dell 203.842，7 Warren Buffett 157.46，8 Steve Ballmer 149.949，9 Rob Walton & family 149.842，10 Larry Ellison 149.083。
- `forbes_china_mainland_2026`：Forbes 把 China、Hong Kong、Taiwan、Macau 分开列，这里只取居住地为 China 的。前三名是钟睒睒（Zhong Shanshan，全球第 27，68.1）、马化腾（Ma Huateng，第 33，53.8）、曾毓群（Robin Zeng，第 34，53.2，国籍 Hong Kong、居住 Ningde）。张一鸣国籍是 China，但居住地是 Singapore（全球第 26，69.3），所以不在这张表里。
- `forbes_china_mainland_realtime`：实时榜接口没有居住国字段，按 state 字段是大陆省份筛选。第一名钟睒睒 66.178。
- `hurun_global_2026`：1 埃隆·马斯克 55400 亿元，2 杰夫·贝佐斯 21000，3 拉里·佩奇 19000，4 拉里·埃里森 18700，5 谢尔盖·布林 17300，6 马克·扎克伯格 16400，7 伯纳德·阿诺特 12500，8 沃伦·巴菲特 12100，9 黄仁勋 12000，10 史蒂夫·鲍尔默 11100。
- `hurun_china_2026_top10`（原样）：1 张一鸣 6700 亿元（居住地新加坡），2 钟睒睒 4100，3 曾毓群 3850，4 马化腾 3460，5 何享健 3100，6 陈建华、范红卫 3020，7 梁文锋 2800，8 丁磊 2750，9 李嘉诚、李泽钜 2530（居住地香港），10 陈天石 2050。
- `hurun_china_2026_mainland_residence_top10`：去掉居住在大陆以外的，第一名是钟睒睒。
- `hurun_china_2025_top10`：1 钟睒睒 5300，2 张一鸣 4700，3 马化腾 4650，4 曾毓群 3300，5 雷军 3260，6 丁磊 3200，7 黄峥 3140，8 何享健 2780，9 李嘉诚、李泽钜 2350，10 李书福 2250。
- `hurun_china_2026_province_top`、`hurun_china_2025_province_top`：31 个省级行政区加港澳台，每省一行。两年都是**青海、澳门没有居住在当地的上榜者**。2026 年台湾有两人并列第 29（张虔生、林聪吉）。

**「中国首富」有两种算法，网页上要写明用的哪种**：按胡润原样，2026 年是张一鸣；按居住在大陆算，2026 年胡润、2026 年 Forbes 年度榜、Forbes 实时榜都是钟睒睒。

### 3. 各省榜首怎么归省

- 用胡润人物资料里的居住地字段（`hs_Character_Permanent_Cn`），大多写成「中国-省-市」，直辖市写成「中国-北京」。家族上榜的，任何一位成员住在哪个省就算哪个省。
- 少数写法不规范的，按城市归省：宁波、杭州→浙江，深圳、东莞、中山、广州、佛山→广东，苏州、常州、南通→江苏，成都→四川，西安→陕西，石家庄→河北，厦门→福建，长沙→湖南，黄石→湖北，海口→海南，焦作→河南，合肥→安徽，鸡西→黑龙江，通化→吉林，乌海、鄂尔多斯→内蒙古，台北、高雄、台中、台南、桃园、新竹、基隆→台湾。另有「中国-内蒙-古鄂尔多斯」「中国-黑龙-江鸡西」这种断错位置的写法，按城市名归。这张表是行政区划常识，不是榜单数据。加上这张表前后，各省榜首没有变化。
- **注意**：居住地字段是人物资料，2025 年榜单的数据和 2026 年榜单拿到的是同一份当前资料，不一定是 2025 年发榜时的居住地。
- 交叉核对：Forbes 实时榜按 state 字段也能分省，结果和胡润有出入。例如天津：胡润 2026 年天津榜首林来嵘（居住地「中国-天津」），Forbes 实时榜把 Lin Lairong 记在内蒙古巴彦淖尔（Bayannur, Inner Mongolia）。两家口径不同，网页上一个省只引一家，并写明出处。

### 4. 许可和引用

- **Forbes 服务条款**（https://www.forbes.com/terms-and-conditions/ ，Effective Date: March 31, 2024）第 1.3 条只许「personal, non-commercial, and informational/entertainment use」。禁止事项里有「Alter, copy, rearrange, broadcast, rewrite, redistribute, transfer, sell, republish, modify … any Forbes intellectual property, Content」「Archive, cache, store, or incorporate into a database any Content」「Use any data mining, robot, spider, … scraping, indexing, or extraction method on any part of the Website」。这次为了逐字核对访问过它的数据接口，这本身和最后一条有冲突。**项目上线后不要定时抓 Forbes 接口**。
- **胡润**：网页写「胡润百富版权所有」「© 1999 - 2026 上海胡润百富投资管理咨询有限公司」，官网没找到转载或数据使用条款，也就是没有给出任何开放许可。
- **只引前几名的姓名、财富数字和出处，算不算合理引用**：排名和身价是事实，事实本身一般不受著作权保护。但完整榜单可能作为汇编受保护，网站服务条款又是合同约束。每个榜只引十来条、写明「数据来源：福布斯 2026 年全球亿万富豪榜」或「胡润百富榜 2026」并给出原页链接、不复制整张表、不定时抓取，是风险比较低的做法。这是一般判断，不是法律意见。

### 5. 维基百科能不能当备选

- 许可是 CC BY-SA 4.0（页脚原文「Text is available under the Creative Commons Attribution-ShareAlike 4.0 License」）。用它就要署名，按「相同方式共享」，引了它的表格的那部分也得用 CC BY-SA 发布。
- 数据转引自 Forbes，本质上还是 Forbes 的数字，可靠性取决于编辑有没有抄对。实测 The World's Billionaires 条目（最后编辑 2026-11-30）的 2026 年表格写 Elon Musk「$907 billion」，表头注释说是「March 24」的快照；Forbes 官方榜单页显示的是「$839 B」。前 10 名的名单一致，第一名的数字不一致。
- 同一张表把黄仁勋的国籍标成台湾旗加美国旗，面向大陆读者的网站照抄会出问题。
- **结论**：不建议当主来源，最多用来交叉核对名单，数字以 Forbes、胡润原页为准。

## 四、没有取得或没有核的

1. 天地图分省 GeoJSON 没有下载（要人工过滑块验证），文件大小和画法未核。
2. 标准地图服务的具体图件（世界地图、中国地图的 JPG/EPS）没有下载，审图号没有逐张记。
3. 《地图审核管理规定》2018 年以后有没有修正，没核。
4. Forbes「The Richest Chinese Billionaires 2026」专文对中国大陆前 10 名的口径没核，`forbes_china_mainland_2026` 是按 Country/Territory 列自己筛的。
5. 胡润百富榜 2026 的财富计算截止日、发布新闻稿没取到。榜单页渲染核对没成功（无头 Chrome 返回空），数据只来自页面表格自己调用的接口。
6. 没有逐个核对 GitHub 上具体的中国地图仓库和许可。
7. DataV 数据的坐标系（是不是高德的火星坐标）没核。
