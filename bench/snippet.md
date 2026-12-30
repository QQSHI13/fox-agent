![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **78 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 25.0/25.8/33.9 | 48.6 | 98.3 | bin | 7.7/9.1/9.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 81.6/84.7/94.4 | 120.5 | 326.5 | bin | 10.8/11.7/12.4 | 5 |
| codex | codex-cli 0.180.0 | 44.3/46.8/48.3 | 119.7 | 436.4 | pkg | 43.8/44.7/45.0 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 15.3/15.7/16.6 | 40.7 | 159.8 | bin | 14.1/14.5/14.6 | 5 |
| pi | 1.12.0 | 334.0/339.5/341.4 | 124.4 | 125.4 | pkg | 258.2/261.3/265.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.6/22.1/26.3 | 50.2 | 162.5 | bin | 8.2/10.1/10.9 | 5 |
| gemini cli | 0.74.1 | 1735.5/1743.3/1759.9 | 154.6 | 126.1 | pkg | 1635.7/1665.4/1673.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 567.0/634.9/812.5 | 383.0 | 258.3 | pkg | 135.5/138.6/144.3 | 5 |
| crush | crush version v1.2.1 | 197.2/203.4/466.1 | 162.7 | 152.4 | pkg | 159.6/167.3/167.8 | 5 |
| aider | aider 0.86.2 | 731.0/735.5/760.4 | 68.5 | 643.7 | pkg | 793.4/807.6/810.4 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 3 | 266.6/285.1/308.5 | 154.0 | 158.8 | bin | 265.9/275.6/277.3 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 503.7/794.3/802.6 | 3.6 | 528.6 | pkg | 548.2/552.0/560.3 | 5 |
| qwen code | 0.35.0 | 621.9/623.7/971.1 | 257.4 | 286.4 | pkg | 41.7/43.4/44.7 | 5 |
| codebuff | 1.0.689 | 284.2/291.4/302.8 | 138.5 | 139.4 | bin | 303.6/305.5/310.1 | 5 |
| kilo code | 7.11.3 | 2894.9/2998.1/3276.5 | 983.3 | 757.8 | pkg | 853.2/865.6/876.8 | 5 |
| droid | 1.42.0 | 245.0/251.5/263.8 | 238.6 | 183.8 | bin | 250.6/262.3/280.0 | 5 |
| kimi code | 2.12.0 | 95.2/101.4/106.5 | 323.6 | 207.0 | bin | 317.3/322.4/324.0 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 39.9/62.5/63.3 | 80.3 | 281.1 | bin | 6.7/8.8/9.3 | 5 |
| cline | 3.0.77 | 801.5/809.5/836.0 | 220.0 | 344.4 | pkg | 880.4/942.8/1290.8 | 5 |
| continue | 1.5.47 | 1388.0/1427.5/1458.3 | 310.0 | 82.7 | pkg | 1152.2/1205.9/1227.7 | 5 |
| iflow cli | 0.5.19 | 1354.5/1364.7/1390.4 | 345.7 | 181.0 | pkg | 1266.7/1273.9/1274.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 139.9/157.4/159.2 | 97.6 | 207.4 | bin | 85.5/90.7/91.3 | 5 |

</details>

_Generated 2026-12-30T12:41:04Z on Linux x86_64 (7.0.0-1024-azure), load 1.51 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
