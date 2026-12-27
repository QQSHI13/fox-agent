![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **68 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 16.8/17.6/20.2 | 48.6 | 98.2 | bin | 5.3/7.0/7.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 55.2/58.5/66.3 | 119.8 | 326.5 | bin | 8.6/9.9/10.0 | 5 |
| codex | codex-cli 0.180.0 | 32.1/33.3/34.2 | 119.7 | 436.4 | pkg | 30.8/32.4/33.4 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 11.3/12.3/97.1 | 36.3 | 159.8 | bin | 10.9/11.2/11.4 | 5 |
| pi | 1.12.0 | 189.5/194.2/207.4 | 124.7 | 125.1 | pkg | 146.5/147.0/156.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 15.3/16.5/17.5 | 51.0 | 162.4 | bin | 5.5/7.1/8.3 | 5 |
| gemini cli | 0.74.1 | 1014.2/1046.5/1079.4 | 155.5 | 126.1 | pkg | 946.9/974.0/982.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 366.3/378.8/577.6 | 382.6 | 258.3 | pkg | 87.9/92.2/100.1 | 5 |
| crush | crush version v1.2.1 | 131.3/136.5/537.2 | 157.0 | 152.4 | pkg | 94.7/98.9/99.0 | 5 |
| aider | aider 0.86.2 | 418.2/432.7/438.6 | 68.5 | 643.7 | pkg | 516.7/537.1/559.2 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 4 | 170.6/186.1/188.2 | 151.6 | 158.8 | bin | 173.2/184.9/195.5 | 5 |
| cursor-agent | 2026.12.23-045d656 | 346.7/483.3/494.2 | 3.4 | 527.8 | pkg | 371.9/393.4/398.9 | 5 |
| qwen code | 0.32.0 | 330.3/342.0/541.1 | 266.6 | 318.2 | pkg | 29.1/29.8/30.8 | 5 |
| codebuff | 1.0.689 | 184.1/191.5/197.9 | 138.7 | 139.4 | bin | 194.0/201.8/206.7 | 5 |
| kilo code | 7.11.3 | 1958.1/1988.2/2176.6 | 996.2 | 757.8 | pkg | 588.3/608.3/662.8 | 5 |
| droid | 1.42.0 | 158.8/170.6/174.9 | 239.4 | 183.8 | bin | 170.7/192.9/208.6 | 5 |
| kimi code | 2.11.1 | 1161.4/1261.5/1373.6 | 412.5 | 192.6 | bin | 413.6/432.2/455.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 30.9/43.3/47.8 | 81.0 | 281.1 | bin | 5.1/5.9/7.2 | 5 |
| cline | 3.0.77 | 532.7/539.7/553.1 | 223.2 | 344.1 | pkg | 657.6/685.6/690.1 | 5 |
| continue | 1.5.47 | 989.2/1038.9/1091.9 | 315.8 | 82.7 | pkg | 760.4/783.8/797.9 | 5 |
| iflow cli | 0.5.19 | 880.1/918.4/930.4 | 347.0 | 181.0 | pkg | 834.8/870.3/894.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 95.9/110.1/112.5 | 97.7 | 207.4 | bin | 60.4/62.5/62.8 | 5 |

</details>

_Generated 2026-12-27T12:48:50Z on Linux x86_64 (7.0.0-1024-azure), load 1.17 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
