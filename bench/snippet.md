![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **76 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 26.4/28.4/32.6 | 48.6 | 97.8 | bin | 9.3/11.9/11.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 81.0/85.4/97.0 | 120.5 | 326.5 | bin | 10.9/12.5/12.8 | 5 |
| codex | codex-cli 0.180.0 | 43.1/44.6/46.1 | 119.6 | 436.4 | pkg | 42.0/44.2/44.3 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.7/17.7/605.5 | 42.5 | 170.5 | bin | 15.1/15.4/15.6 | 5 |
| pi | 1.12.0 | 321.4/328.0/334.0 | 125.3 | 125.1 | pkg | 247.1/250.4/253.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 20.0/21.6/23.0 | 50.9 | 162.4 | bin | 7.4/7.7/8.6 | 5 |
| gemini cli | 0.74.1 | 1724.1/1732.6/1782.8 | 157.0 | 126.1 | pkg | 1635.9/1663.2/1680.2 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 565.4/576.5/911.5 | 382.9 | 258.3 | pkg | 133.3/137.5/140.6 | 5 |
| crush | crush version v1.2.1 | 198.1/203.3/573.2 | 162.0 | 152.4 | pkg | 148.9/151.3/155.0 | 5 |
| aider | aider 0.86.2 | 727.2/731.9/783.4 | 68.5 | 643.7 | pkg | 804.8/807.0/810.7 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 1 | 266.8/270.9/280.3 | 152.9 | 158.8 | bin | 257.8/273.0/277.1 | 5 |
| cursor-agent | 2026.12.23-045d656 | 579.4/779.8/819.0 | 3.5 | 527.8 | pkg | 589.7/624.3/625.5 | 5 |
| qwen code | 0.32.0 | 571.8/578.5/897.4 | 264.2 | 318.2 | pkg | 39.6/40.7/41.3 | 5 |
| codebuff | 1.0.689 | 287.8/293.0/299.2 | 138.7 | 139.4 | bin | 300.7/301.2/312.0 | 5 |
| kilo code | 7.11.3 | 2975.2/3008.9/3161.4 | 992.0 | 757.8 | pkg | 863.9/883.3/889.7 | 5 |
| droid | 1.42.0 | 249.7/259.1/282.2 | 237.2 | 183.8 | bin | 243.0/267.0/267.4 | 5 |
| kimi code | 2.11.0 | 1574.9/1690.9/1866.8 | 411.3 | 192.5 | bin | 686.4/700.6/790.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 47.6/65.0/73.8 | 80.2 | 281.1 | bin | 6.2/7.2/7.4 | 5 |
| cline | 3.0.77 | 813.8/820.8/870.1 | 223.0 | 344.1 | pkg | 887.7/933.4/1164.0 | 5 |
| continue | 1.5.47 | 1386.8/1408.1/1444.2 | 314.3 | 82.7 | pkg | 1149.7/1193.2/1203.5 | 5 |
| iflow cli | 0.5.19 | 1352.4/1358.3/1366.8 | 347.6 | 181.2 | pkg | 1269.9/1283.4/1285.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 156.0/172.6/190.1 | 97.7 | 207.4 | bin | 86.2/88.7/94.0 | 5 |

</details>

_Generated 2026-12-27T01:36:20Z on Linux x86_64 (7.0.0-1024-azure), load 1.3 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
