![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **84 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 23.9/26.0/30.6 | 48.6 | 98.2 | bin | 6.7/7.5/8.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 76.7/78.3/85.5 | 120.0 | 326.5 | bin | 8.5/9.3/9.4 | 5 |
| codex | codex-cli 0.180.0 | 40.5/41.8/45.5 | 120.9 | 436.4 | pkg | 38.0/41.3/43.0 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.8/13.6/180.0 | 39.9 | 159.8 | bin | 11.0/11.4/11.9 | 5 |
| pi | 1.12.0 | 296.8/299.0/310.6 | 125.1 | 125.1 | pkg | 226.7/228.5/232.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 20.1/23.8/25.0 | 50.9 | 162.4 | bin | 6.7/8.3/8.6 | 5 |
| gemini cli | 0.74.1 | 1523.3/1535.6/1547.1 | 156.8 | 126.1 | pkg | 1412.6/1431.3/1437.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 535.2/541.3/794.7 | 379.7 | 258.3 | pkg | 125.3/129.1/132.1 | 5 |
| crush | crush version v1.2.1 | 184.0/199.2/378.3 | 158.5 | 152.4 | pkg | 145.2/146.6/147.5 | 5 |
| aider | aider 0.86.2 | 630.1/631.3/634.6 | 68.4 | 643.7 | pkg | 711.7/716.0/716.7 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 5 | 257.9/265.4/277.9 | 153.6 | 158.8 | bin | 246.5/255.7/259.8 | 5 |
| cursor-agent | 2026.12.23-045d656 | 536.8/698.0/709.5 | 3.5 | 527.8 | pkg | 554.4/573.9/577.1 | 5 |
| qwen code | 0.32.0 | 478.7/490.9/800.5 | 265.2 | 318.2 | pkg | 36.2/37.4/39.0 | 5 |
| codebuff | 1.0.689 | 285.6/286.7/303.5 | 138.7 | 139.4 | bin | 292.9/300.0/320.4 | 5 |
| kilo code | 7.11.3 | 2957.3/2999.0/3081.9 | 997.7 | 757.8 | pkg | 880.2/889.4/897.3 | 5 |
| droid | 1.42.0 | 257.5/262.1/275.2 | 240.4 | 183.8 | bin | 259.1/265.2/266.6 | 5 |
| kimi code | 2.11.1 | 1425.0/1456.7/1885.2 | 391.7 | 192.6 | bin | 641.6/659.1/661.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 36.2/64.6/73.3 | 80.6 | 281.1 | bin | 5.3/6.5/8.9 | 5 |
| cline | 3.0.77 | 790.1/801.5/829.6 | 220.5 | 344.1 | pkg | 884.7/928.7/1237.0 | 5 |
| continue | 1.5.47 | 1253.8/1262.4/1293.3 | 310.6 | 82.7 | pkg | 1044.5/1062.1/1091.2 | 5 |
| iflow cli | 0.5.19 | 1193.6/1217.6/1226.0 | 345.9 | 181.0 | pkg | 1115.8/1120.0/1125.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 134.7/153.2/161.4 | 97.8 | 207.4 | bin | 81.0/82.0/83.1 | 5 |

</details>

_Generated 2026-12-27T13:11:47Z on Linux x86_64 (7.0.0-1024-azure), load 1.11 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
