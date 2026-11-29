![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **67 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 20.3/21.5/25.4 | 59.5 | 117.3 | bin | 6.4/7.0/7.1 | 5 |
| claude code | 2.1.332 (Claude Code) | 163.6/170.7/195.6 | 181.5 | 402.3 | bin | 9.4/9.9/10.2 | 5 |
| codex | codex-cli 0.172.0 | 35.9/36.5/37.3 | 94.5 | 449.4 | pkg | 33.8/35.0/38.7 | 5 |
| jcode | jcode v1.1.7 (f04e8d7f4) | 13.5/13.8/46.2 | 34.7 | 154.5 | bin | 12.4/13.5/13.6 | 5 |
| pi | 1.7.0 | 240.1/243.9/251.5 | 122.6 | 124.6 | pkg | 180.9/184.5/185.0 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 23.0/25.2/26.4 | 71.8 | 246.1 | bin | 8.3/10.8/11.2 | 5 |
| gemini cli | 0.71.1 | 1284.9/1289.1/1296.0 | 153.8 | 125.7 | pkg | 1205.5/1215.2/1239.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.117. | 459.3/464.3/654.2 | 376.2 | 234.8 | pkg | 88.9/89.4/90.9 | 5 |
| crush | crush version v0.104.0 | 536.1/642.5/1006.1 | 160.4 | 143.3 | pkg | 114.7/115.3/115.4 | 5 |
| aider | aider 0.86.2 | 538.7/541.4/560.6 | 68.4 | 643.7 | pkg | 597.5/606.6/610.3 | 5 |
| amp | 0.0.1795924841-ge17ddd (released 2026-11-29T04:00:41.000Z, 1 | 192.6/197.7/203.7 | 148.4 | 156.8 | bin | 188.0/191.4/205.0 | 5 |
| cursor-agent | 2026.11.22-e9042b2 | 400.0/545.6/578.2 | 3.2 | 563.7 | pkg | 415.8/431.3/440.9 | 5 |
| qwen code | 0.29.0 | 369.2/378.8/567.0 | 257.8 | 300.9 | pkg | 32.7/36.5/36.6 | 5 |
| codebuff | 1.0.688 | 703.0/710.7/731.4 | 279.6 | 140.0 | bin | 719.2/729.1/730.1 | 5 |
| kilo code | 7.8.40 | 1720.6/1740.6/1855.4 | 906.4 | 733.3 | pkg | 645.2/651.7/658.3 | 5 |
| droid | 1.23.0 | 99.8/105.6/114.0 | 260.8 | 351.4 | bin | 96.5/98.4/104.1 | 5 |
| kimi code | 2.8.1 | 1018.9/1029.2/1088.4 | 382.0 | 194.2 | bin | 473.9/484.7/512.4 | 5 |
| devin | devin 3000.15.14 (cfa79668e1a5) | 33.4/48.1/51.2 | 79.8 | 262.4 | bin | 4.8/5.8/5.9 | 5 |
| cline | 3.0.76 | 955.5/991.3/1065.9 | 253.9 | 343.5 | pkg | 688.9/702.3/710.0 | 5 |
| continue | 1.5.47 | 1187.7/1197.8/1224.2 | 308.4 | 82.7 | pkg | 905.0/917.3/928.5 | 5 |
| iflow cli | 0.5.19 | 1030.8/1034.9/1044.5 | 338.7 | 180.4 | pkg | 964.3/974.4/976.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 108.8/129.9/134.9 | 97.8 | 207.4 | bin | 63.4/67.5/72.3 | 5 |

</details>

_Generated 2026-11-29T05:43:17Z on Linux x86_64 (7.0.0-1020-azure), load 1.02 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
