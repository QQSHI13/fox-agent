![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **80 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 22.8/24.1/34.6 | 48.5 | 98.2 | bin | 7.1/9.1/9.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 75.8/77.3/108.8 | 120.1 | 326.5 | bin | 8.2/10.0/12.1 | 5 |
| codex | codex-cli 0.180.0 | 40.3/42.1/43.2 | 119.4 | 436.4 | pkg | 38.8/40.5/40.7 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.7/13.3/13.7 | 36.1 | 159.8 | bin | 11.0/11.8/12.2 | 5 |
| pi | 1.12.0 | 293.9/296.9/301.5 | 124.5 | 125.1 | pkg | 223.0/225.0/225.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 19.9/20.6/24.7 | 51.0 | 162.4 | bin | 6.4/7.4/8.0 | 5 |
| gemini cli | 0.74.1 | 1487.8/1492.9/1507.1 | 155.4 | 126.1 | pkg | 1401.7/1413.1/1427.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 520.0/534.5/750.5 | 383.3 | 258.3 | pkg | 124.1/129.9/132.7 | 5 |
| crush | crush version v1.2.1 | 179.1/188.8/553.6 | 158.3 | 152.4 | pkg | 135.6/138.6/141.2 | 5 |
| aider | aider 0.86.2 | 621.1/622.6/626.7 | 68.4 | 643.7 | pkg | 698.0/703.1/703.9 | 5 |
| amp | 0.0.1798344042-g4c85a9 (released 2026-12-27T04:00:42.000Z, 2 | 248.0/260.6/263.8 | 151.7 | 158.8 | bin | 243.4/264.9/270.5 | 5 |
| cursor-agent | 2026.12.23-045d656 | 505.3/690.4/700.7 | 3.3 | 527.8 | pkg | 536.0/545.2/546.8 | 5 |
| qwen code | 0.32.0 | 486.0/486.6/800.7 | 265.8 | 318.2 | pkg | 35.8/37.7/39.4 | 5 |
| codebuff | 1.0.689 | 280.5/286.9/295.7 | 139.5 | 139.4 | bin | 291.5/296.1/307.6 | 5 |
| kilo code | 7.11.3 | 2898.5/2948.7/3225.5 | 977.4 | 757.8 | pkg | 878.8/890.7/895.3 | 5 |
| droid | 1.42.0 | 252.2/255.4/258.7 | 240.7 | 183.8 | bin | 257.5/265.0/271.3 | 5 |
| kimi code | 2.11.0 | 1423.0/1489.2/1562.7 | 410.7 | 192.5 | bin | 634.0/650.5/698.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 32.6/60.3/67.2 | 80.7 | 281.1 | bin | 5.9/7.3/7.7 | 5 |
| cline | 3.0.77 | 803.1/808.4/829.3 | 220.6 | 344.1 | pkg | 943.2/981.6/1002.8 | 5 |
| continue | 1.5.47 | 1302.7/1327.5/1348.2 | 311.3 | 82.7 | pkg | 1043.0/1068.1/1070.4 | 5 |
| iflow cli | 0.5.19 | 1191.6/1204.5/1278.7 | 345.4 | 181.0 | pkg | 1121.0/1121.9/1125.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 134.8/164.2/175.2 | 97.7 | 207.4 | bin | 78.9/80.2/81.5 | 5 |

</details>

_Generated 2026-12-27T06:40:39Z on Linux x86_64 (7.0.0-1024-azure), load 0.87 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
