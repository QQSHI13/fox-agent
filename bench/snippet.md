![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **75 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 23.3/28.5/29.9 | 49.2 | 98.6 | bin | 8.3/10.0/10.3 | 5 |
| claude code | 2.1.358 (Claude Code) | 80.1/84.5/89.3 | 120.4 | 326.5 | bin | 10.0/10.8/11.1 | 5 |
| codex | codex-cli 0.180.0 | 44.5/45.9/46.1 | 119.8 | 436.4 | pkg | 41.3/42.1/42.6 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.7/15.5/17.9 | 40.7 | 164.1 | bin | 13.6/13.9/14.2 | 5 |
| pi | 1.12.0 | 316.8/320.8/326.1 | 126.3 | 125.5 | pkg | 243.2/246.8/247.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.3/21.3/21.4 | 50.2 | 162.5 | bin | 6.4/7.8/10.4 | 5 |
| gemini cli | 0.74.1 | 1674.7/1687.8/1723.4 | 157.4 | 126.1 | pkg | 1592.2/1599.8/1600.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 554.1/621.9/754.5 | 383.8 | 258.3 | pkg | 131.0/133.2/137.2 | 5 |
| crush | crush version v1.2.1 | 192.0/193.2/598.5 | 161.7 | 152.4 | pkg | 154.2/162.9/167.8 | 5 |
| aider | aider 0.86.2 | 707.9/718.1/729.1 | 68.4 | 643.7 | pkg | 773.4/775.6/777.8 | 5 |
| amp | 0.0.1798876844-gdcbf91 (released 2027-01-02T08:00:44.000Z, 5 | 267.2/274.2/282.2 | 152.9 | 158.9 | bin | 268.6/273.3/277.8 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 501.5/756.0/791.9 | 3.0 | 528.6 | pkg | 531.5/539.4/553.4 | 5 |
| qwen code | 0.36.1 | 535.3/563.9/843.4 | 247.7 | 288.8 | pkg | 37.3/38.8/40.5 | 5 |
| codebuff | 1.0.689 | 273.0/278.7/293.0 | 139.0 | 139.4 | bin | 287.9/300.7/306.2 | 5 |
| kilo code | 7.11.5 | 2782.0/2902.4/3048.9 | 995.4 | 759.6 | pkg | 847.9/858.6/871.2 | 5 |
| droid | 1.44.1 | 239.4/241.7/258.2 | 239.0 | 183.7 | bin | 240.1/262.7/263.4 | 5 |
| kimi code | 2.12.0 | 91.2/95.5/100.9 | 323.3 | 207.0 | bin | 306.3/309.1/310.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 38.3/63.6/70.7 | 80.2 | 281.1 | bin | 7.2/8.7/9.5 | 5 |
| cline | 3.0.77 | 792.9/811.7/845.6 | 221.5 | 344.5 | pkg | 892.7/950.9/977.3 | 5 |
| continue | 1.5.47 | 1349.1/1370.3/1407.0 | 314.6 | 82.7 | pkg | 1139.7/1144.2/1149.3 | 5 |
| iflow cli | 0.5.19 | 1323.5/1331.0/1340.3 | 345.9 | 181.0 | pkg | 1237.1/1239.9/1243.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 139.3/153.7/169.3 | 97.5 | 207.4 | bin | 83.7/88.2/90.8 | 5 |

</details>

_Generated 2027-01-02T08:55:53Z on Linux x86_64 (7.0.0-1024-azure), load 1.05 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
