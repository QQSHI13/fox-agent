![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **55 ms**, peak RSS **72 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 21.3/23.7/27.1 | 59.3 | 117.3 | bin | 7.9/8.3/9.3 | 5 |
| claude code | 2.1.337 (Claude Code) | 203.0/204.6/268.5 | 180.7 | 428.3 | bin | 11.8/12.0/12.8 | 5 |
| codex | codex-cli 0.174.0 | 37.2/37.7/37.9 | 113.5 | 409.6 | pkg | 34.7/36.6/37.2 | 5 |
| jcode | jcode v1.5.0 (bcbc2f5fd) | 14.8/16.7/41.9 | 39.1 | 158.6 | bin | 14.9/16.0/16.2 | 5 |
| pi | 1.8.0 | 225.2/231.2/248.0 | 120.7 | 125.5 | pkg | 165.3/167.7/170.3 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 26.4/27.9/28.7 | 71.8 | 246.1 | bin | 9.8/10.9/12.8 | 5 |
| gemini cli | 0.72.1 | 1199.6/1203.1/1234.0 | 154.1 | 126.1 | pkg | 1098.3/1134.5/1157.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.122. | 431.1/443.1/858.1 | 374.6 | 245.1 | pkg | 86.2/86.6/86.6 | 5 |
| crush | crush version v0.105.0 | 139.9/148.3/622.7 | 157.2 | 145.2 | pkg | 107.2/110.9/124.0 | 5 |
| aider | aider 0.86.2 | 468.1/489.2/499.4 | 68.4 | 643.7 | pkg | 650.5/758.0/768.3 | 5 |
| amp | 0.0.1796716835-g8f3db1 (released 2026-12-08T08:00:35.000Z, 2 | 202.1/207.1/210.5 | 150.1 | 158.1 | bin | 200.2/209.9/216.3 | 5 |
| cursor-agent | 2026.12.04-3564be9 | 376.6/516.3/527.9 | 3.4 | 566.1 | pkg | 385.9/410.3/410.8 | 5 |
| qwen code | 0.29.6 | 327.1/341.5/546.5 | 261.6 | 285.2 | pkg | 36.1/37.7/37.8 | 5 |
| codebuff | 1.0.689 | 200.9/201.1/207.9 | 138.9 | 139.4 | bin | 213.9/220.2/223.6 | 5 |
| kilo code | 7.8.40 | 1669.1/1740.5/1779.8 | 895.2 | 733.3 | pkg | 627.7/633.9/644.2 | 5 |
| droid | 1.29.0 | 93.7/110.7/117.8 | 279.0 | 381.8 | bin | 97.9/100.4/106.0 | 5 |
| kimi code | 2.9.1 | 1160.1/1219.4/1250.2 | 410.7 | 196.0 | bin | 462.6/471.3/472.4 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 33.1/46.7/52.4 | 80.0 | 269.2 | bin | 7.1/7.8/8.6 | 5 |
| cline | 3.0.76 | 945.9/970.2/1030.0 | 253.5 | 344.3 | pkg | 669.8/678.2/683.6 | 5 |
| continue | 1.5.47 | 1126.2/1189.8/1309.1 | 312.8 | 82.7 | pkg | 843.1/897.6/909.1 | 5 |
| iflow cli | 0.5.19 | 944.2/1000.7/1014.3 | 339.8 | 180.4 | pkg | 887.1/931.2/931.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 106.1/128.5/148.7 | 97.6 | 207.4 | bin | 64.9/69.0/69.3 | 5 |

</details>

_Generated 2026-12-08T11:00:57Z on Linux x86_64 (7.0.0-1020-azure), load 1.57 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
