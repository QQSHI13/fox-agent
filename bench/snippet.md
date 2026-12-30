![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **84 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 24.4/27.7/37.9 | 48.8 | 98.3 | bin | 8.5/10.6/10.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 79.5/79.9/90.2 | 120.2 | 326.5 | bin | 10.4/11.1/11.6 | 5 |
| codex | codex-cli 0.180.0 | 43.7/44.6/45.2 | 119.1 | 436.4 | pkg | 40.0/40.4/42.8 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 14.5/15.0/27.9 | 40.8 | 159.8 | bin | 13.6/13.8/14.3 | 5 |
| pi | 1.12.0 | 314.6/320.4/328.2 | 123.1 | 125.4 | pkg | 241.3/243.8/253.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 21.1/21.4/22.5 | 50.0 | 162.5 | bin | 7.8/9.1/9.4 | 5 |
| gemini cli | 0.74.1 | 1683.6/1690.8/1704.0 | 157.7 | 126.1 | pkg | 1594.0/1629.9/1688.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 554.7/585.8/806.6 | 381.5 | 258.3 | pkg | 130.3/131.8/133.3 | 5 |
| crush | crush version v1.2.1 | 192.9/196.3/367.4 | 162.9 | 152.4 | pkg | 143.0/147.4/148.3 | 5 |
| aider | aider 0.86.2 | 717.3/731.1/732.2 | 68.5 | 643.7 | pkg | 787.5/795.9/797.3 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 1 | 263.0/273.6/283.7 | 152.9 | 158.8 | bin | 257.7/265.0/278.7 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 507.5/769.1/783.8 | 3.5 | 528.6 | pkg | 516.4/537.6/540.8 | 5 |
| qwen code | 0.35.0 | 599.2/608.1/888.3 | 254.8 | 286.4 | pkg | 37.7/39.3/40.6 | 5 |
| codebuff | 1.0.689 | 280.5/288.9/321.3 | 139.3 | 139.4 | bin | 288.8/298.6/301.0 | 5 |
| kilo code | 7.11.3 | 2897.2/2964.0/3007.5 | 988.1 | 757.8 | pkg | 837.7/850.9/855.2 | 5 |
| droid | 1.42.0 | 237.2/247.5/266.6 | 239.2 | 183.8 | bin | 250.4/258.1/263.8 | 5 |
| kimi code | 2.12.0 | 94.0/97.5/108.3 | 323.4 | 207.0 | bin | 313.6/316.0/320.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 35.4/63.8/80.1 | 80.1 | 281.1 | bin | 6.3/8.1/9.6 | 5 |
| cline | 3.0.77 | 806.3/816.9/860.6 | 222.0 | 344.4 | pkg | 914.9/961.3/1193.8 | 5 |
| continue | 1.5.47 | 1356.6/1373.0/1482.9 | 313.9 | 82.7 | pkg | 1136.0/1184.0/1193.4 | 5 |
| iflow cli | 0.5.19 | 1335.4/1337.1/1368.6 | 342.8 | 181.0 | pkg | 1246.2/1257.9/1269.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 148.8/160.7/170.8 | 97.6 | 207.4 | bin | 87.0/90.0/91.5 | 5 |

</details>

_Generated 2026-12-30T13:16:30Z on Linux x86_64 (7.0.0-1024-azure), load 1.49 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
