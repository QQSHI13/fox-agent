![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **68 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 18.8/22.2/29.1 | 47.8 | 97.1 | bin | 6.1/7.1/8.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 64.6/66.9/77.8 | 119.8 | 326.5 | bin | 9.2/10.7/11.2 | 5 |
| codex | codex-cli 0.180.0 | 36.8/37.3/38.0 | 136.7 | 436.4 | pkg | 34.2/36.1/36.6 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 14.3/14.7/15.0 | 37.3 | 170.5 | bin | 12.1/12.2/12.6 | 5 |
| pi | 1.12.0 | 245.6/254.4/321.9 | 123.1 | 125.1 | pkg | 187.7/194.0/194.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 17.8/18.1/19.8 | 50.9 | 162.4 | bin | 6.4/8.6/9.3 | 5 |
| gemini cli | 0.74.1 | 1326.7/1340.7/1360.9 | 157.0 | 126.1 | pkg | 1247.8/1278.0/1282.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 431.7/447.9/642.1 | 382.1 | 258.3 | pkg | 109.9/111.4/114.5 | 5 |
| crush | crush version v1.2.1 | 162.4/165.2/496.3 | 162.8 | 152.4 | pkg | 116.8/116.9/117.5 | 5 |
| aider | aider 0.86.2 | 562.6/563.6/566.2 | 68.5 | 643.7 | pkg | 640.0/660.1/665.4 | 5 |
| amp | 0.0.1798272050-g49ee87 (released 2026-12-26T08:00:50.000Z, 3 | 210.6/215.4/225.6 | 153.4 | 158.8 | bin | 203.1/209.9/223.8 | 5 |
| cursor-agent | 2026.12.23-045d656 | 442.8/611.4/618.5 | 3.4 | 527.8 | pkg | 472.0/483.6/489.3 | 5 |
| qwen code | 0.32.0 | 432.7/437.6/699.2 | 265.2 | 318.2 | pkg | 32.1/32.7/34.3 | 5 |
| codebuff | 1.0.689 | 230.6/239.3/240.4 | 139.1 | 139.4 | bin | 237.6/243.0/246.5 | 5 |
| kilo code | 7.11.3 | 2367.5/2398.0/2561.3 | 996.6 | 757.8 | pkg | 699.6/712.9/725.1 | 5 |
| droid | 1.42.0 | 203.6/214.1/338.7 | 238.4 | 183.8 | bin | 197.6/205.6/214.1 | 5 |
| kimi code | 2.11.0 | 1279.1/1290.6/1503.0 | 411.0 | 192.5 | bin | 543.1/552.0/590.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 41.4/52.8/57.1 | 80.8 | 281.1 | bin | 6.9/7.7/7.9 | 5 |
| cline | 3.0.77 | 637.3/638.3/642.7 | 220.7 | 344.1 | pkg | 729.3/738.3/772.3 | 5 |
| continue | 1.5.47 | 1297.5/1301.3/1363.9 | 316.9 | 82.7 | pkg | 909.9/943.7/948.8 | 5 |
| iflow cli | 0.5.19 | 1040.8/1059.0/1094.7 | 345.7 | 181.2 | pkg | 975.8/979.1/984.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 111.7/122.3/133.3 | 97.4 | 207.4 | bin | 69.8/71.1/72.5 | 5 |

</details>

_Generated 2026-12-26T11:15:22Z on Linux x86_64 (7.0.0-1024-azure), load 0.98 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
