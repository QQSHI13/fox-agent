![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **58 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 15.4/17.1/23.2 | 48.1 | 98.3 | bin | 5.6/6.1/7.2 | 5 |
| claude code | 2.1.358 (Claude Code) | 49.5/51.5/59.7 | 120.0 | 326.5 | bin | 5.4/6.7/7.2 | 5 |
| codex | codex-cli 0.180.0 | 28.3/30.8/35.5 | 121.7 | 436.4 | pkg | 26.3/28.8/31.6 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 9.3/9.6/10.5 | 40.3 | 159.8 | bin | 8.0/8.6/9.1 | 5 |
| pi | 1.12.0 | 211.5/216.4/217.9 | 124.5 | 125.4 | pkg | 158.7/161.1/163.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 12.1/12.5/18.8 | 50.3 | 162.5 | bin | 3.9/5.5/5.7 | 5 |
| gemini cli | 0.74.1 | 1104.0/1119.9/1132.4 | 157.2 | 126.1 | pkg | 1029.8/1039.1/1040.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 378.7/386.4/547.0 | 377.7 | 258.3 | pkg | 88.5/91.0/92.4 | 5 |
| crush | crush version v1.2.1 | 132.5/135.7/402.1 | 156.9 | 152.4 | pkg | 90.6/92.6/96.4 | 5 |
| aider | aider 0.86.2 | 452.0/458.3/461.1 | 68.7 | 643.7 | pkg | 499.7/503.5/510.8 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 4 | 172.1/176.5/188.2 | 153.5 | 158.8 | bin | 161.4/175.1/184.8 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 330.0/508.0/510.6 | 3.3 | 528.6 | pkg | 345.0/349.2/354.0 | 5 |
| qwen code | 0.35.0 | 362.5/370.9/587.4 | 257.6 | 286.4 | pkg | 24.4/26.0/28.2 | 5 |
| codebuff | 1.0.689 | 203.8/204.0/216.8 | 139.3 | 139.4 | bin | 209.6/212.8/215.8 | 5 |
| kilo code | 7.11.3 | 2012.5/2059.6/2236.1 | 1014.0 | 757.8 | pkg | 624.4/631.0/637.7 | 5 |
| droid | 1.42.0 | 180.6/184.5/193.4 | 239.3 | 183.8 | bin | 177.7/189.7/189.7 | 5 |
| kimi code | 2.12.0 | 69.8/72.7/75.3 | 323.3 | 207.0 | bin | 212.0/213.7/217.1 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 21.2/45.4/49.2 | 80.7 | 281.1 | bin | 3.3/5.3/5.9 | 5 |
| cline | 3.0.77 | 572.8/579.3/593.6 | 220.6 | 344.4 | pkg | 655.4/670.1/674.5 | 5 |
| continue | 1.5.47 | 1032.5/1047.4/1056.4 | 315.6 | 82.7 | pkg | 759.4/774.0/788.4 | 5 |
| iflow cli | 0.5.19 | 873.5/881.8/893.1 | 343.0 | 181.0 | pkg | 814.0/821.2/823.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 93.2/107.9/108.1 | 97.6 | 207.4 | bin | 54.0/54.5/54.9 | 5 |

</details>

_Generated 2026-12-30T12:16:21Z on Linux x86_64 (7.0.0-1021-aws), load 0.9 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
