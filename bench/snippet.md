![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **91 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 23.3/24.2/33.5 | 49.3 | 98.6 | bin | 7.1/9.1/9.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 78.5/80.0/89.5 | 120.5 | 326.5 | bin | 10.3/11.4/12.9 | 5 |
| codex | codex-cli 0.180.0 | 42.5/42.9/43.9 | 120.4 | 436.4 | pkg | 39.4/41.1/46.1 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.3/15.7/104.7 | 36.5 | 164.1 | bin | 13.8/14.4/14.9 | 5 |
| pi | 1.12.0 | 316.4/317.9/322.7 | 126.8 | 125.5 | pkg | 242.9/248.5/250.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.5, Pi 1.12.0, linux-x64, JIT off | 19.3/21.5/22.3 | 50.1 | 162.5 | bin | 8.1/9.4/9.4 | 5 |
| gemini cli | 0.74.1 | 1666.8/1674.1/1687.2 | 158.0 | 126.1 | pkg | 1576.8/1587.5/1604.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 535.8/548.5/755.3 | 379.7 | 258.3 | pkg | 128.4/129.8/130.9 | 5 |
| crush | crush version v1.2.1 | 190.3/193.3/372.3 | 162.9 | 152.4 | pkg | 141.9/142.4/143.2 | 5 |
| aider | aider 0.86.2 | 704.9/708.8/712.7 | 68.5 | 643.7 | pkg | 762.9/767.2/767.7 | 5 |
| amp | 0.0.1798891237-g792894 (released 2027-01-02T12:00:37.000Z, 3 | 262.6/274.8/290.9 | 154.3 | 158.9 | bin | 251.8/271.6/278.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 481.1/763.6/770.0 | 3.3 | 528.6 | pkg | 505.5/531.0/534.7 | 5 |
| qwen code | 0.36.1 | 536.2/542.0/843.7 | 249.0 | 288.8 | pkg | 37.6/38.0/38.1 | 5 |
| codebuff | 1.0.689 | 270.2/278.0/295.1 | 138.9 | 139.4 | bin | 283.9/286.5/293.3 | 5 |
| kilo code | 7.11.5 | 2794.8/2843.8/3017.9 | 992.6 | 759.6 | pkg | 829.9/841.3/841.6 | 5 |
| droid | 1.44.1 | 238.0/240.1/251.6 | 239.7 | 183.7 | bin | 244.1/251.7/257.9 | 5 |
| kimi code | 2.12.0 | 91.1/97.2/102.9 | 323.3 | 207.0 | bin | 302.5/310.5/311.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 43.0/63.3/67.6 | 79.9 | 281.1 | bin | 6.0/6.4/7.1 | 5 |
| cline | 3.0.77 | 793.1/805.1/817.4 | 219.7 | 344.5 | pkg | 893.3/924.5/1170.4 | 5 |
| continue | 1.5.47 | 1335.3/1369.0/1370.4 | 315.6 | 82.7 | pkg | 1116.8/1141.6/1164.7 | 5 |
| iflow cli | 0.5.19 | 1308.6/1313.5/1324.5 | 347.7 | 181.0 | pkg | 1230.2/1233.5/1235.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 135.8/160.8/178.2 | 97.7 | 207.4 | bin | 80.1/82.2/84.1 | 5 |

</details>

_Generated 2027-01-02T12:36:12Z on Linux x86_64 (7.0.0-1024-azure), load 1.1 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
