![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **82 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 24.1/25.5/29.3 | 49.0 | 98.2 | bin | 7.9/8.5/8.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 80.8/84.0/91.4 | 119.9 | 326.5 | bin | 10.0/12.2/12.8 | 5 |
| codex | codex-cli 0.180.0 | 44.2/45.0/45.4 | 120.5 | 436.4 | pkg | 42.4/43.9/49.4 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 15.1/15.8/19.7 | 40.6 | 159.8 | bin | 15.2/15.6/17.2 | 5 |
| pi | 1.12.0 | 316.9/325.1/337.4 | 124.3 | 125.1 | pkg | 239.9/241.6/242.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 20.1/21.7/26.4 | 50.8 | 162.4 | bin | 10.3/10.8/11.4 | 5 |
| gemini cli | 0.74.1 | 1692.8/1710.9/1734.8 | 157.6 | 126.1 | pkg | 1619.7/1626.5/1667.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 561.6/616.3/808.9 | 382.1 | 258.3 | pkg | 134.2/135.8/138.3 | 5 |
| crush | crush version v1.2.1 | 199.4/203.3/373.4 | 163.4 | 152.4 | pkg | 151.2/154.5/155.0 | 5 |
| aider | aider 0.86.2 | 726.5/746.8/803.7 | 68.4 | 643.7 | pkg | 815.1/846.2/878.4 | 5 |
| amp | 0.0.1798344042-g4c85a9 (released 2026-12-27T04:00:42.000Z, 3 | 278.9/300.1/324.6 | 151.6 | 158.8 | bin | 273.1/280.0/280.1 | 5 |
| cursor-agent | 2026.12.23-045d656 | 589.9/807.4/826.4 | 3.5 | 527.8 | pkg | 600.0/623.0/643.4 | 5 |
| qwen code | 0.32.0 | 594.8/624.0/960.7 | 264.4 | 318.2 | pkg | 42.3/43.4/44.6 | 5 |
| codebuff | 1.0.689 | 294.4/302.3/308.0 | 139.2 | 139.4 | bin | 307.1/319.8/328.8 | 5 |
| kilo code | 7.11.3 | 3084.4/3088.2/3164.6 | 990.2 | 757.8 | pkg | 846.3/923.2/925.9 | 5 |
| droid | 1.42.0 | 245.8/262.2/278.3 | 241.5 | 183.8 | bin | 261.4/271.8/275.9 | 5 |
| kimi code | 2.11.0 | 1498.9/1731.1/1754.4 | 410.7 | 192.5 | bin | 717.1/728.0/728.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 48.9/66.3/70.2 | 80.1 | 281.1 | bin | 7.1/7.7/8.7 | 5 |
| cline | 3.0.77 | 829.3/835.4/881.1 | 220.3 | 344.1 | pkg | 1014.4/1090.6/1282.7 | 5 |
| continue | 1.5.47 | 1499.3/1540.4/1597.6 | 314.1 | 82.7 | pkg | 1193.6/1224.3/1261.2 | 5 |
| iflow cli | 0.5.19 | 1407.8/1442.3/1482.6 | 344.7 | 181.0 | pkg | 1305.7/1355.2/1374.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 144.1/173.4/180.7 | 97.8 | 207.4 | bin | 90.6/95.5/97.4 | 5 |

</details>

_Generated 2026-12-27T07:49:11Z on Linux x86_64 (7.0.0-1024-azure), load 0.99 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
