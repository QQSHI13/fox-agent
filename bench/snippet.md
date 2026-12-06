![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **66 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 24.0/25.2/29.6 | 59.5 | 117.3 | bin | 7.8/9.3/11.1 | 5 |
| claude code | 2.1.337 (Claude Code) | 226.8/228.2/240.8 | 189.7 | 428.3 | bin | 11.2/12.6/14.5 | 5 |
| codex | codex-cli 0.174.0 | 43.2/43.7/46.5 | 112.3 | 409.6 | pkg | 37.6/39.3/39.4 | 5 |
| jcode | jcode v1.4.0 (bd3c2a497) | 16.2/16.7/17.5 | 39.9 | 155.4 | bin | 15.1/16.0/16.0 | 5 |
| pi | 1.8.0 | 313.0/315.9/327.8 | 120.9 | 125.5 | pkg | 242.8/245.0/245.7 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 29.7/32.8/34.5 | 71.8 | 246.1 | bin | 9.7/11.0/11.4 | 5 |
| gemini cli | 0.72.0 | 1668.9/1689.4/1701.5 | 176.5 | 102.7 | pkg | 1577.7/1594.2/1609.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.121. | 583.9/610.7/809.4 | 373.5 | 245.0 | pkg | 109.8/112.4/114.1 | 5 |
| crush | crush version v0.105.0 | 198.5/200.1/440.8 | 158.8 | 145.2 | pkg | 157.5/162.2/163.8 | 5 |
| aider | aider 0.86.2 | 710.3/716.2/734.1 | 68.5 | 643.7 | pkg | 784.1/816.3/820.2 | 5 |
| amp | 0.0.1796529644-g648c0c (released 2026-12-06T04:00:44.000Z, 1 | 253.8/265.3/282.6 | 149.2 | 157.9 | bin | 238.5/249.4/254.8 | 5 |
| cursor-agent | 2026.12.04-3564be9 | 522.2/745.4/768.2 | 3.6 | 566.1 | pkg | 569.2/572.7/574.7 | 5 |
| qwen code | 0.29.4 | 512.1/519.1/768.4 | 262.2 | 304.6 | pkg | 40.7/41.2/43.2 | 5 |
| codebuff | 1.0.689 | 273.7/276.5/282.1 | 136.2 | 139.4 | bin | 287.3/294.4/297.2 | 5 |
| kilo code | 7.8.40 | 2206.2/2253.7/2263.1 | 788.1 | 733.3 | pkg | 799.3/815.7/819.9 | 5 |
| droid | 1.28.0 | 134.4/139.1/146.7 | 268.4 | 360.1 | bin | 136.7/139.0/149.8 | 5 |
| kimi code | 2.9.0 | 1476.2/1548.8/1628.0 | 408.7 | 196.0 | bin | 654.7/669.9/687.8 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 45.7/61.4/68.1 | 79.0 | 269.2 | bin | 7.6/10.1/17.9 | 5 |
| cline | 3.0.76 | 1159.3/1226.5/1392.8 | 254.1 | 344.3 | pkg | 891.0/912.0/939.4 | 5 |
| continue | 1.5.47 | 1346.9/1361.2/1424.0 | 312.2 | 82.7 | pkg | 1140.6/1157.9/1159.4 | 5 |
| iflow cli | 0.5.19 | 1338.8/1341.8/1356.3 | 339.9 | 180.4 | pkg | 1234.5/1251.8/1255.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 146.3/160.4/178.4 | 97.7 | 207.4 | bin | 83.4/88.4/91.0 | 5 |

</details>

_Generated 2026-12-06T05:32:28Z on Linux x86_64 (7.0.0-1020-azure), load 1.3 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
