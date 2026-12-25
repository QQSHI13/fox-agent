![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **80 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 23.4/26.3/29.0 | 48.5 | 97.0 | bin | 7.2/9.3/9.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 83.6/85.2/96.5 | 120.4 | 326.5 | bin | 11.1/11.6/12.7 | 5 |
| codex | codex-cli 0.180.0 | 43.3/44.3/45.7 | 119.5 | 436.4 | pkg | 42.6/43.4/44.5 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 17.0/17.3/18.0 | 41.8 | 170.5 | bin | 14.3/14.6/14.8 | 5 |
| pi | 1.11.0 | 328.6/339.9/343.2 | 124.8 | 125.1 | pkg | 255.6/256.0/259.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 21.3/22.3/24.4 | 50.6 | 162.4 | bin | 8.2/9.2/10.4 | 5 |
| gemini cli | 0.74.1 | 1744.5/1766.6/1768.8 | 157.8 | 126.1 | pkg | 1644.8/1666.3/1681.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 568.8/589.3/790.9 | 382.9 | 258.3 | pkg | 136.5/138.5/139.0 | 5 |
| crush | crush version v1.2.1 | 199.4/204.7/513.9 | 162.9 | 152.4 | pkg | 146.5/150.5/152.1 | 5 |
| aider | aider 0.86.2 | 761.6/793.8/830.5 | 68.5 | 643.7 | pkg | 847.8/870.8/894.1 | 5 |
| amp | 0.0.1798185640-g7ad30a (released 2026-12-25T08:00:40.000Z, 3 | 278.8/291.4/331.4 | 153.5 | 158.8 | bin | 289.8/306.4/316.1 | 5 |
| cursor-agent | 2026.12.23-045d656 | 608.0/811.6/887.1 | 3.5 | 527.8 | pkg | 648.4/672.6/678.3 | 5 |
| qwen code | 0.31.1 | 583.1/586.6/920.0 | 264.3 | 315.5 | pkg | 39.6/41.4/42.7 | 5 |
| codebuff | 1.0.689 | 287.7/296.7/304.3 | 138.5 | 139.4 | bin | 304.5/308.2/313.3 | 5 |
| kilo code | 7.11.3 | 2966.8/3083.3/3315.5 | 986.8 | 757.8 | pkg | 905.2/912.9/920.1 | 5 |
| droid | 1.42.0 | 241.1/253.8/263.7 | 237.1 | 183.8 | bin | 252.6/264.4/279.7 | 5 |
| kimi code | 2.11.0 | 1563.4/1641.6/1750.0 | 410.4 | 192.5 | bin | 753.5/755.6/792.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 49.2/67.7/74.4 | 80.1 | 281.1 | bin | 9.3/9.6/12.1 | 5 |
| cline | 3.0.77 | 812.9/825.9/834.1 | 221.3 | 344.1 | pkg | 995.7/1001.1/1007.4 | 5 |
| continue | 1.5.47 | 1436.3/1457.7/1478.8 | 314.5 | 82.7 | pkg | 1189.9/1196.8/1202.6 | 5 |
| iflow cli | 0.5.19 | 1358.8/1382.3/1396.0 | 345.0 | 181.2 | pkg | 1283.1/1309.9/1312.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 139.5/157.9/164.8 | 97.7 | 207.4 | bin | 87.2/88.6/90.0 | 5 |

</details>

_Generated 2026-12-25T11:45:57Z on Linux x86_64 (7.0.0-1024-azure), load 1.72 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
