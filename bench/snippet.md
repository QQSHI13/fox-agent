![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **77 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 21.7/29.4/32.6 | 47.3 | 97.1 | bin | 5.7/7.2/7.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 72.7/72.8/91.5 | 120.1 | 326.5 | bin | 7.7/10.0/10.6 | 5 |
| codex | codex-cli 0.180.0 | 36.9/37.3/43.3 | 120.4 | 436.4 | pkg | 36.7/39.1/41.4 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 13.3/14.2/16.7 | 41.8 | 170.5 | bin | 10.9/11.5/11.7 | 5 |
| pi | 1.12.0 | 268.5/271.2/276.7 | 125.8 | 125.1 | pkg | 191.2/203.7/208.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 18.3/19.0/22.4 | 50.8 | 162.4 | bin | 5.7/6.0/7.6 | 5 |
| gemini cli | 0.74.1 | 1351.0/1366.6/1370.0 | 154.9 | 126.1 | pkg | 1272.0/1292.8/1294.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 486.5/492.4/692.9 | 381.0 | 258.3 | pkg | 114.9/122.1/122.5 | 5 |
| crush | crush version v1.2.1 | 170.3/171.1/599.3 | 156.3 | 152.4 | pkg | 120.1/122.1/122.7 | 5 |
| aider | aider 0.86.2 | 541.4/546.4/549.3 | 68.6 | 643.7 | pkg | 631.1/647.1/647.8 | 5 |
| amp | 0.0.1798272050-g49ee87 (released 2026-12-26T08:00:50.000Z, 3 | 235.1/243.7/249.5 | 153.8 | 158.8 | bin | 222.0/223.2/235.3 | 5 |
| cursor-agent | 2026.12.23-045d656 | 441.7/639.7/651.5 | 3.4 | 527.8 | pkg | 477.1/487.7/487.9 | 5 |
| qwen code | 0.32.0 | 433.8/449.7/717.5 | 266.6 | 318.2 | pkg | 35.0/39.2/39.4 | 5 |
| codebuff | 1.0.689 | 252.9/254.5/267.8 | 139.2 | 139.4 | bin | 257.5/260.5/266.7 | 5 |
| kilo code | 7.11.3 | 2562.1/2613.9/2733.7 | 990.6 | 757.8 | pkg | 790.2/799.3/828.6 | 5 |
| droid | 1.42.0 | 214.7/225.6/246.7 | 237.3 | 183.8 | bin | 232.7/237.4/243.6 | 5 |
| kimi code | 2.11.0 | 1358.1/1440.4/1748.2 | 411.8 | 192.5 | bin | 550.7/561.9/577.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 29.4/52.4/64.3 | 80.6 | 281.1 | bin | 6.4/7.0/7.0 | 5 |
| cline | 3.0.77 | 722.1/733.2/743.5 | 222.0 | 344.1 | pkg | 833.3/872.5/952.8 | 5 |
| continue | 1.5.47 | 1139.8/1216.0/1235.2 | 317.0 | 82.7 | pkg | 942.7/966.2/970.7 | 5 |
| iflow cli | 0.5.19 | 1052.4/1054.9/1101.8 | 346.2 | 181.2 | pkg | 983.2/990.4/997.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 118.3/140.4/150.5 | 97.8 | 207.4 | bin | 72.6/74.8/76.8 | 5 |

</details>

_Generated 2026-12-26T12:02:41Z on Linux x86_64 (7.0.0-1024-azure), load 1.29 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
