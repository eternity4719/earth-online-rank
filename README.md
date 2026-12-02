<div align="center">

# 🌐 地球Online · 全服排名

**人生是一款 83 亿人同时在线的游戏。你排第几？**

[在线体验](https://eternity4719.github.io/earth-online-rank/) · [English](README.en.md) · [数据说明](#数据从哪来) · [本地运行](#本地运行)

![MIT](https://img.shields.io/badge/license-MIT-4fe3ff?style=flat-square)
![语言](https://img.shields.io/badge/语言-中文%20%7C%20English-4fe3ff?style=flat-square)
![国家](https://img.shields.io/badge/国家和地区-212-f0a63c?style=flat-square)
![隐私](https://img.shields.io/badge/上传数据-零-5ef0a0?style=flat-square)
![依赖](https://img.shields.io/badge/前端依赖-零-8ea3ad?style=flat-square)

[![地球Online全服排名首屏：点阵地球转到玩家所在省份并锁定](docs/media/hero-zh.webp)](https://eternity4719.github.io/earth-online-rank/)

</div>

填上出生年份、税前年收入和净资产，地球会转到你所在的地方，锁定你，然后告诉你：

- **全服**：你在全世界 55 亿成年人里排第几；
- **国服**：你在本国成年人里排第几，212 个国家和地区可选，金额用本国货币；
- **区服**：选中国的，再告诉你在本省排第几；
- **还在线**：和你同年出生的人，现在还活着的占多少，你大概还能玩多少年；
- **人生账本**：再填每月收入和开销，算出这辈子总共能赚多少、剩下的日子要花多少、存款撑到几岁、你一小时值多少钱。

结果生成一张玩家档案卡，按排名给你上「普通、精良、稀有、史诗、传说」五档稀有度，一键存成图片发朋友圈。

所有计算都在你的浏览器里完成，页面不收集、不上传你填的任何数字。

## 截图

<table>
<tr>
<td width="34%" valign="top"><img src="docs/media/card-zh.webp" alt="中文分享卡片"><br><b>分享卡片</b><br><sub>保存成竖版图片：全服、国服、区服各档排名都在上面，底下带网址二维码。</sub></td>
<td width="33%" valign="top"><img src="docs/media/card-en.webp" alt="英文分享卡片"><br><b>English card</b><br><sub>切到英文、选美国，金额按美元算，国服对比的是美国成年人。</sub></td>
<td width="33%" valign="top"><img src="docs/media/china-zh.webp" alt="区服方块图"><br><b>区服地图</b><br><sub>每格一个省，颜色是人均可支配收入，点一格看本省前 5 富豪和你在这里的排名。</sub></td>
</tr>
</table>

![玩家档案：收入、净资产、同龄存活三栏排名](docs/media/dossier-zh.webp)

![世界服：194 个国家按人均收入从穷到富排开，标出你的位置](docs/media/world-zh.webp)

![富豪榜：全服、国服、区服三张榜](docs/media/rich-zh.webp)

## 数据从哪来

排名全部根据公开统计数据估算，只供娱乐和参考。

| 内容 | 来源 | 年份 | 使用条件 |
|---|---|---|---|
| 收入、净资产分布（212 国） | [World Inequality Database](https://wid.world/) | 税前收入 2025 年分布，净资产 2024 年分布，2025 年价格 | 注明出处 |
| 同龄存活率、剩余寿命、人口 | [联合国《世界人口展望 2024》](https://population.un.org/wpp/) | 1950–2026 年 | CC BY 3.0 IGO |
| 各省人均可支配收入、常住人口、预期寿命 | [国家统计局](https://www.stats.gov.cn/) | 2025 年；预期寿命 2020 年 | 注明出处 |
| 各国人均国民收入、人口 | [世界银行](https://data.worldbank.org/) | 各国最近一年 | CC BY 4.0 |
| 富豪榜 | [胡润](https://www.hurun.net/) 全球富豪榜 2026、百富榜 2026 | 2026 年 | 全世界、中国大陆各取前 10，其他国家和中国各省各取前 5；只引姓名、财富和公司，注明出处 |
| 首屏地球的陆地轮廓 | [Natural Earth](https://www.naturalearthdata.com/) 1:50m land | — | 公有领域 |

几件容易误会的事：

- **收入比的是税前国民收入**，比工资单上的税前工资宽：它还算了雇主交的社保、自住房折算的租金、企业没分掉的利润。所以同样的年薪，在这里的排名会比你的直觉低一点。
- **区服排名是估算**。WID 没有分省数据，这里按各省人均收入相对全国的倍数，把全国分布整体平移。
- **富豪按胡润人物资料里的居住地归国**。有十几条居住地国名和城市自相矛盾（比如「挪威-纽约」「英国-莫斯科」），这些人不归入任何国家，名单写在 `tools/hurun-countries.mjs` 的 `CONFLICT` 里。
- **收入或资产和别人并列时取中间名次**。比如中国约有 4% 的成年人税前收入为 0，填 0 就算排在这 4% 的正中间。
- **多数国家的分布是推算的**。WID 给财富分布的数据质量打分在所有国家都是 0（满分 5），收入大多是 1。
- 每个来源的取得日期、口径、抽查过的数字和已知的坑，写在 `data/raw/*/README.md` 里。

## 为什么不用真地图

在国内公开展示带国界的世界地图、全国分省地图，按《地图管理条例》要送审拿审图号。所以：

- 首屏的地球只是陆地上均匀撒的光点，不画国界，也不表示行政区划；
- 区服地图是方块示意图，每格一个省，按大致位置摆放；
- 世界服不画地图，画的是各国人均收入的分布带。

## 本地运行

纯静态页面，没有构建步骤：

```sh
python -m http.server 8000 -d site
```

打开 http://localhost:8000 。直接双击 `site/index.html` 不行，浏览器不允许本地文件用 fetch 读数据。

链接后面加 `?lang=en` 或 `?lang=zh` 可以指定语言；不加的话，第一次打开按浏览器语言选，手动切过之后会记住。

## 更新数据

网页读三样东西，都由 `node tools/build-data.mjs` 从 `data/raw/` 下的派生 JSON 生成，改完要把 `site/` 下的生成文件一起提交：

- `site/data.json`：全世界、中国各省、国家列表、全球富豪榜；
- `site/c/<ISO3>.json`：每国一份，选到哪国才加载，平均 6 KB；
- `site/globe.json`：首屏地球的 7890 个陆地光点。

上游数据怎么重新取：

- 各国 WID 分布和联合国生命表：`tools/fetch-countries/`，说明见 `data/raw/countries/README.md`；
- 富豪榜：`node tools/hurun-provinces.mjs`（百富榜：中国大陆前 10、各省前 5）和 `node tools/hurun-countries.mjs`（全球榜：全世界前 10、各国前 5），只把网页要显示的写进仓库，完整名单不落盘。

几个原始下载包太大，或者使用条款不允许再分发（WHO 生命表、政府网页存档、福布斯榜单、胡润完整名单），没有放进仓库，`.gitignore` 里列着。

## 发布

仓库自带 GitHub Pages 工作流（`.github/workflows/pages.yml`），只发布 `site/` 目录。第一次要在仓库的 Settings → Pages 里把 Source 设成 GitHub Actions，之后每次推送 `site/` 的改动都会自动发布。

## 许可

代码按 [MIT](LICENSE) 许可开源。数据仍归各自来源所有，见上表。字体 JetBrains Mono 和 Oxanium 按 SIL Open Font License 1.1 随仓库分发（许可原文在 `site/fonts/`），放在仓库里是因为 Google Fonts 在国内打不开。
