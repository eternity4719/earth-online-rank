# 世界银行：各国人均国民收入和人口

取得日期 2026-12-02，接口数据的 lastupdated 是 2026-11-11。许可 CC BY 4.0。

| 文件 | 内容 | 接口 |
|---|---|---|
| `NY.GNP.PCAP.PP.CD.json` | 人均国民收入，按购买力平价，现价国际元，2020–2025 年 | `https://api.worldbank.org/v2/country/all/indicator/NY.GNP.PCAP.PP.CD?format=json&per_page=2000&date=2020:2025` |
| `SP.POP.TOTL.json` | 总人口，2020–2025 年 | 同上，指标换成 `SP.POP.TOTL` |
| `countries.json` | 国家列表，中文名、所属地区、首都经纬度 | `https://api.worldbank.org/v2/zh/country?format=json&per_page=400` |

构建脚本对每个国家取有数的最近一年。抽查：中国 2025 年 29160 国际元，美国 89490，香港 88500。

世界银行的国家列表不含台湾；香港、澳门的中文名是「中国香港特别行政区」「中国澳门特别行政区」。`countries.json` 里 region 为 NA 的是地区汇总（如「世界」「高收入国家」），构建时已去掉。
