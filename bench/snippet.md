![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **62 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.8/20.0/548.6 | 48.4 | 97.8 | bin | 5.5/6.9/7.2 | 5 |
| claude code | 2.1.358 (Claude Code) | 60.4/62.4/88.3 | 119.9 | 326.5 | bin | 9.5/10.1/10.7 | 5 |
| codex | codex-cli 0.180.0 | 32.7/33.0/34.1 | 119.8 | 436.4 | pkg | 32.8/33.5/34.2 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 13.0/13.4/18.3 | 37.3 | 170.5 | bin | 11.0/11.1/11.7 | 5 |
| pi | 1.12.0 | 189.6/196.0/200.9 | 126.1 | 125.1 | pkg | 151.4/156.0/156.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 17.2/18.3/21.0 | 50.8 | 162.4 | bin | 7.2/8.2/8.5 | 5 |
| gemini cli | 0.74.1 | 1055.8/1081.3/1099.9 | 154.7 | 126.1 | pkg | 991.4/1011.4/1037.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 386.6/390.6/598.6 | 382.7 | 258.3 | pkg | 92.5/94.5/97.5 | 5 |
| crush | crush version v1.2.1 | 134.6/136.9/718.0 | 158.1 | 152.4 | pkg | 94.2/97.0/97.0 | 5 |
| aider | aider 0.86.2 | 427.1/435.1/439.9 | 68.4 | 643.7 | pkg | 497.4/517.8/519.6 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 1 | 169.9/180.0/184.2 | 153.8 | 158.8 | bin | 163.4/176.9/177.3 | 5 |
| cursor-agent | 2026.12.23-045d656 | 347.1/489.8/491.0 | 3.4 | 527.8 | pkg | 383.9/386.4/418.4 | 5 |
| qwen code | 0.32.0 | 329.4/333.3/552.7 | 265.6 | 318.2 | pkg | 27.4/27.9/27.9 | 5 |
| codebuff | 1.0.689 | 189.5/196.3/199.0 | 139.4 | 139.4 | bin | 203.7/209.4/211.1 | 5 |
| kilo code | 7.11.3 | 1833.2/1917.6/2156.7 | 1004.2 | 757.8 | pkg | 555.0/567.0/572.7 | 5 |
| droid | 1.42.0 | 163.9/180.2/229.9 | 238.5 | 183.8 | bin | 172.4/182.0/190.3 | 5 |
| kimi code | 2.11.0 | 1161.5/1194.3/1304.9 | 411.9 | 192.5 | bin | 444.8/453.1/474.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 28.4/43.9/52.3 | 81.0 | 281.1 | bin | 5.8/6.5/7.3 | 5 |
| cline | 3.0.77 | 549.4/556.7/574.1 | 221.7 | 344.1 | pkg | 690.9/717.7/1040.5 | 5 |
| continue | 1.5.47 | 983.9/1031.9/1070.9 | 315.8 | 82.7 | pkg | 795.7/808.5/810.5 | 5 |
| iflow cli | 0.5.19 | 865.9/879.9/888.4 | 347.0 | 181.2 | pkg | 790.4/797.9/831.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 98.6/112.7/128.4 | 97.8 | 207.4 | bin | 57.9/59.6/62.3 | 5 |

</details>

_Generated 2026-12-27T01:34:04Z on Linux x86_64 (7.0.0-1024-azure), load 0.9 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
