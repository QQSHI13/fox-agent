![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **60 ms**, peak RSS **70 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 27.7/28.5/34.8 | 59.2 | 117.3 | bin | 8.3/9.1/12.3 | 5 |
| claude code | 2.1.332 (Claude Code) | 240.3/251.7/273.4 | 172.9 | 402.3 | bin | 10.5/11.7/12.3 | 5 |
| codex | codex-cli 0.172.0 | 43.4/45.7/48.3 | 94.4 | 449.4 | pkg | 40.4/45.8/46.4 | 5 |
| jcode | jcode v1.2.4 (2d4097806) | 16.9/18.7/129.0 | 39.4 | 155.6 | bin | 15.0/15.6/16.7 | 5 |
| pi | 1.7.0 | 313.6/323.7/329.7 | 122.5 | 124.6 | pkg | 237.7/239.5/246.6 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 30.0/31.9/37.3 | 71.8 | 246.1 | bin | 9.8/10.8/11.2 | 5 |
| gemini cli | 0.71.1 | 1629.3/1632.3/1637.8 | 153.9 | 125.7 | pkg | 1511.1/1529.5/1535.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.117. | 622.7/631.9/850.7 | 372.9 | 234.8 | pkg | 117.6/118.7/119.9 | 5 |
| crush | crush version v0.104.0 | 327.1/391.0/716.7 | 160.9 | 143.3 | pkg | 144.7/148.5/149.7 | 5 |
| aider | aider 0.86.2 | 680.5/684.5/697.7 | 68.5 | 643.7 | pkg | 841.5/851.2/853.0 | 5 |
| amp | 0.0.1796054441-g594c87 (released 2026-11-30T16:00:41.000Z, 2 | 291.7/302.0/336.4 | 148.8 | 156.9 | bin | 259.9/295.8/295.8 | 5 |
| cursor-agent | 2026.11.22-e9042b2 | 546.9/704.4/714.9 | 3.2 | 563.7 | pkg | 548.4/575.3/580.4 | 5 |
| qwen code | 0.29.1 | 461.3/476.8/707.8 | 260.5 | 301.0 | pkg | 38.0/40.3/45.7 | 5 |
| codebuff | 1.0.688 | 1011.7/1028.0/1034.1 | 279.6 | 140.0 | bin | 1024.6/1036.0/1051.1 | 5 |
| kilo code | 7.8.40 | 2460.9/2476.4/2505.2 | 936.8 | 733.3 | pkg | 903.6/914.8/927.3 | 5 |
| droid | 1.23.0 | 129.1/131.2/134.5 | 227.9 | 351.4 | bin | 117.9/121.9/127.8 | 5 |
| kimi code | 2.8.1 | 1218.7/1271.6/1352.2 | 380.5 | 194.2 | bin | 590.7/609.3/620.5 | 5 |
| devin | devin 3000.15.14 (cfa79668e1a5) | 37.7/60.9/69.3 | 79.9 | 262.4 | bin | 5.4/6.5/7.4 | 5 |
| cline | 3.0.76 | 1386.3/1898.0/1993.3 | 253.9 | 343.5 | pkg | 908.8/933.7/1163.9 | 5 |
| continue | 1.5.47 | 1260.9/1266.5/1305.5 | 308.2 | 82.7 | pkg | 1041.8/1059.4/1075.4 | 5 |
| iflow cli | 0.5.19 | 1207.7/1215.1/1230.8 | 339.0 | 180.4 | pkg | 1122.5/1163.1/1190.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 137.5/151.1/156.0 | 97.6 | 207.4 | bin | 80.0/82.3/83.7 | 5 |

</details>

_Generated 2026-11-30T19:03:22Z on Linux x86_64 (7.0.0-1020-azure), load 1.15 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
