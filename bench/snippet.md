![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **59 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 16.9/17.2/20.1 | 48.3 | 98.2 | bin | 5.3/5.8/7.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 56.2/56.8/62.5 | 120.0 | 326.5 | bin | 5.6/6.0/8.1 | 5 |
| codex | codex-cli 0.180.0 | 31.0/33.9/34.8 | 134.6 | 436.4 | pkg | 28.0/28.4/30.8 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 9.3/10.3/11.3 | 41.0 | 159.8 | bin | 8.9/9.4/9.4 | 5 |
| pi | 1.12.0 | 220.0/222.0/224.7 | 125.6 | 125.1 | pkg | 167.6/170.1/174.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 14.2/15.2/17.7 | 50.7 | 162.4 | bin | 4.5/6.3/6.4 | 5 |
| gemini cli | 0.74.1 | 1147.0/1148.2/1151.6 | 157.5 | 126.1 | pkg | 1068.2/1069.4/1074.2 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 395.2/420.0/563.5 | 377.2 | 258.3 | pkg | 94.5/95.5/97.0 | 5 |
| crush | crush version v1.2.1 | 139.1/144.5/390.7 | 157.4 | 152.4 | pkg | 100.2/101.0/101.0 | 5 |
| aider | aider 0.86.2 | 476.3/478.0/478.9 | 68.7 | 643.7 | pkg | 548.4/552.0/555.6 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 5 | 186.0/189.6/201.6 | 152.9 | 158.8 | bin | 181.7/185.9/196.0 | 5 |
| cursor-agent | 2026.12.23-045d656 | 400.9/534.0/552.7 | 3.5 | 527.8 | pkg | 408.7/424.8/432.5 | 5 |
| qwen code | 0.32.0 | 360.0/365.1/607.1 | 266.3 | 318.2 | pkg | 25.5/27.5/30.5 | 5 |
| codebuff | 1.0.689 | 212.1/214.3/225.8 | 139.5 | 139.4 | bin | 215.6/219.8/228.5 | 5 |
| kilo code | 7.11.3 | 2181.7/2222.2/2394.6 | 1018.9 | 757.8 | pkg | 660.9/669.9/674.2 | 5 |
| droid | 1.42.0 | 189.7/196.4/198.7 | 237.6 | 183.8 | bin | 198.7/200.6/201.1 | 5 |
| kimi code | 2.11.1 | 1102.4/1145.2/1330.9 | 391.7 | 192.6 | bin | 467.6/470.3/474.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 25.0/45.0/49.9 | 81.3 | 281.1 | bin | 4.2/4.5/6.0 | 5 |
| cline | 3.0.77 | 608.9/609.5/631.3 | 220.5 | 344.1 | pkg | 695.3/714.8/729.0 | 5 |
| continue | 1.5.47 | 1090.0/1093.2/1098.9 | 316.8 | 82.7 | pkg | 809.6/825.1/834.0 | 5 |
| iflow cli | 0.5.19 | 908.0/911.4/923.4 | 345.3 | 181.0 | pkg | 848.8/855.3/856.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 96.4/119.1/127.2 | 97.3 | 207.4 | bin | 55.7/57.3/58.6 | 5 |

</details>

_Generated 2026-12-27T13:14:50Z on Linux x86_64 (7.0.0-1021-aws), load 1.19 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
