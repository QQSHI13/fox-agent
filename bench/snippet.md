![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **72 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 21.9/26.8/476.3 | 48.4 | 98.3 | bin | 7.0/9.2/9.2 | 5 |
| claude code | 2.1.358 (Claude Code) | 79.6/86.2/108.5 | 120.0 | 326.5 | bin | 12.4/13.1/13.5 | 5 |
| codex | codex-cli 0.180.0 | 34.6/35.9/37.9 | 119.7 | 436.4 | pkg | 35.8/36.7/39.9 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.4/13.2/16.5 | 40.9 | 159.8 | bin | 12.2/12.2/12.5 | 5 |
| pi | 1.12.0 | 211.4/231.0/257.5 | 124.3 | 125.4 | pkg | 161.8/172.5/174.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 19.1/20.8/23.3 | 50.3 | 162.5 | bin | 6.0/7.0/9.6 | 5 |
| gemini cli | 0.74.1 | 1185.3/1254.7/1264.4 | 153.7 | 126.1 | pkg | 1073.2/1108.7/1172.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 412.5/503.1/577.0 | 379.9 | 258.3 | pkg | 98.7/103.2/104.8 | 5 |
| crush | crush version v1.2.1 | 162.1/166.3/464.5 | 157.0 | 152.4 | pkg | 119.2/121.7/122.3 | 5 |
| aider | aider 0.86.2 | 537.8/540.1/544.7 | 68.5 | 643.7 | pkg | 650.7/705.7/718.3 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 4 | 206.0/227.6/241.1 | 153.9 | 158.8 | bin | 210.6/229.7/241.4 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 383.5/572.4/612.4 | 3.5 | 528.6 | pkg | 407.0/408.4/418.9 | 5 |
| qwen code | 0.35.0 | 417.3/450.7/705.2 | 258.3 | 286.4 | pkg | 35.8/38.4/38.6 | 5 |
| codebuff | 1.0.689 | 235.4/251.4/260.8 | 139.6 | 139.4 | bin | 255.8/262.0/266.5 | 5 |
| kilo code | 7.11.3 | 2390.0/2633.9/2707.4 | 963.3 | 757.8 | pkg | 682.6/697.9/722.6 | 5 |
| droid | 1.42.0 | 196.4/225.0/229.6 | 239.2 | 183.8 | bin | 208.6/216.6/236.1 | 5 |
| kimi code | 2.12.0 | 80.2/88.4/97.0 | 323.7 | 207.0 | bin | 265.5/275.7/275.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 32.8/49.7/55.5 | 80.7 | 281.1 | bin | 8.6/9.2/9.2 | 5 |
| cline | 3.0.77 | 651.6/681.5/723.1 | 221.2 | 344.4 | pkg | 792.2/855.8/1044.0 | 5 |
| continue | 1.5.47 | 1082.5/1119.0/1130.5 | 316.3 | 82.7 | pkg | 915.5/942.4/974.7 | 5 |
| iflow cli | 0.5.19 | 992.4/1011.6/1026.3 | 344.6 | 181.0 | pkg | 915.6/946.1/960.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 115.8/130.9/136.0 | 97.7 | 207.4 | bin | 69.9/73.8/80.5 | 5 |

</details>

_Generated 2026-12-30T12:19:05Z on Linux x86_64 (7.0.0-1024-azure), load 0.83 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
