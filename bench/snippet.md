![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **87 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 24.0/28.6/31.9 | 48.6 | 98.3 | bin | 7.3/9.1/9.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 77.1/79.2/88.6 | 120.2 | 326.5 | bin | 10.5/10.8/11.7 | 5 |
| codex | codex-cli 0.180.0 | 44.2/44.6/45.3 | 119.6 | 436.4 | pkg | 40.7/42.6/44.9 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 14.4/14.7/15.2 | 40.1 | 159.8 | bin | 13.7/13.9/14.2 | 5 |
| pi | 1.12.0 | 318.8/320.8/325.6 | 125.3 | 125.4 | pkg | 241.4/247.2/247.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.3/22.3/23.9 | 50.2 | 162.5 | bin | 7.8/9.3/9.6 | 5 |
| gemini cli | 0.74.1 | 1681.5/1688.9/1768.3 | 157.3 | 126.1 | pkg | 1590.9/1602.5/1610.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 545.2/551.5/783.1 | 381.8 | 258.3 | pkg | 129.9/133.2/133.5 | 5 |
| crush | crush version v1.2.1 | 193.3/196.5/629.9 | 163.0 | 152.4 | pkg | 144.0/145.1/145.1 | 5 |
| aider | aider 0.86.2 | 708.4/712.2/718.1 | 68.4 | 643.7 | pkg | 775.5/777.4/779.3 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 3 | 263.5/269.3/270.5 | 153.3 | 158.8 | bin | 243.0/269.9/273.8 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 494.6/762.7/765.7 | 3.3 | 528.6 | pkg | 512.7/538.4/542.8 | 5 |
| qwen code | 0.35.0 | 598.8/601.4/891.8 | 257.5 | 286.4 | pkg | 37.6/38.2/40.4 | 5 |
| codebuff | 1.0.689 | 274.9/276.3/288.0 | 138.9 | 139.4 | bin | 291.3/305.6/312.3 | 5 |
| kilo code | 7.11.3 | 2763.5/2852.0/3141.2 | 981.8 | 757.8 | pkg | 827.0/836.5/838.9 | 5 |
| droid | 1.42.0 | 238.6/248.7/306.1 | 239.9 | 183.8 | bin | 236.8/258.9/271.0 | 5 |
| kimi code | 2.12.0 | 94.4/97.8/102.2 | 323.9 | 207.0 | bin | 315.7/316.2/317.1 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 36.8/67.3/69.3 | 80.1 | 281.1 | bin | 7.0/8.4/9.0 | 5 |
| cline | 3.0.77 | 799.6/813.2/830.3 | 219.9 | 344.4 | pkg | 907.6/918.5/1070.9 | 5 |
| continue | 1.5.47 | 1548.5/1586.1/1608.9 | 314.9 | 82.7 | pkg | 1156.9/1170.6/1188.6 | 5 |
| iflow cli | 0.5.19 | 1344.7/1347.2/1358.1 | 344.2 | 181.0 | pkg | 1263.9/1307.2/1362.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 143.3/166.9/176.6 | 97.7 | 207.4 | bin | 84.6/87.4/88.8 | 5 |

</details>

_Generated 2026-12-30T12:43:39Z on Linux x86_64 (7.0.0-1024-azure), load 1.02 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
