![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **60 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 16.1/17.8/25.0 | 47.8 | 97.1 | bin | 5.0/5.6/6.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 59.7/60.5/66.4 | 120.0 | 326.5 | bin | 5.6/6.8/9.4 | 5 |
| codex | codex-cli 0.180.0 | 32.1/33.1/34.5 | 134.5 | 436.4 | pkg | 30.3/31.3/31.9 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 11.7/12.7/13.1 | 37.5 | 170.5 | bin | 9.7/9.9/10.4 | 5 |
| pi | 1.12.0 | 228.1/236.3/238.3 | 124.2 | 125.1 | pkg | 173.8/179.2/179.6 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 14.9/16.8/19.7 | 50.6 | 162.4 | bin | 4.7/5.4/7.3 | 5 |
| gemini cli | 0.74.1 | 1165.7/1179.3/1189.8 | 157.7 | 126.1 | pkg | 1082.9/1091.4/1093.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 393.8/407.4/569.3 | 377.1 | 258.3 | pkg | 97.7/97.9/100.3 | 5 |
| crush | crush version v1.2.1 | 139.1/142.9/381.5 | 158.2 | 152.4 | pkg | 99.4/103.9/104.6 | 5 |
| aider | aider 0.86.2 | 471.7/474.3/475.3 | 68.6 | 643.7 | pkg | 540.2/548.6/548.7 | 5 |
| amp | 0.0.1798243262-g8aed29 (released 2026-12-26T00:01:02.000Z, 3 | 179.8/186.8/189.6 | 153.4 | 158.8 | bin | 178.3/184.9/187.0 | 5 |
| cursor-agent | 2026.12.23-045d656 | 383.9/516.6/528.3 | 3.5 | 527.8 | pkg | 405.8/409.6/413.5 | 5 |
| qwen code | 0.31.1 | 346.5/355.5/580.9 | 270.7 | 315.5 | pkg | 24.0/28.1/28.2 | 5 |
| codebuff | 1.0.689 | 207.4/212.5/213.1 | 139.6 | 139.4 | bin | 213.0/216.1/223.5 | 5 |
| kilo code | 7.11.3 | 2180.9/2211.8/2287.6 | 1011.0 | 757.8 | pkg | 650.1/654.3/655.8 | 5 |
| droid | 1.42.0 | 184.5/192.8/196.0 | 238.7 | 183.8 | bin | 191.6/196.5/200.6 | 5 |
| kimi code | 2.11.0 | 1105.8/1148.9/1317.6 | 410.6 | 192.5 | bin | 457.6/462.1/465.1 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 23.0/42.3/45.2 | 80.7 | 281.1 | bin | 3.9/5.3/5.5 | 5 |
| cline | 3.0.77 | 592.6/599.1/608.3 | 220.8 | 344.1 | pkg | 676.0/691.4/704.2 | 5 |
| continue | 1.5.47 | 1071.3/1088.9/1090.2 | 315.6 | 82.7 | pkg | 805.9/811.7/813.7 | 5 |
| iflow cli | 0.5.19 | 919.7/922.6/936.8 | 347.4 | 181.2 | pkg | 860.0/867.7/869.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 97.9/116.3/126.0 | 97.8 | 207.4 | bin | 58.5/60.0/61.3 | 5 |

</details>

_Generated 2026-12-26T03:32:32Z on Linux x86_64 (7.0.0-1021-aws), load 0.98 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
