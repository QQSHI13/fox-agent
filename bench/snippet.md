![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **67 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 24.5/26.0/32.8 | 59.4 | 117.3 | bin | 7.7/8.9/10.0 | 5 |
| claude code | 2.1.332 (Claude Code) | 205.3/217.1/232.6 | 172.8 | 402.3 | bin | 10.4/12.9/13.1 | 5 |
| codex | codex-cli 0.172.0 | 42.3/43.6/46.8 | 93.9 | 449.4 | pkg | 38.5/41.0/42.9 | 5 |
| jcode | jcode v1.1.7 (f04e8d7f4) | 15.8/16.0/16.2 | 34.7 | 154.5 | bin | 14.8/15.0/16.8 | 5 |
| pi | 1.7.0 | 315.2/323.1/328.4 | 122.0 | 124.6 | pkg | 239.6/245.0/248.4 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 27.6/28.7/35.8 | 71.8 | 246.1 | bin | 11.0/12.0/13.1 | 5 |
| gemini cli | 0.71.1 | 1685.0/1690.3/1708.7 | 175.9 | 125.7 | pkg | 1586.6/1606.1/1613.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.117. | 573.7/588.8/803.1 | 376.3 | 234.8 | pkg | 107.1/111.2/113.3 | 5 |
| crush | crush version v0.104.0 | 452.2/469.5/626.8 | 160.0 | 143.3 | pkg | 144.2/147.5/147.5 | 5 |
| aider | aider 0.86.2 | 721.7/726.7/745.1 | 68.6 | 643.7 | pkg | 800.8/812.5/818.6 | 5 |
| amp | 0.0.1795924841-ge17ddd (released 2026-11-29T04:00:41.000Z, 1 | 243.0/249.3/275.7 | 149.2 | 156.8 | bin | 243.4/250.0/267.1 | 5 |
| cursor-agent | 2026.11.22-e9042b2 | 519.4/700.1/710.1 | 3.3 | 563.7 | pkg | 542.0/553.0/564.2 | 5 |
| qwen code | 0.29.0 | 496.4/502.1/754.9 | 256.9 | 300.9 | pkg | 41.9/42.5/44.6 | 5 |
| codebuff | 1.0.688 | 893.6/934.0/971.8 | 279.8 | 140.0 | bin | 936.9/952.6/960.6 | 5 |
| kilo code | 7.8.40 | 2268.9/2301.3/2424.4 | 901.5 | 733.3 | pkg | 830.9/842.3/856.1 | 5 |
| droid | 1.23.0 | 133.7/138.6/139.1 | 259.3 | 351.4 | bin | 134.6/139.4/143.1 | 5 |
| kimi code | 2.8.1 | 1199.7/1285.4/1380.8 | 380.7 | 194.2 | bin | 613.2/621.4/622.7 | 5 |
| devin | devin 3000.15.14 (cfa79668e1a5) | 40.8/65.6/72.7 | 78.9 | 262.4 | bin | 5.5/6.4/8.2 | 5 |
| cline | 3.0.76 | 1133.5/1222.8/1319.4 | 254.0 | 343.5 | pkg | 914.5/1186.2/1228.9 | 5 |
| continue | 1.5.47 | 1394.4/1458.0/1468.1 | 311.4 | 82.7 | pkg | 1174.3/1185.8/1192.5 | 5 |
| iflow cli | 0.5.19 | 1367.7/1383.0/1426.8 | 338.4 | 180.4 | pkg | 1263.7/1278.6/1288.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 145.0/180.1/186.1 | 97.7 | 207.4 | bin | 85.6/87.3/91.3 | 5 |

</details>

_Generated 2026-11-29T05:55:26Z on Linux x86_64 (7.0.0-1020-azure), load 1.12 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
