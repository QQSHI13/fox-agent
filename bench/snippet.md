![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **78 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 24.3/28.9/34.0 | 48.5 | 98.3 | bin | 8.0/9.4/9.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 80.6/82.4/94.0 | 119.7 | 326.5 | bin | 9.0/9.8/12.8 | 5 |
| codex | codex-cli 0.180.0 | 42.2/43.0/43.8 | 120.6 | 436.4 | pkg | 39.0/40.7/40.8 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.8/13.3/199.6 | 40.0 | 159.8 | bin | 12.0/12.7/13.2 | 5 |
| pi | 1.12.0 | 309.9/315.7/318.7 | 124.5 | 125.4 | pkg | 233.0/237.0/240.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.3/21.7/26.2 | 50.3 | 162.5 | bin | 7.7/9.9/11.2 | 5 |
| gemini cli | 0.74.1 | 1606.8/1614.6/1631.4 | 157.6 | 126.1 | pkg | 1503.8/1508.5/1517.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 562.8/654.3/789.1 | 383.4 | 258.3 | pkg | 127.4/132.1/138.2 | 5 |
| crush | crush version v1.2.1 | 189.2/191.7/535.4 | 159.1 | 152.4 | pkg | 137.2/138.0/140.1 | 5 |
| aider | aider 0.86.2 | 660.7/669.0/678.1 | 68.4 | 643.7 | pkg | 799.9/808.4/844.5 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 3 | 266.8/278.1/285.6 | 153.2 | 158.8 | bin | 251.1/260.3/268.8 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 480.3/756.8/770.0 | 3.5 | 528.6 | pkg | 508.8/525.3/526.4 | 5 |
| qwen code | 0.35.0 | 561.5/567.4/863.4 | 257.1 | 286.4 | pkg | 35.6/37.1/42.1 | 5 |
| codebuff | 1.0.689 | 298.1/317.3/322.2 | 139.7 | 139.4 | bin | 304.1/319.0/320.8 | 5 |
| kilo code | 7.11.3 | 3043.6/3107.9/3373.3 | 986.8 | 757.8 | pkg | 934.0/945.6/948.5 | 5 |
| droid | 1.42.0 | 238.7/253.5/256.6 | 239.5 | 183.8 | bin | 249.6/261.9/270.0 | 5 |
| kimi code | 2.12.0 | 95.3/96.1/100.1 | 309.7 | 207.0 | bin | 320.2/334.0/341.0 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 33.4/65.3/68.5 | 80.9 | 281.1 | bin | 7.3/8.3/8.6 | 5 |
| cline | 3.0.77 | 820.6/826.0/845.6 | 223.1 | 344.4 | pkg | 939.3/944.5/1050.3 | 5 |
| continue | 1.5.47 | 1444.2/1459.8/1474.3 | 311.1 | 82.7 | pkg | 1117.9/1140.7/1149.9 | 5 |
| iflow cli | 0.5.19 | 1262.9/1275.2/1294.6 | 345.5 | 181.0 | pkg | 1168.5/1177.8/1199.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 145.2/155.1/161.7 | 97.8 | 207.4 | bin | 79.0/81.5/83.7 | 5 |

</details>

_Generated 2026-12-30T11:54:36Z on Linux x86_64 (7.0.0-1024-azure), load 1.39 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
