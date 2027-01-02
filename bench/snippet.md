![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **77 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 24.5/28.4/32.4 | 49.3 | 98.6 | bin | 8.3/9.0/10.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 79.4/82.8/92.8 | 120.4 | 326.5 | bin | 10.8/12.0/12.1 | 5 |
| codex | codex-cli 0.180.0 | 43.2/44.2/48.7 | 120.5 | 436.4 | pkg | 40.0/42.7/44.2 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.6/16.1/39.3 | 41.1 | 164.1 | bin | 14.1/14.5/14.7 | 5 |
| pi | 1.12.0 | 324.7/333.9/336.3 | 126.7 | 125.5 | pkg | 252.4/256.1/257.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 21.4/22.8/26.0 | 50.3 | 162.5 | bin | 6.9/8.8/10.7 | 5 |
| gemini cli | 0.74.1 | 1718.3/1731.4/1762.9 | 157.2 | 126.1 | pkg | 1642.4/1647.3/1686.2 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 554.3/617.4/807.2 | 382.5 | 258.3 | pkg | 130.8/133.9/136.2 | 5 |
| crush | crush version v1.2.1 | 193.5/196.0/515.0 | 164.4 | 152.4 | pkg | 142.4/147.1/157.4 | 5 |
| aider | aider 0.86.2 | 716.3/728.8/736.4 | 68.4 | 643.7 | pkg | 797.8/804.4/820.7 | 5 |
| amp | 0.0.1798862442-gad6b5a (released 2027-01-02T04:00:42.000Z, 1 | 273.9/282.5/298.3 | 153.2 | 158.9 | bin | 274.6/288.6/295.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 508.2/776.0/784.9 | 3.2 | 528.6 | pkg | 525.8/539.3/552.0 | 5 |
| qwen code | 0.36.1 | 541.1/573.7/860.0 | 247.2 | 288.8 | pkg | 37.0/38.1/38.5 | 5 |
| codebuff | 1.0.689 | 273.7/280.8/282.0 | 139.0 | 139.4 | bin | 281.7/288.3/294.7 | 5 |
| kilo code | 7.11.5 | 2847.9/2953.5/3050.9 | 986.6 | 759.6 | pkg | 837.3/858.5/859.6 | 5 |
| droid | 1.44.1 | 240.3/241.8/262.7 | 238.5 | 183.7 | bin | 235.9/255.4/255.9 | 5 |
| kimi code | 2.12.0 | 92.7/101.5/107.2 | 323.5 | 207.0 | bin | 313.0/319.4/321.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 39.3/66.3/70.6 | 80.1 | 281.1 | bin | 7.5/7.9/9.4 | 5 |
| cline | 3.0.77 | 803.6/818.7/833.8 | 223.6 | 344.5 | pkg | 895.6/927.4/1067.9 | 5 |
| continue | 1.5.47 | 1378.6/1422.3/1470.5 | 314.6 | 82.7 | pkg | 1172.5/1195.3/1221.3 | 5 |
| iflow cli | 0.5.19 | 1343.1/1349.9/1378.6 | 348.0 | 181.0 | pkg | 1254.8/1259.9/1295.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 141.5/157.4/167.6 | 97.7 | 207.4 | bin | 82.8/88.0/89.7 | 5 |

</details>

_Generated 2027-01-02T05:36:30Z on Linux x86_64 (7.0.0-1024-azure), load 1.05 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
