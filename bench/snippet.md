![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **43 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 19.7/21.0/27.5 | 59.3 | 117.3 | bin | 6.3/8.0/8.5 | 5 |
| claude code | 2.1.336 (Claude Code) | 176.7/182.7/204.1 | 188.1 | 425.9 | bin | 10.2/10.8/10.9 | 5 |
| codex | codex-cli 0.174.0 | 36.0/37.3/38.5 | 113.5 | 409.6 | pkg | 32.8/35.1/36.2 | 5 |
| jcode | jcode v1.4.0 (bd3c2a497) | 13.7/14.5/15.4 | 40.3 | 155.4 | bin | 12.5/12.9/13.9 | 5 |
| pi | 1.8.0 | 238.7/241.9/245.3 | 121.9 | 127.2 | pkg | 184.5/185.8/187.4 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 22.9/24.5/24.7 | 71.8 | 246.1 | bin | 8.2/9.1/10.4 | 5 |
| gemini cli | 0.72.0 | 1284.1/1289.8/1297.2 | 154.0 | 102.7 | pkg | 1203.9/1205.6/1212.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.120. | 446.6/455.8/625.9 | 369.7 | 237.3 | pkg | 88.4/89.2/90.3 | 5 |
| crush | crush version v0.105.0 | 154.8/157.4/426.7 | 159.6 | 145.2 | pkg | 115.9/117.0/118.3 | 5 |
| aider | aider 0.86.2 | 535.5/537.2/560.4 | 68.5 | 643.7 | pkg | 597.4/600.0/605.4 | 5 |
| amp | 0.0.1796371240-g779b68 (released 2026-12-04T08:00:40.000Z, 1 | 193.1/197.4/199.5 | 151.2 | 157.7 | bin | 182.9/196.9/200.5 | 5 |
| cursor-agent | 2026.12.02-8b70b6c | 396.5/570.2/575.3 | 3.2 | 565.0 | pkg | 432.4/447.8/448.6 | 5 |
| qwen code | 0.29.4 | 381.0/386.8/582.8 | 262.3 | 304.6 | pkg | 34.1/35.3/35.9 | 5 |
| codebuff | 1.0.689 | 218.2/221.4/230.3 | 136.5 | 139.4 | bin | 224.8/228.0/235.0 | 5 |
| kilo code | 7.8.40 | 1725.6/1751.7/1755.1 | 891.9 | 733.3 | pkg | 642.5/650.4/650.9 | 5 |
| droid | 1.27.0 | 102.6/111.4/116.2 | 266.0 | 355.9 | bin | 99.3/102.7/119.2 | 5 |
| kimi code | 2.9.0 | 1270.4/1299.9/1441.0 | 409.6 | 196.0 | bin | 517.9/523.0/558.5 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 32.7/47.2/52.7 | 79.3 | 269.2 | bin | 5.9/6.4/6.7 | 5 |
| cline | 3.0.76 | 915.7/951.4/991.1 | 254.4 | 344.1 | pkg | 687.2/707.3/742.1 | 5 |
| continue | 1.5.47 | 1065.9/1071.2/1119.3 | 308.2 | 82.7 | pkg | 900.7/915.3/928.1 | 5 |
| iflow cli | 0.5.19 | 1025.4/1034.9/1042.4 | 340.6 | 180.4 | pkg | 958.4/979.9/983.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 110.9/118.1/121.5 | 97.2 | 207.4 | bin | 64.0/65.0/65.8 | 5 |

</details>

_Generated 2026-12-04T10:02:32Z on Linux x86_64 (7.0.0-1020-azure), load 0.95 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
