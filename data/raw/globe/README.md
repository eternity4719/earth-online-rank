# 点阵地球的陆地轮廓

`ne_50m_land.geojson`：Natural Earth 1:50m 陆地（land），版本以 nvkelso/natural-earth-vector 仓库 master 为准，取得日期 2026-12-02。
下载地址：https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson

Natural Earth 是公有领域数据，官网原文：「All versions of Natural Earth raster + vector map data found on this website are in the public domain」，使用不需要许可。

构建脚本 `tools/build-data.mjs` 在球面上按斐波那契螺旋均匀撒 30000 个点，落在陆地多边形里的留下（南纬 60° 以南不要），得到约 7900 个点，写进 `site/globe.json`（纬度、经度各乘 10 取整，交替排列）。

这份数据只有陆地和海洋的分界，不含任何国界或行政区划。按 1:50m 的精度和约 1.2° 的点距，小岛多数落不到点上，所以地球只当装饰用，页面上也写明了它不表示行政区划。
