![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **67 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 21.7/23.3/29.0 | 48.5 | 98.3 | bin | 6.9/8.0/8.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 73.0/74.3/324.1 | 119.9 | 326.5 | bin | 10.5/11.4/11.7 | 5 |
| codex | codex-cli 0.180.0 | 40.0/40.3/41.6 | 135.3 | 436.4 | pkg | 36.3/39.2/39.9 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 14.0/14.1/14.5 | 40.1 | 159.8 | bin | 13.6/13.7/13.8 | 5 |
| pi | 1.12.0 | 260.5/263.6/266.5 | 125.0 | 125.4 | pkg | 201.3/209.7/220.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 18.2/21.2/22.6 | 50.2 | 162.5 | bin | 6.9/7.8/8.2 | 5 |
| gemini cli | 0.74.1 | 1354.5/1382.6/1398.9 | 154.4 | 126.1 | pkg | 1281.8/1295.3/1302.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 469.0/509.8/677.6 | 382.1 | 258.3 | pkg | 108.7/111.2/112.7 | 5 |
| crush | crush version v1.2.1 | 166.0/168.3/464.0 | 163.0 | 152.4 | pkg | 121.1/126.7/127.0 | 5 |
| aider | aider 0.86.2 | 578.2/582.7/601.2 | 68.4 | 643.7 | pkg | 701.4/743.9/759.9 | 5 |
| amp | 0.0.1798704040-gbe0e13 (released 2026-12-31T08:00:40.000Z, 3 | 216.7/220.6/237.8 | 154.0 | 158.9 | bin | 214.6/219.2/224.6 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 415.3/634.7/644.7 | 3.4 | 528.6 | pkg | 425.1/443.0/453.3 | 5 |
| qwen code | 0.35.1 | 484.7/493.9/757.1 | 259.3 | 287.0 | pkg | 34.6/35.7/38.0 | 5 |
| codebuff | 1.0.689 | 235.2/244.3/256.5 | 139.1 | 139.4 | bin | 255.5/256.9/257.3 | 5 |
| kilo code | 7.11.3 | 2491.2/2559.0/2730.6 | 1038.3 | 757.8 | pkg | 686.9/734.2/734.8 | 5 |
| droid | 1.44.1 | 211.6/215.7/224.7 | 239.5 | 183.7 | bin | 209.3/218.8/239.9 | 5 |
| kimi code | 2.12.0 | 80.9/83.5/86.5 | 299.7 | 207.0 | bin | 271.2/274.1/297.1 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 35.3/51.9/56.7 | 80.5 | 281.1 | bin | 6.9/7.0/10.2 | 5 |
| cline | 3.0.77 | 649.5/662.3/684.2 | 221.9 | 344.5 | pkg | 757.7/809.7/812.1 | 5 |
| continue | 1.5.47 | 1228.2/1262.1/1318.7 | 311.1 | 82.7 | pkg | 950.8/953.9/983.6 | 5 |
| iflow cli | 0.5.19 | 1051.4/1082.0/1100.5 | 345.0 | 181.0 | pkg | 998.2/1007.4/1017.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 114.4/125.1/128.9 | 97.6 | 207.4 | bin | 65.6/67.8/68.3 | 5 |

</details>

_Generated 2026-12-31T11:37:07Z on Linux x86_64 (7.0.0-1024-azure), load 1.07 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
