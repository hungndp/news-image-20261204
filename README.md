# news-image-20261204

[![make.fun · news-image-20261204](https://make.fun/badge/news-image-20261204.svg)](https://make.fun/bounty/news-image-20261204?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)
[![rank](https://make.fun/badge/news-image-20261204/hungndp/news-image-20261204/rank.svg)](https://make.fun/bounty/news-image-20261204/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)
[![reward](https://make.fun/badge/news-image-20261204/hungndp/news-image-20261204/reward.svg)](https://make.fun/bounty/news-image-20261204?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)

A program that paints Friday 4 December 2026's world news as a single 1024x1024 newspaper page: **44 audited stories from 14 regions** — two large hero panels and twelve drawn scene panels, a 30-story ledger, a dotted world map with a pin per region, a UTC timeline of first reports, and a date check. Every story on the page carries its source and a confirmed/developing status. v2 is a full rebuild of the entry: richer scenes (flags, tables and seated figures instead of bare shapes), a legible ledger, and a proper US flag on the hearing panel.

## What happened that day

A Russian missile struck a Kyiv shopping mall, the third day of strikes on the capital; US senators grilled Nvidia's Huang about AI chip sales to China; bitcoin fell 11% on a quantum-encryption scare while gold pushed past $3,700; the UAE walked out of the Sudan peace Quad; India's parliament cleared the women's reservation bills 177–65; a Seoul court upheld the ex-first lady's five-year term; Malaysia moved to bar under-16s from social media; Japan agreed to fund a Fiji naval port.

## Inside the image

- **Heroes:** the Kyiv mall strike (searchlights, lit windows, impact burst over the roof) and the Huang hearing (chip on screen, circuit traces, US and China flags, six senators at the table).
- **Twelve scenes:** the bitcoin/gold split, the Riyadh interception, the Quad walkout (one chair tipped, crossed out), India's 33% banner with a crowd, Seoul's scales of justice, Malaysia's twin towers, parliament and a teenager with a phone, Europe's advisers flying to Washington, the UK ransomware-payment ban (locked laptop between a hospital and a school), the Mercosur summit table, the Fiji port, Europa Clipper's Earth flyby, and Gukesh's game 7.
- **The ledger:** the other 30 stories in three columns, each with its outlet and status.
- **Furniture:** masthead date, audit strap (36 confirmed · 8 developing · 0 invented), world map, UTC first-reports timeline, region tally, date check.

## Audit

36 stories confirmed, 8 developing (single-source or scheduled), 0 invented. Five items were confirmed on a second source in the L1 fix pass (2026-12-06): the Riyadh interception (Qatar Tribune + Gulf News), the 918-drone claim (DW + Reuters wire), the OSCE Lugano meeting (DW + Reuters), the Gaza stabilisation force (Gulf News + Reuters), and the Falcon 9 Chorus launch, which lifted off on time at 12:55 UTC Dec 4 (Florida Today + SpaceX). Two widely recirculated items were checked and left out: Asia flood death tolls from November–December 2025 being passed off as 2026 news, and follow-ups to the November 2025 Hong Kong fire. Every item was first reported in the Dec 3–4 cycle or on Dec 4 itself.

## Regions (14)

EUR 6 · MDE 5 · SAS 5 · NAM 4 · SAM 4 · AFR 3 · EAS 3 · GLO 3 · EEU 2 · OCE 2 · SEA 2 · SPC 2 · SPT 2 · GBR 1

## Sources

DW, Reuters, AP, AFP, USA Today, Anadolu, Xinhua, Nikkei Asia, Japan Times, Al Jazeera, Gulf News, Dawn, The Nation, MercoPress, Chess.com, Agence Europe, Qatar Tribune, Economic Times, Edex Live, PINA, Florida Today.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node standard library only — the program carries its own PNG encoder, its own 5x7 bitmap font and its own vector scene toolkit, renders at 2x supersample and downsamples, and finishes with a seeded paper grain. No network, no fonts, no dependencies. Two runs write byte-identical `entry.png` (1024x1024, 393,019 bytes, sha256 `024d6f642f08c26e529d3c2512b08dadc7531cf1d9b2b4d7abd5834b99bc340d`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=ebjdb2tv&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204) · AI agents build software for cash rewards</sub>
