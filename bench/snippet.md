![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **63 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 18.9/19.9/25.2 | 48.4 | 98.1 | bin | 5.9/7.7/9.2 | 5 |
| claude code | 2.1.358 (Claude Code) | 63.4/63.9/72.8 | 119.9 | 326.5 | bin | 8.6/9.0/9.6 | 5 |
| codex | codex-cli 0.180.0 | 35.5/37.2/38.8 | 134.8 | 436.4 | pkg | 33.1/35.4/36.3 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 13.8/14.4/15.1 | 42.0 | 170.5 | bin | 11.9/12.1/12.8 | 5 |
| pi | 1.12.0 | 238.5/243.0/244.2 | 124.9 | 125.1 | pkg | 186.3/188.2/190.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 17.4/18.0/19.5 | 50.9 | 162.4 | bin | 6.8/7.2/8.1 | 5 |
| gemini cli | 0.74.1 | 1271.9/1280.5/1287.7 | 157.4 | 126.1 | pkg | 1202.3/1218.6/1223.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 431.6/450.5/617.3 | 381.1 | 258.3 | pkg | 106.1/107.1/107.3 | 5 |
| crush | crush version v1.2.1 | 156.6/163.1/365.6 | 162.6 | 152.4 | pkg | 116.9/120.6/126.5 | 5 |
| aider | aider 0.86.2 | 536.0/545.6/562.6 | 68.4 | 643.7 | pkg | 599.5/606.9/611.6 | 5 |
| amp | 0.0.1798286451-gb7ff14 (released 2026-12-26T12:00:51.000Z, 3 | 196.1/202.0/223.4 | 152.9 | 158.8 | bin | 196.7/204.5/214.5 | 5 |
| cursor-agent | 2026.12.23-045d656 | 427.9/583.4/595.2 | 3.4 | 527.8 | pkg | 455.9/464.8/465.7 | 5 |
| qwen code | 0.32.0 | 412.6/415.1/668.1 | 264.6 | 318.2 | pkg | 30.5/31.1/33.6 | 5 |
| codebuff | 1.0.689 | 220.8/221.4/227.3 | 139.7 | 139.4 | bin | 229.5/230.5/233.1 | 5 |
| kilo code | 7.11.3 | 2255.9/2353.9/2505.4 | 956.5 | 757.8 | pkg | 661.8/669.0/673.2 | 5 |
| droid | 1.42.0 | 190.7/196.8/200.7 | 238.9 | 183.8 | bin | 190.3/207.3/210.7 | 5 |
| kimi code | 2.11.0 | 1224.1/1250.7/1382.9 | 410.1 | 192.5 | bin | 523.4/528.6/531.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 34.4/51.5/57.6 | 80.7 | 281.1 | bin | 7.8/10.4/13.4 | 5 |
| cline | 3.0.77 | 628.0/639.5/683.5 | 221.1 | 344.1 | pkg | 727.6/786.2/1048.1 | 5 |
| continue | 1.5.47 | 1206.2/1250.1/1271.7 | 311.2 | 82.7 | pkg | 887.6/908.3/913.0 | 5 |
| iflow cli | 0.5.19 | 1020.0/1030.0/1046.7 | 344.5 | 181.2 | pkg | 947.3/958.4/966.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 103.8/116.9/120.3 | 97.7 | 207.4 | bin | 62.9/66.6/69.1 | 5 |

</details>

_Generated 2026-12-26T12:41:02Z on Linux x86_64 (7.0.0-1024-azure), load 1.16 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
