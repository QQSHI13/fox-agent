![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **69 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 19.7/21.2/30.3 | 48.7 | 98.3 | bin | 6.5/8.1/8.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 67.0/67.5/113.6 | 120.0 | 326.5 | bin | 9.2/9.8/10.7 | 5 |
| codex | codex-cli 0.180.0 | 36.1/36.7/37.6 | 120.7 | 436.4 | pkg | 34.6/35.2/35.4 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.4/13.1/124.5 | 41.1 | 159.8 | bin | 12.0/12.1/12.1 | 5 |
| pi | 1.12.0 | 244.9/247.4/250.6 | 124.6 | 125.4 | pkg | 187.6/192.9/192.9 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 16.7/17.8/20.7 | 50.1 | 162.5 | bin | 6.3/7.1/7.2 | 5 |
| gemini cli | 0.74.1 | 1297.3/1303.7/1326.2 | 157.1 | 126.1 | pkg | 1211.5/1231.5/1233.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 437.0/438.2/616.7 | 384.0 | 258.3 | pkg | 109.3/110.1/112.6 | 5 |
| crush | crush version v1.2.1 | 162.4/163.3/862.7 | 162.8 | 152.4 | pkg | 116.3/117.7/119.4 | 5 |
| aider | aider 0.86.2 | 547.6/551.8/560.0 | 68.5 | 643.7 | pkg | 610.1/620.0/662.1 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 3 | 200.0/209.2/220.6 | 154.0 | 158.8 | bin | 193.9/204.0/209.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 381.5/599.7/613.7 | 3.4 | 528.6 | pkg | 413.1/415.6/420.0 | 5 |
| qwen code | 0.35.0 | 449.7/453.1/684.7 | 256.1 | 286.4 | pkg | 32.6/33.6/34.4 | 5 |
| codebuff | 1.0.689 | 221.9/222.5/224.3 | 141.7 | 139.4 | bin | 234.9/238.3/252.0 | 5 |
| kilo code | 7.11.3 | 2273.2/2341.9/2392.1 | 1003.8 | 757.8 | pkg | 670.0/673.5/676.8 | 5 |
| droid | 1.42.0 | 197.7/200.1/207.2 | 237.7 | 183.8 | bin | 193.9/204.7/218.6 | 5 |
| kimi code | 2.12.0 | 78.4/79.7/83.8 | 309.2 | 207.0 | bin | 265.6/270.3/273.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 28.5/48.9/54.5 | 80.8 | 281.1 | bin | 5.4/7.1/8.8 | 5 |
| cline | 3.0.77 | 624.9/629.9/644.7 | 221.2 | 344.4 | pkg | 765.1/773.3/928.1 | 5 |
| continue | 1.5.47 | 1228.8/1299.2/1309.5 | 314.9 | 82.7 | pkg | 917.3/923.8/927.7 | 5 |
| iflow cli | 0.5.19 | 1037.7/1059.2/1071.8 | 345.8 | 181.0 | pkg | 978.8/983.0/983.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 113.3/131.9/135.1 | 97.5 | 207.4 | bin | 67.7/70.2/71.4 | 5 |

</details>

_Generated 2026-12-30T12:01:09Z on Linux x86_64 (7.0.0-1024-azure), load 1.26 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
