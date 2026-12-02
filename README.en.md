<div align="center">

# 🌐 Earth Online Leaderboard

**Life is a game with 8.3 billion players online. Where do you rank?**

[Live demo](https://eternity4719.github.io/earth-online-rank/?lang=en) · [中文](README.md) · [Data](#where-the-data-comes-from) · [Run locally](#run-locally)

![MIT](https://img.shields.io/badge/license-MIT-4fe3ff?style=flat-square)
![Languages](https://img.shields.io/badge/languages-English%20%7C%20中文-4fe3ff?style=flat-square)
![Countries](https://img.shields.io/badge/countries-212-f0a63c?style=flat-square)
![Privacy](https://img.shields.io/badge/data%20uploaded-none-5ef0a0?style=flat-square)
![Dependencies](https://img.shields.io/badge/dependencies-none-8ea3ad?style=flat-square)

[![Earth Online Leaderboard: a dotted globe rotates to the player's home and locks on](docs/media/hero-en.webp)](https://eternity4719.github.io/earth-online-rank/?lang=en)

</div>

Enter your birth year, pre-tax income and net worth. The globe spins to where you live, locks on, and tells you:

- **Global server**: your rank among the world's 5.5 billion adults;
- **National server**: your rank among adults in your country (212 countries and territories, in your own currency);
- **Region server**: for China, your rank in your province;
- **Still online**: how many people born the same year as you are still alive, and roughly how many years of playtime you have left;
- **Lifetime ledger**: add your monthly income and spending to see your lifetime earnings, what you will still spend, the age your savings run out and what an hour of your time is worth.

You get a player dossier with a rarity tier (Common, Uncommon, Rare, Epic, Legendary) for each stat, and can save it as an image to share.

Everything runs in your browser. Nothing you enter is collected or uploaded.

## Screenshots

<table>
<tr>
<td width="50%" valign="top"><img src="docs/media/card-en.webp" alt="Share card in English"><br><b>Share card</b><br><sub>A portrait image with every rank, global and national, plus a QR code for the site.</sub></td>
<td width="50%" valign="top"><img src="docs/media/card-zh.webp" alt="Share card in Chinese"><br><b>Also in Chinese</b><br><sub>Pick China and a province to get a regional rank too.</sub></td>
</tr>
</table>

![World server: 194 countries ordered by income per person, with your position marked](docs/media/world-zh.webp)

## Where the data comes from

All ranks are estimates from public statistics, for fun and rough reference only.

| What | Source | Year | Terms |
|---|---|---|---|
| Income and wealth distributions (212 countries) | [World Inequality Database](https://wid.world/) | Pre-tax income 2025, net wealth 2024, 2025 prices | Attribution |
| Cohort survival, life expectancy, population | [UN World Population Prospects 2024](https://population.un.org/wpp/) | 1950–2026 | CC BY 3.0 IGO |
| China provinces: income, population, life expectancy | [National Bureau of Statistics of China](https://www.stats.gov.cn/) | 2025; life expectancy 2020 | Attribution |
| GNI per capita and population by country | [World Bank](https://data.worldbank.org/) | Latest year per country | CC BY 4.0 |
| Rich lists | [Hurun](https://www.hurun.net/en-US/) Global Rich List 2026, China Rich List 2026 | 2026 | Top 10 for the world and mainland China, top 5 per other country and per Chinese province; names, wealth and company only, with attribution |
| Land outline for the globe | [Natural Earth](https://www.naturalearthdata.com/) 1:50m land | — | Public domain |

Worth knowing:

- **Income is compared with pre-tax national income**, which is broader than a salary: it also counts employer social contributions, imputed rent on owner-occupied homes and undistributed company profits. The same salary therefore ranks a little lower than you might expect.
- **Rich people are assigned to countries by the residence in their Hurun profile.** About twenty profiles name a country and a city in different countries (e.g. "Norway – New York"); those people are left out of every national list. The list is `CONFLICT` in `tools/hurun-countries.mjs`.
- **Ties take the middle rank.** About 4% of Chinese adults have zero pre-tax income, so entering 0 puts you in the middle of that 4%.
- **Most distributions are modelled.** WID scores wealth data quality 0 out of 5 in every country, and most income series 1.
- Sources, retrieval dates, definitions and spot checks are documented in `data/raw/*/README.md`.

## Why no real map

Publishing maps with national borders in China requires official map review. So the globe is only evenly spaced dots on land with no borders, the China view is a tile chart, and the world view is an income distribution strip rather than a map.

## Run locally

A static site with no build step:

```sh
python -m http.server 8000 -d site
```

Then open http://localhost:8000 . Add `?lang=en` or `?lang=zh` to force a language; otherwise the browser language decides on the first visit and your manual choice is remembered.

## Updating the data

`node tools/build-data.mjs` builds `site/data.json`, one small file per country in `site/c/`, and `site/globe.json` from the derived JSON in `data/raw/`. Upstream fetch scripts live in `tools/fetch-countries/` (WID and UN WPP) and `tools/hurun-*.mjs` (rich lists). See [README.md](README.md) (Chinese) for details.

## License

Code is MIT. Data belongs to its sources (see the table). JetBrains Mono and Oxanium fonts are bundled under the SIL Open Font License 1.1.
