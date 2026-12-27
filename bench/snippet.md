![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **102 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 23.9/25.2/37.7 | 48.6 | 97.8 | bin | 8.5/9.3/10.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 77.2/78.6/90.4 | 120.1 | 326.5 | bin | 10.5/11.0/11.1 | 5 |
| codex | codex-cli 0.180.0 | 43.0/44.5/45.3 | 120.2 | 436.4 | pkg | 41.2/43.5/45.0 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.1/16.5/17.0 | 43.2 | 170.5 | bin | 13.9/14.1/14.4 | 5 |
| pi | 1.12.0 | 320.7/324.7/385.6 | 124.7 | 125.1 | pkg | 243.2/245.9/247.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 20.6/21.7/24.0 | 50.9 | 162.4 | bin | 6.9/8.5/10.2 | 5 |
| gemini cli | 0.74.1 | 1678.5/1689.5/1715.1 | 156.6 | 126.1 | pkg | 1592.8/1607.6/1610.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 569.2/626.2/794.5 | 382.3 | 258.3 | pkg | 129.5/132.0/133.1 | 5 |
| crush | crush version v1.2.1 | 191.8/194.2/621.2 | 162.1 | 152.4 | pkg | 144.4/145.6/147.7 | 5 |
| aider | aider 0.86.2 | 717.4/729.6/745.5 | 68.3 | 643.7 | pkg | 785.2/792.9/798.9 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 2 | 259.0/266.9/270.3 | 153.4 | 158.8 | bin | 253.6/259.1/271.6 | 5 |
| cursor-agent | 2026.12.23-045d656 | 562.0/768.4/776.2 | 3.4 | 527.8 | pkg | 598.5/604.1/607.9 | 5 |
| qwen code | 0.32.0 | 564.4/570.2/882.7 | 265.9 | 318.2 | pkg | 39.4/40.3/41.0 | 5 |
| codebuff | 1.0.689 | 276.2/283.3/304.9 | 138.6 | 139.4 | bin | 294.0/297.8/301.8 | 5 |
| kilo code | 7.11.3 | 2831.8/2925.3/3107.6 | 988.2 | 757.8 | pkg | 847.8/851.9/854.1 | 5 |
| droid | 1.42.0 | 249.3/251.8/264.4 | 238.2 | 183.8 | bin | 247.4/260.7/261.4 | 5 |
| kimi code | 2.11.0 | 1477.4/1586.3/1733.2 | 391.8 | 192.5 | bin | 683.1/694.1/735.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 34.6/63.0/66.9 | 80.2 | 281.1 | bin | 8.0/9.2/9.3 | 5 |
| cline | 3.0.77 | 795.2/818.3/832.7 | 221.0 | 344.1 | pkg | 944.8/1007.2/1407.7 | 5 |
| continue | 1.5.47 | 1570.6/1611.3/1667.0 | 309.7 | 82.7 | pkg | 1177.3/1197.4/1264.5 | 5 |
| iflow cli | 0.5.19 | 1320.2/1331.8/1361.2 | 345.4 | 181.2 | pkg | 1262.0/1302.5/1363.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 137.8/169.3/191.6 | 97.5 | 207.4 | bin | 83.8/84.3/88.5 | 5 |

</details>

_Generated 2026-12-27T02:44:24Z on Linux x86_64 (7.0.0-1024-azure), load 1.98 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
