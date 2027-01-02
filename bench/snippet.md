![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **79 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 25.4/25.7/28.9 | 49.2 | 98.6 | bin | 8.9/9.1/10.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 78.0/81.7/88.1 | 120.0 | 326.5 | bin | 10.5/11.1/12.0 | 5 |
| codex | codex-cli 0.180.0 | 43.4/43.5/44.9 | 134.1 | 436.4 | pkg | 40.3/41.8/44.7 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.1/15.1/15.7 | 40.9 | 164.1 | bin | 13.4/13.4/13.8 | 5 |
| pi | 1.12.0 | 314.5/320.1/321.7 | 126.0 | 125.5 | pkg | 246.3/253.1/255.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 18.6/21.7/22.9 | 50.3 | 162.5 | bin | 8.5/8.7/9.4 | 5 |
| gemini cli | 0.74.1 | 1687.3/1690.0/1695.7 | 157.6 | 126.1 | pkg | 1589.1/1598.4/1678.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 556.2/624.9/794.8 | 384.5 | 258.3 | pkg | 130.8/132.5/135.3 | 5 |
| crush | crush version v1.2.1 | 190.1/192.4/495.5 | 162.3 | 152.4 | pkg | 143.9/144.0/145.2 | 5 |
| aider | aider 0.86.2 | 704.6/709.8/732.7 | 68.6 | 643.7 | pkg | 771.3/786.0/789.7 | 5 |
| amp | 0.0.1798862442-gad6b5a (released 2027-01-02T04:00:42.000Z, 4 | 257.0/274.9/292.2 | 153.1 | 158.9 | bin | 254.2/262.4/284.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 496.4/755.8/762.9 | 3.2 | 528.6 | pkg | 506.2/535.0/538.4 | 5 |
| qwen code | 0.36.1 | 538.5/539.4/846.0 | 247.8 | 288.8 | pkg | 36.5/37.4/37.6 | 5 |
| codebuff | 1.0.689 | 272.2/284.4/292.6 | 139.0 | 139.4 | bin | 288.2/300.6/318.6 | 5 |
| kilo code | 7.11.5 | 2866.7/2904.4/3090.7 | 998.3 | 759.6 | pkg | 838.8/844.1/855.3 | 5 |
| droid | 1.44.1 | 227.7/252.3/262.6 | 239.2 | 183.7 | bin | 241.8/257.6/258.9 | 5 |
| kimi code | 2.12.0 | 92.9/97.0/102.4 | 322.7 | 207.0 | bin | 306.6/311.3/312.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 37.9/64.8/70.4 | 80.4 | 281.1 | bin | 7.6/8.6/8.7 | 5 |
| cline | 3.0.77 | 800.7/806.5/859.5 | 220.5 | 344.5 | pkg | 919.7/927.1/930.5 | 5 |
| continue | 1.5.47 | 1470.7/1495.8/1550.1 | 314.5 | 82.7 | pkg | 1128.8/1149.4/1152.8 | 5 |
| iflow cli | 0.5.19 | 1321.1/1324.9/1329.9 | 347.9 | 181.0 | pkg | 1241.3/1257.2/1259.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 134.4/157.0/162.5 | 97.8 | 207.4 | bin | 81.3/87.2/88.0 | 5 |

</details>

_Generated 2027-01-02T08:15:28Z on Linux x86_64 (7.0.0-1024-azure), load 1.01 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
