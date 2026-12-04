![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **43 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 20.4/21.5/24.7 | 59.5 | 117.3 | bin | 6.3/7.8/8.1 | 5 |
| claude code | 2.1.335 (Claude Code) | 170.6/175.2/197.6 | 187.5 | 420.1 | bin | 9.1/9.6/9.6 | 5 |
| codex | codex-cli 0.173.0 | 35.4/36.4/37.6 | 94.1 | 423.7 | pkg | 33.8/34.4/36.6 | 5 |
| jcode | jcode v1.4.0 (bd3c2a497) | 13.8/13.9/112.4 | 40.0 | 155.4 | bin | 12.4/13.5/13.6 | 5 |
| pi | 1.8.0 | 238.4/241.8/244.5 | 121.4 | 127.2 | pkg | 184.6/184.8/185.4 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 23.1/24.3/26.7 | 71.8 | 246.1 | bin | 8.8/9.2/10.2 | 5 |
| gemini cli | 0.72.0 | 1279.0/1284.8/1296.7 | 173.4 | 102.7 | pkg | 1207.3/1222.7/1223.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.119. | 450.2/488.3/633.8 | 374.1 | 236.0 | pkg | 88.9/90.2/90.8 | 5 |
| crush | crush version v0.104.0 | 447.6/449.7/813.7 | 160.5 | 143.3 | pkg | 114.6/115.9/119.0 | 5 |
| aider | aider 0.86.2 | 535.2/543.5/553.0 | 68.6 | 643.7 | pkg | 598.2/605.3/623.5 | 5 |
| amp | 0.0.1796299257-g01ce3c (released 2026-12-03T12:00:57.000Z, 1 | 192.8/200.7/210.6 | 150.6 | 157.2 | bin | 190.9/196.6/202.4 | 5 |
| cursor-agent | 2026.12.02-8b70b6c | 414.0/566.3/567.4 | 3.3 | 565.0 | pkg | 448.4/463.1/465.2 | 5 |
| qwen code | 0.29.3 | 381.0/391.8/586.6 | 261.2 | 302.6 | pkg | 34.3/35.4/35.7 | 5 |
| codebuff | 1.0.689 | 218.2/222.9/235.9 | 139.1 | 139.4 | bin | 229.2/231.4/233.3 | 5 |
| kilo code | 7.8.40 | 1712.0/1726.8/1843.0 | 899.9 | 733.3 | pkg | 641.2/642.7/644.5 | 5 |
| droid | 1.26.0 | 97.8/111.4/112.5 | 262.8 | 354.5 | bin | 94.9/96.0/101.9 | 5 |
| kimi code | 2.9.0 | 1330.6/1405.7/1501.3 | 408.7 | 196.0 | bin | 519.4/531.5/538.9 | 5 |
| devin | devin 3000.16.11 (75828d707425) | 30.5/57.1/57.6 | 79.6 | 268.8 | bin | 4.9/5.8/7.0 | 5 |
| cline | 3.0.76 | 931.5/1060.5/1264.8 | 253.7 | 343.8 | pkg | 783.3/956.5/1206.7 | 5 |
| continue | 1.5.47 | 1097.0/1164.6/1210.5 | 308.4 | 82.7 | pkg | 887.2/915.0/918.5 | 5 |
| iflow cli | 0.5.19 | 1026.4/1035.5/1039.5 | 340.1 | 180.4 | pkg | 962.8/969.7/971.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 111.1/118.4/124.1 | 97.4 | 207.4 | bin | 62.9/66.4/67.6 | 5 |

</details>

_Generated 2026-12-03T13:30:26Z on Linux x86_64 (7.0.0-1020-azure), load 1.17 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
