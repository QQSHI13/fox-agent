![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **62 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 25.5/28.3/37.3 | 59.4 | 117.3 | bin | 8.2/10.7/11.8 | 5 |
| claude code | 2.1.336 (Claude Code) | 220.3/232.4/246.6 | 180.3 | 425.9 | bin | 12.3/13.2/14.3 | 5 |
| codex | codex-cli 0.174.0 | 43.3/44.6/45.5 | 112.4 | 409.6 | pkg | 41.9/44.8/47.9 | 5 |
| jcode | jcode v1.4.0 (bd3c2a497) | 16.3/16.6/866.9 | 35.3 | 155.4 | bin | 14.9/16.2/16.7 | 5 |
| pi | 1.8.0 | 317.3/319.8/322.6 | 120.3 | 127.2 | pkg | 241.6/243.3/245.3 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 29.1/31.7/35.3 | 71.9 | 246.1 | bin | 10.9/12.6/13.9 | 5 |
| gemini cli | 0.72.0 | 1701.3/1716.0/1720.8 | 154.0 | 102.7 | pkg | 1614.4/1620.3/1630.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.120. | 581.4/662.6/891.9 | 369.1 | 237.3 | pkg | 110.3/114.8/117.5 | 5 |
| crush | crush version v0.105.0 | 192.2/196.2/483.9 | 157.0 | 145.2 | pkg | 154.6/158.5/168.3 | 5 |
| aider | aider 0.86.2 | 717.1/725.9/738.5 | 68.5 | 643.7 | pkg | 785.4/801.3/811.1 | 5 |
| amp | 0.0.1796389827-ge331e4 (released 2026-12-04T13:10:27.000Z, 1 | 257.2/266.7/280.7 | 149.7 | 157.8 | bin | 240.6/256.3/256.8 | 5 |
| cursor-agent | 2026.12.02-8b70b6c | 540.7/751.1/766.4 | 3.4 | 565.0 | pkg | 554.1/572.8/584.5 | 5 |
| qwen code | 0.29.4 | 529.0/535.5/783.0 | 260.9 | 304.6 | pkg | 40.0/42.8/44.3 | 5 |
| codebuff | 1.0.689 | 280.1/286.8/298.8 | 136.2 | 139.4 | bin | 289.4/291.1/293.6 | 5 |
| kilo code | 7.8.40 | 2299.7/2368.6/2419.1 | 900.5 | 733.3 | pkg | 830.9/846.1/860.1 | 5 |
| droid | 1.27.0 | 138.4/148.3/163.3 | 264.9 | 355.9 | bin | 129.7/135.9/141.7 | 5 |
| kimi code | 2.9.0 | 1514.2/1620.4/1694.4 | 408.0 | 196.0 | bin | 685.7/698.3/715.8 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 38.3/64.6/65.7 | 78.7 | 269.2 | bin | 7.8/8.3/8.4 | 5 |
| cline | 3.0.76 | 1188.7/1209.3/1270.6 | 253.0 | 344.2 | pkg | 869.8/889.7/891.1 | 5 |
| continue | 1.5.47 | 1356.0/1396.5/1416.6 | 312.2 | 82.7 | pkg | 1178.8/1184.2/1193.1 | 5 |
| iflow cli | 0.5.19 | 1340.1/1345.8/1372.0 | 340.7 | 180.4 | pkg | 1254.1/1292.9/1303.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 139.8/171.8/174.8 | 97.7 | 207.4 | bin | 81.8/86.5/87.8 | 5 |

</details>

_Generated 2026-12-04T14:17:38Z on Linux x86_64 (7.0.0-1020-azure), load 1.16 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
