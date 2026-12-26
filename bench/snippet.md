![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **92 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 24.2/26.1/34.2 | 48.1 | 97.1 | bin | 7.9/9.7/11.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 76.6/80.1/94.7 | 120.1 | 326.5 | bin | 11.0/11.0/11.2 | 5 |
| codex | codex-cli 0.180.0 | 42.9/44.5/44.6 | 134.9 | 436.4 | pkg | 40.7/41.8/43.3 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.3/17.5/322.9 | 37.3 | 170.5 | bin | 14.1/14.3/14.5 | 5 |
| pi | 1.12.0 | 320.2/321.2/325.9 | 125.1 | 125.1 | pkg | 247.5/248.0/262.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 20.3/21.6/25.9 | 50.5 | 162.4 | bin | 7.9/9.3/9.9 | 5 |
| gemini cli | 0.74.1 | 1703.7/1708.9/1716.2 | 157.7 | 126.1 | pkg | 1609.1/1617.0/1633.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 574.4/618.8/782.9 | 381.1 | 258.3 | pkg | 130.1/132.0/134.3 | 5 |
| crush | crush version v1.2.1 | 191.4/195.8/510.2 | 162.3 | 152.4 | pkg | 143.7/148.1/150.7 | 5 |
| aider | aider 0.86.2 | 719.0/720.4/726.4 | 68.5 | 643.7 | pkg | 785.3/793.4/793.8 | 5 |
| amp | 0.0.1798272050-g49ee87 (released 2026-12-26T08:00:50.000Z, 1 | 265.4/272.5/311.2 | 151.3 | 158.8 | bin | 252.5/268.6/279.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 561.9/772.2/814.5 | 3.5 | 527.8 | pkg | 588.9/614.7/621.9 | 5 |
| qwen code | 0.32.0 | 570.1/596.5/887.7 | 265.2 | 318.2 | pkg | 37.9/39.5/40.2 | 5 |
| codebuff | 1.0.689 | 275.5/287.4/293.4 | 139.1 | 139.4 | bin | 292.4/301.7/309.0 | 5 |
| kilo code | 7.11.3 | 2863.2/2924.0/3196.9 | 987.8 | 757.8 | pkg | 843.8/850.8/854.3 | 5 |
| droid | 1.42.0 | 236.4/252.0/269.8 | 239.8 | 183.8 | bin | 247.2/257.6/267.9 | 5 |
| kimi code | 2.11.0 | 1458.2/1521.2/1584.4 | 392.0 | 192.5 | bin | 704.4/706.8/742.0 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 39.9/66.3/75.3 | 80.1 | 281.1 | bin | 6.5/7.1/7.9 | 5 |
| cline | 3.0.77 | 804.7/811.8/887.8 | 220.9 | 344.1 | pkg | 914.4/1174.2/1406.7 | 5 |
| continue | 1.5.47 | 1478.1/1494.0/1508.9 | 314.9 | 82.7 | pkg | 1162.2/1192.6/1199.2 | 5 |
| iflow cli | 0.5.19 | 1336.6/1347.7/1366.7 | 346.0 | 181.2 | pkg | 1260.0/1265.1/1282.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 137.3/169.9/177.6 | 97.5 | 207.4 | bin | 82.1/86.9/89.3 | 5 |

</details>

_Generated 2026-12-26T09:21:57Z on Linux x86_64 (7.0.0-1024-azure), load 0.93 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
