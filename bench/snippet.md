![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **122 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 27.0/33.5/39.2 | 48.7 | 98.5 | bin | 8.4/8.8/11.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 91.9/107.0/113.9 | 119.8 | 326.5 | bin | 10.9/13.1/14.3 | 5 |
| codex | codex-cli 0.180.0 | 47.6/50.7/66.7 | 134.6 | 436.4 | pkg | 46.4/51.5/55.4 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.0/16.6/169.5 | 41.2 | 164.1 | bin | 14.1/14.8/15.6 | 5 |
| pi | 1.12.0 | 332.8/375.1/398.2 | 127.6 | 125.5 | pkg | 261.7/276.3/283.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 22.2/24.6/31.7 | 50.2 | 162.5 | bin | 9.9/11.8/11.9 | 5 |
| gemini cli | 0.74.1 | 1809.3/1848.9/1874.2 | 156.7 | 126.1 | pkg | 1645.2/1750.5/1785.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 671.0/705.4/843.3 | 383.5 | 258.3 | pkg | 149.9/161.2/163.3 | 5 |
| crush | crush version v1.2.1 | 196.4/202.5/735.7 | 158.3 | 152.4 | pkg | 142.8/143.6/143.8 | 5 |
| aider | aider 0.86.2 | 708.5/722.9/740.5 | 68.4 | 643.7 | pkg | 836.2/842.2/844.4 | 5 |
| amp | 0.0.1798833632-g0d2a81 (released 2027-01-01T20:00:32.000Z, 3 | 292.2/307.7/330.6 | 154.4 | 158.9 | bin | 288.8/305.5/321.8 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 513.4/779.2/856.0 | 3.2 | 528.6 | pkg | 542.8/550.5/550.8 | 5 |
| qwen code | 0.36.0 | 548.0/559.8/911.8 | 247.5 | 287.9 | pkg | 38.9/41.3/41.6 | 5 |
| codebuff | 1.0.689 | 307.2/317.0/333.4 | 139.4 | 139.4 | bin | 314.4/319.9/326.8 | 5 |
| kilo code | 7.11.5 | 3210.4/3389.2/3618.4 | 984.7 | 759.6 | pkg | 967.5/987.6/988.3 | 5 |
| droid | 1.44.1 | 269.6/290.7/312.6 | 238.5 | 183.7 | bin | 266.1/279.1/286.8 | 5 |
| kimi code | 2.12.0 | 99.3/101.7/110.7 | 323.3 | 207.0 | bin | 341.9/351.1/353.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 33.4/70.8/77.5 | 81.3 | 281.1 | bin | 7.6/9.1/9.5 | 5 |
| cline | 3.0.77 | 877.7/893.0/916.2 | 222.0 | 344.5 | pkg | 996.6/1020.6/1035.3 | 5 |
| continue | 1.5.47 | 1534.4/1552.2/1624.3 | 315.1 | 82.7 | pkg | 1182.3/1222.9/1245.4 | 5 |
| iflow cli | 0.5.19 | 1306.9/1324.1/1335.2 | 345.4 | 181.0 | pkg | 1275.7/1328.8/1361.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 141.9/172.1/219.4 | 97.6 | 207.4 | bin | 86.0/90.2/92.1 | 5 |

</details>

_Generated 2027-01-01T23:06:24Z on Linux x86_64 (7.0.0-1024-azure), load 1.28 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
