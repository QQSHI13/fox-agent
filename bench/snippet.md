![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **73 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 22.8/23.5/28.8 | 48.1 | 97.1 | bin | 6.4/7.7/8.3 | 5 |
| claude code | 2.1.358 (Claude Code) | 76.2/78.7/88.4 | 120.0 | 326.5 | bin | 7.6/8.7/9.3 | 5 |
| codex | codex-cli 0.180.0 | 40.2/41.0/45.9 | 119.7 | 436.4 | pkg | 36.2/37.8/43.1 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 14.5/15.2/128.7 | 41.2 | 170.5 | bin | 11.4/12.4/12.6 | 5 |
| pi | 1.12.0 | 292.9/296.3/301.1 | 125.4 | 125.1 | pkg | 227.9/230.4/231.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 18.7/20.5/21.9 | 50.9 | 162.4 | bin | 5.2/7.3/7.4 | 5 |
| gemini cli | 0.74.1 | 1494.4/1496.7/1521.8 | 156.5 | 126.1 | pkg | 1403.8/1412.6/1428.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 513.6/532.0/748.3 | 382.5 | 258.3 | pkg | 124.9/127.7/128.4 | 5 |
| crush | crush version v1.2.1 | 185.6/187.1/649.5 | 157.9 | 152.4 | pkg | 132.9/135.8/138.4 | 5 |
| aider | aider 0.86.2 | 638.0/638.9/642.5 | 68.4 | 643.7 | pkg | 722.9/731.1/731.9 | 5 |
| amp | 0.0.1798257650-gc3bb75 (released 2026-12-26T04:00:50.000Z, 2 | 257.9/267.4/281.7 | 153.2 | 158.8 | bin | 244.1/250.2/255.2 | 5 |
| cursor-agent | 2026.12.23-045d656 | 532.1/698.1/710.1 | 3.3 | 527.8 | pkg | 562.8/589.2/611.1 | 5 |
| qwen code | 0.31.1 | 469.4/473.7/787.0 | 266.0 | 315.5 | pkg | 35.7/38.4/38.5 | 5 |
| codebuff | 1.0.689 | 285.2/291.8/301.4 | 139.7 | 139.4 | bin | 294.6/297.2/298.7 | 5 |
| kilo code | 7.11.3 | 2908.1/2952.1/2971.9 | 999.3 | 757.8 | pkg | 888.6/895.1/895.5 | 5 |
| droid | 1.42.0 | 244.0/264.9/275.9 | 240.5 | 183.8 | bin | 253.5/259.0/267.8 | 5 |
| kimi code | 2.11.0 | 1430.1/1522.9/1584.1 | 410.8 | 192.5 | bin | 627.9/637.4/659.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.6/68.4/73.9 | 80.7 | 281.1 | bin | 6.0/7.0/7.4 | 5 |
| cline | 3.0.77 | 802.2/813.8/820.6 | 220.5 | 344.1 | pkg | 931.6/985.3/1250.9 | 5 |
| continue | 1.5.47 | 1279.8/1328.7/1349.3 | 310.9 | 82.7 | pkg | 1037.4/1068.1/1077.3 | 5 |
| iflow cli | 0.5.19 | 1194.9/1203.0/1220.4 | 344.7 | 181.2 | pkg | 1109.1/1123.7/1127.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 133.8/163.1/167.5 | 98.0 | 207.4 | bin | 78.9/80.2/81.8 | 5 |

</details>

_Generated 2026-12-26T04:25:03Z on Linux x86_64 (7.0.0-1024-azure), load 1.27 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
