![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **64 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 18.8/19.1/493.1 | 48.7 | 98.2 | bin | 5.9/6.0/8.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 66.4/68.7/75.3 | 120.2 | 326.5 | bin | 9.0/10.1/10.9 | 5 |
| codex | codex-cli 0.180.0 | 36.5/37.0/39.7 | 120.6 | 436.4 | pkg | 34.1/36.4/37.3 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.7/13.1/13.7 | 40.1 | 159.8 | bin | 11.8/11.9/12.7 | 5 |
| pi | 1.12.0 | 240.4/243.5/249.5 | 124.8 | 125.1 | pkg | 185.3/188.7/192.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 16.7/17.7/21.0 | 50.9 | 162.4 | bin | 6.0/8.1/8.4 | 5 |
| gemini cli | 0.74.1 | 1275.4/1288.1/1293.2 | 156.9 | 126.1 | pkg | 1196.1/1207.9/1210.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 427.4/435.1/606.5 | 382.3 | 258.3 | pkg | 106.1/109.9/110.0 | 5 |
| crush | crush version v1.2.1 | 153.7/158.5/395.0 | 163.2 | 152.4 | pkg | 115.4/116.5/117.9 | 5 |
| aider | aider 0.86.2 | 537.9/541.3/544.2 | 68.5 | 643.7 | pkg | 595.8/602.9/606.4 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 3 | 200.9/205.8/219.6 | 152.1 | 158.8 | bin | 192.4/197.5/202.2 | 5 |
| cursor-agent | 2026.12.23-045d656 | 426.4/584.2/600.6 | 3.4 | 527.8 | pkg | 445.1/470.2/476.2 | 5 |
| qwen code | 0.32.0 | 413.6/416.9/673.7 | 264.3 | 318.2 | pkg | 30.7/31.6/33.0 | 5 |
| codebuff | 1.0.689 | 219.9/222.4/258.0 | 142.1 | 139.4 | bin | 229.2/230.4/237.8 | 5 |
| kilo code | 7.11.3 | 2243.2/2260.9/2364.9 | 1016.4 | 757.8 | pkg | 663.3/668.3/668.7 | 5 |
| droid | 1.42.0 | 190.8/195.6/199.9 | 239.0 | 183.8 | bin | 195.3/199.6/214.5 | 5 |
| kimi code | 2.11.1 | 1264.2/1364.6/1492.4 | 411.9 | 192.6 | bin | 524.7/528.5/531.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 39.9/50.5/54.1 | 81.1 | 281.1 | bin | 6.2/6.7/7.5 | 5 |
| cline | 3.0.77 | 623.7/628.1/659.4 | 220.2 | 344.1 | pkg | 702.6/754.6/761.8 | 5 |
| continue | 1.5.47 | 1083.9/1090.5/1097.7 | 315.6 | 82.7 | pkg | 911.7/920.2/923.8 | 5 |
| iflow cli | 0.5.19 | 1027.6/1033.3/1057.8 | 346.2 | 181.0 | pkg | 954.3/958.0/963.8 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 104.8/123.5/124.9 | 97.6 | 207.4 | bin | 64.4/67.2/68.2 | 5 |

</details>

_Generated 2026-12-27T11:34:37Z on Linux x86_64 (7.0.0-1024-azure), load 0.98 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
