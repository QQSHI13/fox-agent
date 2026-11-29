![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **67 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 25.9/27.9/30.5 | 59.2 | 117.3 | bin | 8.2/10.6/11.0 | 5 |
| claude code | 2.1.332 (Claude Code) | 218.5/221.4/242.8 | 173.3 | 402.3 | bin | 11.0/12.7/13.1 | 5 |
| codex | codex-cli 0.172.0 | 43.4/45.2/47.7 | 94.1 | 449.4 | pkg | 41.2/43.6/44.1 | 5 |
| jcode | jcode v1.1.7 (f04e8d7f4) | 16.2/16.5/17.2 | 39.6 | 154.5 | bin | 15.0/15.1/15.7 | 5 |
| pi | 1.7.0 | 324.6/326.4/334.2 | 122.3 | 124.6 | pkg | 255.6/276.0/312.0 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 29.5/32.3/36.4 | 71.8 | 246.1 | bin | 11.7/12.7/13.7 | 5 |
| gemini cli | 0.71.1 | 1737.2/1737.9/1746.7 | 179.1 | 125.7 | pkg | 1635.7/1644.2/1649.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.117. | 597.5/668.7/834.6 | 372.6 | 234.8 | pkg | 110.4/112.5/116.3 | 5 |
| crush | crush version v0.104.0 | 660.4/698.8/1152.3 | 160.3 | 143.3 | pkg | 144.7/146.5/148.4 | 5 |
| aider | aider 0.86.2 | 721.3/731.0/754.8 | 68.5 | 643.7 | pkg | 810.5/816.6/824.7 | 5 |
| amp | 0.0.1795924841-ge17ddd (released 2026-11-29T04:00:41.000Z, 1 | 249.0/275.4/287.2 | 148.9 | 156.8 | bin | 246.0/257.6/272.4 | 5 |
| cursor-agent | 2026.11.22-e9042b2 | 534.7/714.8/726.3 | 2.9 | 563.7 | pkg | 563.9/569.8/572.6 | 5 |
| qwen code | 0.29.0 | 507.5/519.2/774.0 | 257.1 | 300.9 | pkg | 38.2/42.8/45.3 | 5 |
| codebuff | 1.0.688 | 953.2/962.3/996.2 | 279.0 | 140.0 | bin | 966.0/972.0/993.0 | 5 |
| kilo code | 7.8.40 | 2278.7/2400.8/2472.0 | 886.8 | 733.3 | pkg | 844.7/857.0/857.3 | 5 |
| droid | 1.23.0 | 130.7/135.7/148.4 | 260.6 | 351.4 | bin | 124.4/126.1/131.0 | 5 |
| kimi code | 2.8.1 | 1215.9/1255.5/1299.7 | 380.5 | 194.2 | bin | 605.3/611.8/615.7 | 5 |
| devin | devin 3000.15.14 (cfa79668e1a5) | 37.8/57.1/63.6 | 79.3 | 262.4 | bin | 6.9/7.6/8.2 | 5 |
| cline | 3.0.76 | 1197.2/1219.5/1422.2 | 254.8 | 343.5 | pkg | 927.6/939.9/945.2 | 5 |
| continue | 1.5.47 | 1495.7/1528.0/1561.6 | 311.3 | 82.7 | pkg | 1137.3/1163.9/1170.0 | 5 |
| iflow cli | 0.5.19 | 1351.9/1353.9/1355.5 | 338.6 | 180.4 | pkg | 1243.8/1258.0/1324.8 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 146.9/168.4/174.6 | 97.6 | 207.4 | bin | 81.1/83.6/84.9 | 5 |

</details>

_Generated 2026-11-29T05:40:24Z on Linux x86_64 (7.0.0-1020-azure), load 1.04 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
