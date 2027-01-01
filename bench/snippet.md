![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **82 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 24.1/24.3/34.2 | 48.9 | 98.4 | bin | 9.8/10.6/12.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 82.2/82.6/94.3 | 120.4 | 326.5 | bin | 10.7/12.2/12.3 | 5 |
| codex | codex-cli 0.180.0 | 42.6/44.8/45.5 | 120.6 | 436.4 | pkg | 41.2/43.2/43.8 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 14.9/15.2/256.4 | 40.5 | 159.8 | bin | 14.0/14.1/14.2 | 5 |
| pi | 1.12.0 | 318.6/325.4/327.8 | 126.7 | 125.5 | pkg | 251.2/252.0/253.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 19.5/21.8/22.7 | 50.2 | 162.5 | bin | 7.3/8.8/10.7 | 5 |
| gemini cli | 0.74.1 | 1700.6/1707.0/1713.4 | 157.5 | 126.1 | pkg | 1608.3/1627.0/1645.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 615.5/623.4/769.4 | 382.8 | 258.3 | pkg | 132.3/133.6/138.4 | 5 |
| crush | crush version v1.2.1 | 194.9/197.3/493.0 | 163.6 | 152.4 | pkg | 147.0/147.9/150.3 | 5 |
| aider | aider 0.86.2 | 715.4/720.9/731.2 | 68.4 | 643.7 | pkg | 784.7/805.4/808.8 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 4 | 264.7/281.9/285.9 | 153.9 | 158.9 | bin | 250.9/258.2/271.2 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 495.0/765.2/799.3 | 3.2 | 528.6 | pkg | 539.8/552.5/553.4 | 5 |
| qwen code | 0.35.1 | 592.1/596.2/888.0 | 255.0 | 287.0 | pkg | 38.0/38.6/39.5 | 5 |
| codebuff | 1.0.689 | 275.1/281.6/300.7 | 139.2 | 139.4 | bin | 283.8/293.1/300.6 | 5 |
| kilo code | 7.11.3 | 2878.8/2891.6/2969.2 | 992.0 | 757.8 | pkg | 836.4/842.4/843.9 | 5 |
| droid | 1.44.1 | 242.4/245.9/255.1 | 239.1 | 183.7 | bin | 252.0/255.1/256.5 | 5 |
| kimi code | 2.12.0 | 93.9/96.2/104.2 | 322.8 | 207.0 | bin | 314.5/323.8/324.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 41.7/61.3/62.9 | 80.3 | 281.1 | bin | 6.3/7.6/9.0 | 5 |
| cline | 3.0.77 | 797.1/824.6/833.2 | 221.4 | 344.5 | pkg | 885.9/937.9/938.6 | 5 |
| continue | 1.5.47 | 1368.4/1396.8/1411.2 | 315.0 | 82.7 | pkg | 1155.0/1202.5/1208.6 | 5 |
| iflow cli | 0.5.19 | 1326.8/1336.6/1347.4 | 347.8 | 181.0 | pkg | 1234.0/1236.6/1244.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 137.6/168.5/177.4 | 97.6 | 207.4 | bin | 83.4/88.5/89.8 | 5 |

</details>

_Generated 2027-01-01T04:18:09Z on Linux x86_64 (7.0.0-1024-azure), load 1.44 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
