![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **78 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 21.8/24.4/25.8 | 46.6 | 97.1 | bin | 7.4/11.3/11.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 76.0/79.5/91.9 | 120.2 | 326.5 | bin | 11.2/12.2/12.6 | 5 |
| codex | codex-cli 0.180.0 | 41.2/42.0/45.3 | 121.0 | 436.4 | pkg | 39.3/41.2/42.2 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 15.8/16.9/17.8 | 42.0 | 170.5 | bin | 14.0/14.2/14.4 | 5 |
| pi | 1.12.0 | 278.4/283.1/288.3 | 121.9 | 125.1 | pkg | 218.3/218.8/219.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 21.0/21.2/22.2 | 50.6 | 162.4 | bin | 8.3/9.1/9.3 | 5 |
| gemini cli | 0.74.1 | 1438.2/1459.4/1474.5 | 156.1 | 126.1 | pkg | 1337.2/1414.9/1425.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 494.5/499.7/692.0 | 378.6 | 258.3 | pkg | 118.3/119.5/120.8 | 5 |
| crush | crush version v1.2.1 | 174.0/178.7/600.7 | 161.4 | 152.4 | pkg | 131.1/133.8/136.5 | 5 |
| aider | aider 0.86.2 | 608.3/611.3/640.2 | 68.5 | 643.7 | pkg | 685.9/706.3/715.3 | 5 |
| amp | 0.0.1798243262-g8aed29 (released 2026-12-26T00:01:02.000Z, 4 | 232.3/236.8/244.7 | 151.7 | 158.8 | bin | 226.7/241.9/249.0 | 5 |
| cursor-agent | 2026.12.23-045d656 | 471.6/654.0/673.2 | 3.2 | 527.8 | pkg | 499.4/511.6/523.0 | 5 |
| qwen code | 0.31.1 | 455.7/471.2/924.4 | 262.8 | 315.5 | pkg | 34.6/36.7/36.8 | 5 |
| codebuff | 1.0.689 | 233.4/235.0/239.2 | 138.0 | 139.4 | bin | 253.9/254.6/257.1 | 5 |
| kilo code | 7.11.3 | 2527.0/2791.5/2865.4 | 984.2 | 757.8 | pkg | 732.8/771.1/798.0 | 5 |
| droid | 1.42.0 | 211.9/223.5/228.3 | 238.6 | 183.8 | bin | 209.5/221.8/239.7 | 5 |
| kimi code | 2.11.0 | 1389.5/1479.3/1580.0 | 411.4 | 192.5 | bin | 578.2/612.4/614.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 47.0/54.0/63.6 | 80.5 | 281.1 | bin | 6.2/7.5/8.5 | 5 |
| cline | 3.0.77 | 675.0/698.6/743.6 | 220.4 | 344.1 | pkg | 779.1/800.0/830.3 | 5 |
| continue | 1.5.47 | 1247.1/1253.4/1269.4 | 308.9 | 82.7 | pkg | 1047.6/1090.1/1090.4 | 5 |
| iflow cli | 0.5.19 | 1139.5/1158.9/1166.1 | 342.7 | 181.2 | pkg | 1075.3/1103.1/1112.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 126.1/148.1/155.5 | 97.6 | 207.4 | bin | 75.8/78.6/79.3 | 5 |

</details>

_Generated 2026-12-26T04:15:41Z on Linux x86_64 (7.0.0-1024-azure), load 1.1 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
