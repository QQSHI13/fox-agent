![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **48 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 21.3/22.3/23.2 | 59.5 | 117.3 | bin | 9.4/9.9/12.6 | 5 |
| claude code | 2.1.334 (Claude Code) | 189.5/189.8/198.4 | 176.5 | 417.2 | bin | 9.8/10.6/11.6 | 5 |
| codex | codex-cli 0.173.0 | 37.2/38.3/40.7 | 93.9 | 423.7 | pkg | 33.7/34.7/39.6 | 5 |
| jcode | jcode v1.4.0 (bd3c2a497) | 14.1/15.0/128.8 | 39.9 | 155.4 | bin | 13.5/13.9/14.0 | 5 |
| pi | 1.7.0 | 248.2/254.5/258.4 | 122.8 | 124.6 | pkg | 192.6/195.2/195.3 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 25.3/27.6/30.5 | 71.9 | 246.1 | bin | 9.1/10.8/11.1 | 5 |
| gemini cli | 0.72.0 | 1391.9/1411.8/1425.7 | 173.4 | 102.7 | pkg | 1312.8/1331.5/1332.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.119. | 489.9/497.1/686.7 | 374.5 | 236.0 | pkg | 93.5/99.6/99.8 | 5 |
| crush | crush version v0.104.0 | 270.9/302.4/514.3 | 160.0 | 143.3 | pkg | 132.7/133.4/134.2 | 5 |
| aider | aider 0.86.2 | 563.0/572.7/590.0 | 68.5 | 643.7 | pkg | 627.9/643.4/647.0 | 5 |
| amp | 0.0.1796212853-g1b567c (released 2026-12-02T12:00:53.000Z, 1 | 210.2/223.9/234.7 | 149.4 | 157.2 | bin | 197.9/214.7/219.6 | 5 |
| cursor-agent | 2026.12.02-5c6ebdc | 447.8/584.3/617.8 | 3.3 | 564.9 | pkg | 466.8/480.5/485.3 | 5 |
| qwen code | 0.29.2 | 377.4/388.7/588.1 | 258.6 | 302.4 | pkg | 31.1/36.3/38.4 | 5 |
| codebuff | 1.0.689 | 222.6/227.1/229.1 | 136.6 | 139.4 | bin | 230.3/244.7/245.2 | 5 |
| kilo code | 7.8.40 | 1733.8/1775.1/1892.6 | 890.5 | 733.3 | pkg | 654.1/660.0/664.1 | 5 |
| droid | 1.25.0 | 104.2/116.9/119.9 | 262.0 | 353.4 | bin | 103.5/105.1/107.2 | 5 |
| kimi code | 2.8.1 | 1046.0/1079.8/1293.5 | 381.4 | 194.2 | bin | 488.4/496.3/503.1 | 5 |
| devin | devin 3000.16.11 (75828d707425) | 28.2/51.6/61.4 | 79.5 | 268.8 | bin | 5.2/6.2/7.2 | 5 |
| cline | 3.0.76 | 980.6/994.5/1073.3 | 253.9 | 343.6 | pkg | 702.0/715.7/914.4 | 5 |
| continue | 1.5.47 | 1114.9/1117.4/1204.5 | 311.7 | 82.7 | pkg | 958.9/967.9/973.9 | 5 |
| iflow cli | 0.5.19 | 1091.2/1107.9/1158.2 | 339.8 | 180.4 | pkg | 1034.9/1052.8/1064.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 124.3/142.2/166.0 | 97.3 | 207.4 | bin | 71.2/74.5/76.8 | 5 |

</details>

_Generated 2026-12-02T13:39:42Z on Linux x86_64 (7.0.0-1020-azure), load 1.34 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
