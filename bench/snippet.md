![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **76 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 19.6/19.7/46.4 | 48.7 | 98.2 | bin | 5.9/7.7/8.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 63.2/65.6/76.3 | 120.0 | 326.5 | bin | 10.0/10.9/11.1 | 5 |
| codex | codex-cli 0.180.0 | 37.1/37.6/42.4 | 137.7 | 436.4 | pkg | 34.6/36.3/38.0 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.8/13.5/13.8 | 40.4 | 159.8 | bin | 12.0/12.5/12.9 | 5 |
| pi | 1.12.0 | 247.5/250.7/257.5 | 126.1 | 125.2 | pkg | 188.0/191.3/194.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 19.0/19.4/20.2 | 51.4 | 162.4 | bin | 7.1/7.5/9.4 | 5 |
| gemini cli | 0.74.1 | 1330.0/1344.3/1347.1 | 157.6 | 126.1 | pkg | 1242.2/1247.8/1274.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 452.6/498.8/646.8 | 263.3 | 258.3 | pkg | 110.4/112.3/114.7 | 5 |
| crush | crush version v1.2.1 | 160.9/164.6/442.6 | 163.1 | 152.4 | pkg | 117.7/118.0/119.0 | 5 |
| aider | aider 0.86.2 | 553.8/558.9/562.6 | 68.4 | 643.7 | pkg | 628.4/653.6/673.8 | 5 |
| amp | 0.0.1798459239-g35b8ba (released 2026-12-28T12:00:39.000Z, 4 | 216.8/222.0/224.7 | 153.0 | 158.8 | bin | 206.5/211.1/215.8 | 5 |
| cursor-agent | 2026.12.23-045d656 | 446.6/634.1/651.9 | 3.5 | 527.8 | pkg | 487.4/497.6/502.7 | 5 |
| qwen code | 0.33.1 | 455.1/461.3/748.8 | 266.0 | 320.7 | pkg | 35.7/37.7/39.7 | 5 |
| codebuff | 1.0.689 | 235.7/249.1/254.6 | 138.7 | 139.4 | bin | 249.5/251.4/266.7 | 5 |
| kilo code | 7.11.3 | 2506.9/2538.3/2779.5 | 992.5 | 757.8 | pkg | 737.4/764.5/771.4 | 5 |
| droid | 1.42.0 | 207.5/216.0/242.9 | 238.7 | 183.8 | bin | 212.3/221.1/232.1 | 5 |
| kimi code | 2.11.1 | 1327.3/1409.0/1710.8 | 412.1 | 192.6 | bin | 568.5/580.1/599.1 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 35.3/55.7/60.6 | 80.8 | 281.1 | bin | 6.4/9.3/9.6 | 5 |
| cline | 3.0.77 | 656.2/687.5/702.5 | 219.8 | 344.1 | pkg | 774.0/801.6/816.3 | 5 |
| continue | 1.5.47 | 1304.0/1343.3/1395.4 | 316.2 | 82.7 | pkg | 977.1/992.3/1002.4 | 5 |
| iflow cli | 0.5.19 | 1088.1/1100.1/1105.6 | 344.4 | 181.0 | pkg | 1020.4/1043.8/1089.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 119.3/141.7/150.7 | 97.7 | 207.4 | bin | 70.6/76.2/79.8 | 5 |

</details>

_Generated 2026-12-28T16:14:15Z on Linux x86_64 (7.0.0-1024-azure), load 1.16 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
