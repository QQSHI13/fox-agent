![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **56 ms**, peak RSS **72 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 25.1/27.3/31.2 | 59.5 | 117.3 | bin | 9.5/10.4/11.4 | 5 |
| claude code | 2.1.346 (Claude Code) | 75.8/82.8/88.9 | 121.4 | 305.5 | bin | 11.5/12.5/12.7 | 5 |
| codex | codex-cli 0.177.4 | 43.1/43.4/48.6 | 127.7 | 419.5 | pkg | 39.7/40.3/46.2 | 5 |
| jcode | jcode v1.7.0 (ffb2574f5) | 15.7/16.2/16.4 | 39.9 | 165.1 | bin | 14.5/15.6/16.2 | 5 |
| pi | 1.10.0 | 318.9/323.4/361.3 | 119.9 | 126.3 | pkg | 240.7/254.1/260.6 | 5 |
| pi-bolt | 1.10.0 (Pi-Bolt 1.4.9, linux-x64, JIT off) | 29.2/33.4/38.6 | 72.1 | 250.4 | bin | 8.6/9.5/9.7 | 5 |
| gemini cli | 0.73.0 | 1680.0/1694.2/1710.6 | 150.9 | 102.7 | pkg | 1596.0/1598.6/1608.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.125. | 581.3/620.7/788.0 | 389.0 | 249.4 | pkg | 130.7/130.9/133.6 | 5 |
| crush | crush version v1.0.0 | 187.3/190.7/1679.0 | 159.5 | 147.5 | pkg | 154.6/158.6/160.9 | 5 |
| aider | aider 0.86.2 | 717.8/720.5/725.8 | 68.5 | 643.7 | pkg | 785.5/797.9/802.3 | 5 |
| amp | 0.0.1797134443-g419ea7 (released 2026-12-13T04:00:43.000Z, 6 | 255.7/260.0/277.4 | 150.8 | 157.8 | bin | 245.0/245.3/252.0 | 5 |
| cursor-agent | 2026.12.10-bbb5732 | 549.7/726.9/767.6 | 3.2 | 515.9 | pkg | 556.7/584.5/588.4 | 5 |
| qwen code | 0.29.10 | 528.7/538.5/809.0 | 264.5 | 282.7 | pkg | 40.9/44.7/45.7 | 5 |
| codebuff | 1.0.689 | 281.0/283.9/287.6 | 136.1 | 139.4 | bin | 288.0/296.6/304.4 | 5 |
| kilo code | 7.8.40 | 2248.6/2305.6/2375.8 | 897.3 | 733.3 | pkg | 818.8/827.2/830.4 | 5 |
| droid | 1.33.0 | 145.8/157.9/176.6 | 282.0 | 393.7 | bin | 143.8/155.3/156.1 | 5 |
| kimi code | 2.10.0 | 1579.8/1642.2/1765.2 | 409.2 | 195.2 | bin | 652.8/711.2/717.9 | 5 |
| devin | devin 3000.17.16 (fd34b432f577) | 35.3/62.9/72.9 | 79.3 | 263.5 | bin | 7.5/8.8/10.6 | 5 |
| cline | 3.0.76 | 1467.2/1495.7/1639.2 | 253.9 | 345.0 | pkg | 1010.3/1021.2/1087.9 | 5 |
| continue | 1.5.47 | 1655.4/1667.7/1681.7 | 311.7 | 82.7 | pkg | 1143.4/1203.5/1240.2 | 5 |
| iflow cli | 0.5.19 | 1332.3/1335.8/1409.9 | 340.3 | 180.5 | pkg | 1243.0/1247.7/1257.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 138.6/174.0/181.9 | 97.7 | 207.4 | bin | 83.1/89.0/90.9 | 5 |

</details>

_Generated 2026-12-13T10:12:15Z on Linux x86_64 (7.0.0-1020-azure), load 1.13 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
