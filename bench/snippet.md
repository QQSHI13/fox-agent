![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **57 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.1/18.3/23.9 | 48.0 | 97.8 | bin | 5.4/5.6/6.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 54.9/56.2/63.9 | 119.8 | 326.5 | bin | 5.7/6.5/7.8 | 5 |
| codex | codex-cli 0.180.0 | 29.9/31.5/39.6 | 134.4 | 436.4 | pkg | 28.4/29.7/32.2 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 10.7/11.1/13.1 | 42.0 | 170.5 | bin | 8.4/9.2/9.3 | 5 |
| pi | 1.12.0 | 214.8/219.6/220.8 | 125.0 | 125.1 | pkg | 159.9/166.8/168.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 14.6/15.1/16.2 | 50.8 | 162.4 | bin | 3.9/4.8/5.8 | 5 |
| gemini cli | 0.74.1 | 1140.5/1155.2/1163.7 | 157.6 | 126.1 | pkg | 1055.5/1067.7/1069.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 399.7/443.8/573.2 | 382.9 | 258.3 | pkg | 94.4/97.0/98.4 | 5 |
| crush | crush version v1.2.1 | 137.2/142.0/385.5 | 157.3 | 152.4 | pkg | 91.1/96.0/100.0 | 5 |
| aider | aider 0.86.2 | 457.8/465.1/467.2 | 68.7 | 643.7 | pkg | 516.5/527.7/531.1 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 2 | 179.1/183.8/197.6 | 153.6 | 158.8 | bin | 168.7/169.8/174.6 | 5 |
| cursor-agent | 2026.12.23-045d656 | 376.4/522.0/526.5 | 3.5 | 527.8 | pkg | 397.5/401.6/405.7 | 5 |
| qwen code | 0.32.0 | 357.3/361.5/595.8 | 266.7 | 318.2 | pkg | 25.9/26.4/31.3 | 5 |
| codebuff | 1.0.689 | 208.9/212.3/217.4 | 139.5 | 139.4 | bin | 216.3/219.0/219.5 | 5 |
| kilo code | 7.11.3 | 2140.7/2214.1/2301.8 | 1015.3 | 757.8 | pkg | 650.4/654.6/659.3 | 5 |
| droid | 1.42.0 | 187.9/195.7/286.6 | 237.8 | 183.8 | bin | 193.7/197.7/205.8 | 5 |
| kimi code | 2.11.0 | 1129.2/1157.0/1414.2 | 411.9 | 192.5 | bin | 471.9/480.5/483.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 22.2/48.1/53.8 | 81.1 | 281.1 | bin | 4.8/5.5/6.2 | 5 |
| cline | 3.0.77 | 597.4/604.1/613.3 | 219.7 | 344.1 | pkg | 697.7/717.9/723.6 | 5 |
| continue | 1.5.47 | 1090.0/1099.6/1108.6 | 314.3 | 82.7 | pkg | 792.8/816.0/818.4 | 5 |
| iflow cli | 0.5.19 | 920.0/925.7/948.8 | 344.6 | 181.2 | pkg | 862.8/872.6/874.8 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 99.0/120.7/133.5 | 97.7 | 207.4 | bin | 58.1/60.6/62.7 | 5 |

</details>

_Generated 2026-12-27T02:24:51Z on Linux x86_64 (7.0.0-1021-aws), load 1.07 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
