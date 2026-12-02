# 地球Online全服排名

填出生年份、税后年收入和净资产，看你在全世界、全国和本省的成年人里超过了多少人。页面还有首富榜、分省方块图和世界方块图。

- 所有计算都在浏览器里完成，页面不收集、不上传任何数字。
- 纯静态页面，没有后端，也不依赖任何前端库。

## 在本地看

```sh
python -m http.server 8000 -d site
```

然后打开 http://localhost:8000 。直接双击 `site/index.html` 不行，浏览器不允许本地文件用 fetch 读 `data.json`。

## 发布

仓库自带 GitHub Pages 工作流（`.github/workflows/pages.yml`），只发布 `site/` 目录。第一次要在仓库的 Settings → Pages 里把 Source 设成 GitHub Actions，之后每次推送 `site/` 的改动都会自动发布。

## 数据

网页读的是 `site/data.json`，它由 `node tools/build-data.mjs` 从 `data/raw/` 下的派生 JSON 生成。改了 `data/raw/` 或构建脚本，要重跑一次并把 `site/data.json` 一起提交。

| 内容 | 来源 | 年份 | 使用条件 |
|---|---|---|---|
| 收入、净资产分布 | [World Inequality Database](https://wid.world/) | 2024 年分布，2025 年价格 | 注明出处 |
| 各省人均可支配收入、常住人口、预期寿命 | [国家统计局](https://www.stats.gov.cn/) | 2025 年；预期寿命 2020 年 | 注明出处 |
| 生命表、人口 | [联合国《世界人口展望 2024》](https://population.un.org/wpp/) | 1950–2026 年 | CC BY 3.0 IGO |
| 各国人均国民收入、人口 | [世界银行](https://data.worldbank.org/) | 各国最近一年 | CC BY 4.0 |
| 富豪榜 | [胡润](https://www.hurun.net/) 全球富豪榜 2026、百富榜 2026 | 2026 年 | 全世界、全国各取前 10，各省取前 5；只引姓名、财富和公司，注明出处 |
| 首屏地球的陆地轮廓 | [Natural Earth](https://www.naturalearthdata.com/) 1:50m land | — | 公有领域 |

每个来源的取得日期、口径、抽查过的数字和已知的坑，写在 `data/raw/*/README.md` 里。口径上要注意的几件事，网页底部「数据来源和口径」一节有通俗版。

各省富豪榜由 `node tools/hurun-provinces.mjs` 从胡润官网接口重新生成，只把各省前 5 写进 `data/raw/map-richlist/hurun-2026.json`，完整名单不落盘。

几个原始下载包太大，或者使用条款不允许再分发（WHO 生命表、政府网页存档、福布斯榜单、胡润完整名单），没有放进仓库，`.gitignore` 里列着；需要的话按各 README 里写的地址重新下载。

## 为什么用方块图不用地图

在国内公开展示带国界的世界地图、全国分省地图，按《地图管理条例》要送审拿审图号。所以区服和世界服两张图都画成方块示意图：每格一个省或一个国家，按大致位置摆放，不画边界。首屏的地球是陆地上均匀撒的光点，也不画国界和行政区划。

## 许可

代码按 [MIT](LICENSE) 许可开源。数据仍归各自来源所有，见上表。字体 JetBrains Mono 和 Oxanium 按 SIL Open Font License 1.1 随仓库分发（许可原文在 `site/fonts/`），放在仓库里是因为 Google Fonts 在国内打不开。
