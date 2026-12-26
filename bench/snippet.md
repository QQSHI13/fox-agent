![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **82 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 24.3/25.4/33.8 | 47.7 | 97.1 | bin | 7.6/8.7/9.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 75.3/77.0/84.2 | 120.0 | 326.5 | bin | 7.6/9.0/9.9 | 5 |
| codex | codex-cli 0.180.0 | 40.1/44.2/47.0 | 121.1 | 436.4 | pkg | 38.9/40.7/42.5 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 14.3/15.2/132.8 | 41.1 | 170.5 | bin | 11.1/11.4/12.0 | 5 |
| pi | 1.12.0 | 290.3/290.4/299.3 | 126.2 | 125.1 | pkg | 219.7/224.9/226.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 18.9/19.8/21.4 | 50.9 | 162.4 | bin | 6.6/8.0/8.4 | 5 |
| gemini cli | 0.74.1 | 1488.9/1516.8/1527.0 | 155.3 | 126.1 | pkg | 1391.4/1401.6/1407.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 530.5/544.4/744.4 | 381.2 | 258.3 | pkg | 124.5/143.2/143.2 | 5 |
| crush | crush version v1.2.1 | 182.5/186.7/372.4 | 157.1 | 152.4 | pkg | 136.5/145.0/148.7 | 5 |
| aider | aider 0.86.2 | 615.9/619.2/625.2 | 68.4 | 643.7 | pkg | 703.3/704.0/719.1 | 5 |
| amp | 0.0.1798272050-g49ee87 (released 2026-12-26T08:00:50.000Z, 4 | 251.1/264.5/269.5 | 153.3 | 158.8 | bin | 241.3/258.4/258.8 | 5 |
| cursor-agent | 2026.12.23-045d656 | 515.9/684.0/695.2 | 3.5 | 527.8 | pkg | 526.9/554.8/555.1 | 5 |
| qwen code | 0.32.0 | 478.4/498.5/799.7 | 265.9 | 318.2 | pkg | 36.6/41.0/42.6 | 5 |
| codebuff | 1.0.689 | 282.0/284.4/299.0 | 141.2 | 139.4 | bin | 291.4/300.8/303.1 | 5 |
| kilo code | 7.11.3 | 2930.0/2953.8/3114.8 | 992.8 | 757.8 | pkg | 874.7/887.9/889.7 | 5 |
| droid | 1.42.0 | 243.9/260.8/276.8 | 239.5 | 183.8 | bin | 249.3/261.6/262.3 | 5 |
| kimi code | 2.11.0 | 1480.1/1608.3/2425.8 | 392.4 | 192.5 | bin | 633.2/644.3/646.0 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 30.5/59.5/61.7 | 80.2 | 281.1 | bin | 6.5/7.5/9.4 | 5 |
| cline | 3.0.77 | 789.1/803.7/957.4 | 220.3 | 344.1 | pkg | 865.1/892.0/998.4 | 5 |
| continue | 1.5.47 | 1250.3/1268.6/1272.9 | 310.9 | 82.7 | pkg | 1044.6/1058.9/1066.7 | 5 |
| iflow cli | 0.5.19 | 1198.0/1206.2/1210.1 | 345.6 | 181.2 | pkg | 1097.0/1103.7/1108.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 135.7/153.8/155.2 | 97.5 | 207.4 | bin | 78.9/81.7/83.8 | 5 |

</details>

_Generated 2026-12-26T12:05:15Z on Linux x86_64 (7.0.0-1024-azure), load 1.24 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
