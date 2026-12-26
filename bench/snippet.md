![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **82 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 25.5/29.5/34.2 | 48.4 | 98.1 | bin | 6.9/8.3/11.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 78.8/81.5/90.4 | 120.1 | 326.5 | bin | 8.8/9.3/10.9 | 5 |
| codex | codex-cli 0.180.0 | 42.1/42.9/46.5 | 120.7 | 436.4 | pkg | 38.0/41.0/43.1 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 14.9/15.7/149.0 | 41.8 | 170.5 | bin | 11.7/12.8/13.2 | 5 |
| pi | 1.12.0 | 299.0/299.6/301.2 | 124.4 | 125.1 | pkg | 226.7/229.2/242.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 19.6/22.9/26.7 | 51.0 | 162.4 | bin | 6.6/7.7/9.4 | 5 |
| gemini cli | 0.74.1 | 1506.3/1529.6/1599.3 | 155.1 | 126.1 | pkg | 1417.6/1424.8/1435.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 526.3/572.1/763.8 | 383.0 | 258.3 | pkg | 124.7/128.7/131.3 | 5 |
| crush | crush version v1.2.1 | 185.7/187.4/353.7 | 158.5 | 152.4 | pkg | 132.3/133.1/134.9 | 5 |
| aider | aider 0.86.2 | 624.8/628.2/631.7 | 68.4 | 643.7 | pkg | 715.0/719.1/721.6 | 5 |
| amp | 0.0.1798272050-g49ee87 (released 2026-12-26T08:00:50.000Z, 4 | 252.6/262.1/293.1 | 154.7 | 158.8 | bin | 243.7/252.0/270.6 | 5 |
| cursor-agent | 2026.12.23-045d656 | 518.3/695.9/705.7 | 3.3 | 527.8 | pkg | 527.4/547.6/552.1 | 5 |
| qwen code | 0.32.0 | 476.1/485.7/806.4 | 265.6 | 318.2 | pkg | 38.3/38.9/41.2 | 5 |
| codebuff | 1.0.689 | 288.8/302.9/308.0 | 139.1 | 139.4 | bin | 295.2/302.5/305.4 | 5 |
| kilo code | 7.11.3 | 2911.8/2983.3/3142.4 | 1004.5 | 757.8 | pkg | 893.4/898.5/902.6 | 5 |
| droid | 1.42.0 | 252.1/255.8/263.2 | 240.8 | 183.8 | bin | 251.4/262.7/264.9 | 5 |
| kimi code | 2.11.0 | 1402.5/1594.4/2464.9 | 411.5 | 192.5 | bin | 633.5/645.7/651.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 41.4/62.4/75.6 | 80.8 | 281.1 | bin | 6.4/7.3/8.4 | 5 |
| cline | 3.0.77 | 811.5/821.5/860.7 | 220.9 | 344.1 | pkg | 878.8/915.5/1049.5 | 5 |
| continue | 1.5.47 | 1274.5/1287.2/1303.6 | 310.7 | 82.7 | pkg | 1043.6/1073.9/1078.0 | 5 |
| iflow cli | 0.5.19 | 1192.5/1198.3/1212.0 | 345.4 | 181.2 | pkg | 1111.3/1122.6/1122.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 141.9/156.6/157.9 | 97.9 | 207.4 | bin | 81.3/84.0/84.1 | 5 |

</details>

_Generated 2026-12-26T12:16:36Z on Linux x86_64 (7.0.0-1024-azure), load 1.14 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
