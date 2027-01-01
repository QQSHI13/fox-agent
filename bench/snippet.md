![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **60 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 16.7/18.3/20.4 | 48.2 | 98.5 | bin | 5.0/5.6/6.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 56.7/57.6/63.0 | 120.2 | 326.5 | bin | 5.5/6.0/6.5 | 5 |
| codex | codex-cli 0.180.0 | 31.4/31.5/34.5 | 119.7 | 436.4 | pkg | 27.4/30.1/30.8 | 5 |
| jcode | jcode v1.12.1 (dd8b1f5cb) | 10.3/11.3/14.9 | 41.5 | 163.4 | bin | 9.2/9.9/9.9 | 5 |
| pi | 1.12.0 | 224.6/226.1/227.3 | 124.6 | 125.5 | pkg | 169.4/171.1/174.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.2/16.0/19.3 | 50.1 | 162.5 | bin | 5.5/5.8/5.9 | 5 |
| gemini cli | 0.74.1 | 1144.8/1149.0/1159.6 | 154.8 | 126.1 | pkg | 1061.1/1070.5/1070.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 390.9/416.6/565.2 | 377.6 | 258.3 | pkg | 93.3/94.2/96.2 | 5 |
| crush | crush version v1.2.1 | 140.5/143.6/264.0 | 157.5 | 152.4 | pkg | 101.0/108.3/111.2 | 5 |
| aider | aider 0.86.2 | 461.8/469.1/470.9 | 68.6 | 643.7 | pkg | 520.5/532.5/532.7 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 5 | 184.2/185.8/195.2 | 154.5 | 158.9 | bin | 172.9/181.8/184.9 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 338.9/531.4/536.3 | 4.1 | 528.6 | pkg | 352.1/363.2/366.7 | 5 |
| qwen code | 0.35.1 | 379.3/381.0/599.0 | 259.2 | 287.0 | pkg | 26.9/27.4/29.6 | 5 |
| codebuff | 1.0.689 | 208.8/216.2/226.6 | 139.2 | 139.4 | bin | 214.2/222.9/228.2 | 5 |
| kilo code | 7.11.3 | 2140.7/2182.0/2250.8 | 1017.9 | 757.8 | pkg | 658.7/662.5/666.8 | 5 |
| droid | 1.44.1 | 183.1/189.6/194.1 | 239.7 | 183.7 | bin | 189.5/194.0/196.8 | 5 |
| kimi code | 2.12.0 | 69.3/72.2/73.4 | 309.6 | 207.0 | bin | 220.4/230.7/233.1 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 23.7/45.7/46.0 | 81.1 | 281.1 | bin | 4.2/6.0/6.7 | 5 |
| cline | 3.0.77 | 592.6/600.2/618.6 | 222.1 | 344.5 | pkg | 649.2/652.2/652.7 | 5 |
| continue | 1.5.47 | 935.4/951.4/956.9 | 315.9 | 82.7 | pkg | 796.6/806.4/807.4 | 5 |
| iflow cli | 0.5.19 | 904.3/919.4/922.8 | 345.4 | 181.0 | pkg | 841.2/853.7/855.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 97.4/112.0/114.3 | 97.5 | 207.4 | bin | 55.2/56.2/58.2 | 5 |

</details>

_Generated 2027-01-01T05:54:45Z on Linux x86_64 (7.0.0-1021-aws), load 1.39 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
