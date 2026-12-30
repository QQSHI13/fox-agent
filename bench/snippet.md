![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **362 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 20.6/24.4/26.1 | 48.7 | 98.3 | bin | 7.6/8.1/9.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 70.2/74.1/109.5 | 120.3 | 326.5 | bin | 10.5/11.9/12.1 | 5 |
| codex | codex-cli 0.180.0 | 38.3/40.0/41.7 | 119.7 | 436.4 | pkg | 38.7/39.1/39.7 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 13.6/14.2/90.2 | 35.8 | 159.8 | bin | 12.4/14.0/14.0 | 5 |
| pi | 1.12.0 | 247.7/253.1/260.7 | 123.3 | 125.4 | pkg | 193.3/203.7/211.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 19.5/22.2/24.0 | 50.3 | 162.5 | bin | 5.7/6.6/6.6 | 5 |
| gemini cli | 0.74.1 | 1455.4/1491.7/1522.3 | 155.3 | 126.1 | pkg | 1361.1/1441.6/1452.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 503.1/525.2/702.6 | 380.8 | 258.3 | pkg | 116.3/122.2/123.7 | 5 |
| crush | crush version v1.2.1 | 170.8/178.8/637.4 | 163.1 | 152.4 | pkg | 123.0/124.8/126.8 | 5 |
| aider | aider 0.86.2 | 590.7/620.1/653.2 | 68.4 | 643.7 | pkg | 684.6/709.8/721.5 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 3 | 240.2/263.4/276.6 | 153.4 | 158.8 | bin | 234.8/252.7/253.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 442.7/685.6/703.5 | 3.5 | 528.6 | pkg | 479.5/491.0/494.8 | 5 |
| qwen code | 0.35.0 | 499.8/507.9/786.2 | 256.3 | 286.4 | pkg | 38.0/38.2/38.6 | 5 |
| codebuff | 1.0.689 | 255.3/262.0/263.8 | 140.0 | 139.4 | bin | 258.2/265.5/268.1 | 5 |
| kilo code | 7.11.3 | 2541.9/2711.8/2780.8 | 986.6 | 757.8 | pkg | 775.4/824.5/831.4 | 5 |
| droid | 1.42.0 | 213.3/225.0/235.9 | 238.1 | 183.8 | bin | 227.2/240.1/245.3 | 5 |
| kimi code | 2.12.0 | 85.2/88.2/89.3 | 323.5 | 207.0 | bin | 267.7/294.5/294.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 32.2/55.2/61.0 | 80.6 | 281.1 | bin | 6.3/7.7/9.7 | 5 |
| cline | 3.0.77 | 665.0/701.5/736.0 | 220.7 | 344.4 | pkg | 775.2/788.5/863.7 | 5 |
| continue | 1.5.47 | 1168.3/1210.5/1230.6 | 311.8 | 82.7 | pkg | 1013.7/1031.1/1047.2 | 5 |
| iflow cli | 0.5.19 | 1116.2/1134.6/1148.4 | 346.4 | 181.0 | pkg | 1049.9/1078.8/1084.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 109.0/143.9/155.0 | 97.6 | 207.4 | bin | 64.3/68.1/71.5 | 5 |

</details>

_Generated 2026-12-30T11:58:14Z on Linux x86_64 (7.0.0-1024-azure), load 0.84 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
