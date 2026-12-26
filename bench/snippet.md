![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **61 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.2/17.7/23.6 | 47.4 | 97.1 | bin | 5.1/5.6/5.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 55.8/57.1/62.5 | 119.8 | 326.5 | bin | 5.5/6.0/6.6 | 5 |
| codex | codex-cli 0.180.0 | 31.4/32.2/34.4 | 134.6 | 436.4 | pkg | 29.1/30.8/31.2 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 11.3/12.0/14.5 | 37.3 | 170.5 | bin | 8.6/9.2/9.6 | 5 |
| pi | 1.12.0 | 221.9/227.1/227.9 | 124.6 | 125.1 | pkg | 170.9/171.5/176.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 15.2/16.3/16.8 | 50.6 | 162.4 | bin | 4.8/5.3/6.2 | 5 |
| gemini cli | 0.74.1 | 1145.2/1160.4/1161.5 | 154.4 | 126.1 | pkg | 1080.0/1090.7/1092.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 409.8/444.9/575.8 | 381.0 | 258.3 | pkg | 93.8/95.2/98.9 | 5 |
| crush | crush version v1.2.1 | 138.2/139.9/315.9 | 157.2 | 152.4 | pkg | 98.1/101.3/102.0 | 5 |
| aider | aider 0.86.2 | 468.2/470.3/470.9 | 68.6 | 643.7 | pkg | 530.4/539.8/544.3 | 5 |
| amp | 0.0.1798272050-g49ee87 (released 2026-12-26T08:00:50.000Z, 1 | 175.8/188.7/196.9 | 152.6 | 158.8 | bin | 167.9/171.6/175.0 | 5 |
| cursor-agent | 2026.12.23-045d656 | 378.1/528.0/538.2 | 3.5 | 527.8 | pkg | 397.2/406.4/407.7 | 5 |
| qwen code | 0.32.0 | 356.4/360.7/602.3 | 265.5 | 318.2 | pkg | 25.1/26.3/30.1 | 5 |
| codebuff | 1.0.689 | 213.3/220.4/223.6 | 139.0 | 139.4 | bin | 217.7/224.8/251.8 | 5 |
| kilo code | 7.11.3 | 2207.0/2285.8/2332.6 | 999.8 | 757.8 | pkg | 662.0/669.0/678.3 | 5 |
| droid | 1.42.0 | 196.1/196.7/200.3 | 237.3 | 183.8 | bin | 197.6/201.9/203.3 | 5 |
| kimi code | 2.11.0 | 1126.1/1206.5/1260.9 | 411.8 | 192.5 | bin | 466.7/495.7/511.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 24.5/43.9/52.0 | 81.1 | 281.1 | bin | 4.1/5.3/6.0 | 5 |
| cline | 3.0.77 | 598.9/604.3/611.9 | 220.3 | 344.1 | pkg | 685.6/702.5/710.1 | 5 |
| continue | 1.5.47 | 1069.3/1086.3/1088.9 | 311.0 | 82.7 | pkg | 778.6/801.3/802.1 | 5 |
| iflow cli | 0.5.19 | 908.2/916.6/923.7 | 344.6 | 181.2 | pkg | 856.1/861.5/864.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 102.0/119.7/129.2 | 97.6 | 207.4 | bin | 56.0/57.3/60.0 | 5 |

</details>

_Generated 2026-12-26T09:17:20Z on Linux x86_64 (7.0.0-1021-aws), load 0.96 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
