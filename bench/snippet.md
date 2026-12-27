![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **96 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 23.8/28.4/29.5 | 48.4 | 97.8 | bin | 7.0/9.0/11.3 | 5 |
| claude code | 2.1.358 (Claude Code) | 78.0/82.2/88.2 | 120.4 | 326.5 | bin | 10.7/11.2/12.0 | 5 |
| codex | codex-cli 0.180.0 | 42.2/43.7/43.8 | 120.2 | 436.4 | pkg | 40.1/41.3/42.6 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.0/16.3/17.0 | 41.3 | 170.5 | bin | 14.1/14.2/14.2 | 5 |
| pi | 1.12.0 | 309.7/316.6/323.5 | 124.3 | 125.1 | pkg | 239.9/246.4/248.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 20.3/22.3/24.5 | 50.8 | 162.4 | bin | 7.8/8.7/8.8 | 5 |
| gemini cli | 0.74.1 | 1666.7/1689.2/1705.3 | 157.3 | 126.1 | pkg | 1583.5/1599.9/1609.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 569.3/615.7/779.7 | 383.2 | 258.3 | pkg | 130.9/132.2/132.3 | 5 |
| crush | crush version v1.2.1 | 194.2/198.9/328.9 | 162.3 | 152.4 | pkg | 144.0/148.5/149.2 | 5 |
| aider | aider 0.86.2 | 741.0/751.9/764.6 | 68.4 | 643.7 | pkg | 826.4/838.4/855.2 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 1 | 269.0/273.6/314.4 | 153.6 | 158.8 | bin | 258.0/270.6/283.9 | 5 |
| cursor-agent | 2026.12.23-045d656 | 589.7/773.6/784.3 | 3.5 | 527.8 | pkg | 613.2/623.1/629.7 | 5 |
| qwen code | 0.32.0 | 570.9/577.2/892.1 | 265.5 | 318.2 | pkg | 37.3/38.6/38.9 | 5 |
| codebuff | 1.0.689 | 286.1/287.5/294.1 | 139.4 | 139.4 | bin | 296.3/302.8/304.9 | 5 |
| kilo code | 7.11.3 | 2890.0/2989.8/3031.3 | 984.7 | 757.8 | pkg | 880.7/892.3/907.0 | 5 |
| droid | 1.42.0 | 246.7/256.5/280.2 | 240.6 | 183.8 | bin | 246.1/257.9/262.1 | 5 |
| kimi code | 2.11.0 | 1528.6/1586.9/1779.9 | 411.9 | 192.5 | bin | 742.1/764.0/776.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 37.1/63.2/67.6 | 79.9 | 281.1 | bin | 6.9/9.3/10.5 | 5 |
| cline | 3.0.77 | 801.5/818.7/822.8 | 220.7 | 344.1 | pkg | 895.4/951.7/981.0 | 5 |
| continue | 1.5.47 | 1347.5/1366.4/1406.8 | 314.6 | 82.7 | pkg | 1154.9/1163.2/1172.9 | 5 |
| iflow cli | 0.5.19 | 1322.7/1352.8/1363.1 | 346.3 | 181.2 | pkg | 1246.0/1258.1/1262.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 144.0/164.3/170.8 | 97.9 | 207.4 | bin | 84.8/89.8/92.0 | 5 |

</details>

_Generated 2026-12-27T01:50:29Z on Linux x86_64 (7.0.0-1024-azure), load 1.43 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
