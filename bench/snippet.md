![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **77 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 24.0/25.8/33.6 | 48.8 | 98.3 | bin | 7.8/9.7/10.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 76.4/81.2/92.9 | 120.3 | 326.5 | bin | 12.0/12.9/13.1 | 5 |
| codex | codex-cli 0.180.0 | 42.1/42.8/45.7 | 119.7 | 436.4 | pkg | 40.5/41.6/42.6 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 14.6/16.0/98.1 | 40.4 | 159.8 | bin | 14.0/15.0/15.3 | 5 |
| pi | 1.12.0 | 322.3/326.0/329.8 | 124.2 | 125.4 | pkg | 244.9/248.3/251.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.3/22.3/24.0 | 50.1 | 162.5 | bin | 8.4/9.4/11.0 | 5 |
| gemini cli | 0.74.1 | 1707.1/1718.3/1744.2 | 157.8 | 126.1 | pkg | 1612.3/1642.8/1650.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 559.1/578.2/780.1 | 378.3 | 258.3 | pkg | 132.2/137.9/144.1 | 5 |
| crush | crush version v1.2.1 | 194.1/222.0/373.6 | 163.0 | 152.4 | pkg | 154.2/156.6/163.7 | 5 |
| aider | aider 0.86.2 | 723.8/725.7/730.5 | 68.5 | 643.7 | pkg | 790.2/811.0/838.1 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 1 | 268.4/279.8/292.2 | 153.3 | 158.8 | bin | 249.8/261.7/269.6 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 498.6/786.8/800.7 | 3.6 | 528.6 | pkg | 522.5/546.8/553.7 | 5 |
| qwen code | 0.35.0 | 599.2/603.7/899.7 | 255.5 | 286.4 | pkg | 38.7/40.2/40.4 | 5 |
| codebuff | 1.0.689 | 279.4/281.3/322.6 | 138.7 | 139.4 | bin | 287.0/291.3/301.6 | 5 |
| kilo code | 7.11.3 | 2836.0/2976.6/3184.9 | 988.0 | 757.8 | pkg | 844.1/851.3/858.7 | 5 |
| droid | 1.42.0 | 239.8/248.4/261.7 | 240.5 | 183.8 | bin | 247.2/260.2/264.6 | 5 |
| kimi code | 2.12.0 | 94.4/98.3/103.6 | 309.2 | 207.0 | bin | 309.6/314.8/316.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 39.5/67.5/83.1 | 80.1 | 281.1 | bin | 6.5/8.5/8.8 | 5 |
| cline | 3.0.77 | 806.7/814.1/815.4 | 221.4 | 344.4 | pkg | 922.2/930.9/932.1 | 5 |
| continue | 1.5.47 | 1356.7/1381.3/1396.1 | 314.3 | 82.7 | pkg | 1131.9/1164.1/1176.0 | 5 |
| iflow cli | 0.5.19 | 1328.5/1331.6/1349.1 | 344.2 | 181.0 | pkg | 1256.1/1263.8/1263.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 144.2/155.7/170.0 | 97.5 | 207.4 | bin | 84.8/88.2/90.3 | 5 |

</details>

_Generated 2026-12-30T13:41:42Z on Linux x86_64 (7.0.0-1024-azure), load 0.89 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
