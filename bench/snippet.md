![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **89 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 23.6/25.6/47.5 | 48.4 | 98.2 | bin | 7.2/9.3/9.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 81.8/86.8/96.0 | 119.9 | 326.5 | bin | 10.3/12.0/12.1 | 5 |
| codex | codex-cli 0.180.0 | 44.5/46.1/67.7 | 92.0 | 436.4 | pkg | 39.7/41.6/44.8 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 13.3/14.2/15.2 | 40.7 | 159.8 | bin | 12.5/13.7/15.3 | 5 |
| pi | 1.12.0 | 304.3/311.8/315.8 | 125.2 | 125.1 | pkg | 235.0/236.6/240.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 20.7/26.7/27.8 | 50.9 | 162.4 | bin | 7.1/8.9/9.6 | 5 |
| gemini cli | 0.74.1 | 1565.3/1574.0/1611.6 | 154.2 | 126.1 | pkg | 1480.9/1489.4/1490.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 548.7/582.0/841.8 | 381.2 | 258.3 | pkg | 127.5/137.4/137.8 | 5 |
| crush | crush version v1.2.1 | 194.4/195.6/778.5 | 160.3 | 152.4 | pkg | 143.4/146.0/146.4 | 5 |
| aider | aider 0.86.2 | 655.2/659.7/668.1 | 68.4 | 643.7 | pkg | 749.6/761.5/787.3 | 5 |
| amp | 0.0.1798344042-g4c85a9 (released 2026-12-27T04:00:42.000Z, 2 | 266.6/272.8/283.8 | 152.1 | 158.8 | bin | 250.9/257.0/269.2 | 5 |
| cursor-agent | 2026.12.23-045d656 | 541.1/723.2/725.5 | 3.5 | 527.8 | pkg | 556.3/566.2/579.1 | 5 |
| qwen code | 0.32.0 | 497.5/506.1/817.2 | 265.8 | 318.2 | pkg | 37.6/40.0/42.5 | 5 |
| codebuff | 1.0.689 | 299.9/304.3/311.7 | 138.7 | 139.4 | bin | 303.0/313.6/315.8 | 5 |
| kilo code | 7.11.3 | 3064.2/3119.5/3262.3 | 983.8 | 757.8 | pkg | 934.1/952.3/973.6 | 5 |
| droid | 1.42.0 | 264.3/268.6/270.3 | 242.3 | 183.8 | bin | 260.7/268.8/275.7 | 5 |
| kimi code | 2.11.0 | 1455.2/1660.0/2249.3 | 392.0 | 192.5 | bin | 648.6/659.2/697.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 32.1/60.0/77.3 | 80.3 | 281.1 | bin | 7.6/8.1/9.7 | 5 |
| cline | 3.0.77 | 822.7/829.4/848.4 | 221.9 | 344.1 | pkg | 917.8/973.9/1114.9 | 5 |
| continue | 1.5.47 | 1271.7/1335.6/1412.8 | 310.2 | 82.7 | pkg | 1080.3/1104.2/1107.3 | 5 |
| iflow cli | 0.5.19 | 1207.5/1228.3/1243.7 | 342.6 | 181.0 | pkg | 1142.5/1148.9/1161.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 145.1/171.7/175.9 | 97.9 | 207.4 | bin | 80.5/83.1/84.7 | 5 |

</details>

_Generated 2026-12-27T06:36:10Z on Linux x86_64 (7.0.0-1024-azure), load 1.22 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
