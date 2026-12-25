![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **67 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 19.3/19.8/23.0 | 48.3 | 97.0 | bin | 7.1/14.2/22.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 67.6/69.9/620.5 | 120.2 | 326.5 | bin | 9.8/10.7/11.2 | 5 |
| codex | codex-cli 0.180.0 | 36.4/36.8/38.4 | 120.2 | 436.4 | pkg | 34.6/35.8/39.9 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 14.4/15.2/15.7 | 41.5 | 170.5 | bin | 12.1/12.2/13.0 | 5 |
| pi | 1.11.0 | 244.3/246.3/254.5 | 126.0 | 125.1 | pkg | 187.3/188.6/189.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 17.3/18.3/20.6 | 50.6 | 162.4 | bin | 7.0/8.5/9.2 | 5 |
| gemini cli | 0.74.1 | 1293.5/1306.9/1326.6 | 156.7 | 126.1 | pkg | 1218.0/1245.3/1258.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 442.2/447.3/622.3 | 381.2 | 258.3 | pkg | 108.2/112.1/113.7 | 5 |
| crush | crush version v1.2.1 | 159.8/162.3/347.3 | 162.7 | 152.4 | pkg | 116.6/117.8/119.3 | 5 |
| aider | aider 0.86.2 | 543.7/546.3/549.3 | 68.4 | 643.7 | pkg | 615.6/629.5/638.4 | 5 |
| amp | 0.0.1798200054-gda733e (released 2026-12-25T12:00:54.000Z, 3 | 208.5/219.1/243.5 | 152.1 | 158.8 | bin | 202.1/233.6/357.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 437.0/599.4/627.1 | 3.4 | 527.8 | pkg | 453.7/466.6/470.0 | 5 |
| qwen code | 0.31.1 | 422.6/427.3/707.0 | 271.9 | 315.5 | pkg | 31.9/32.0/33.5 | 5 |
| codebuff | 1.0.689 | 223.9/229.6/232.4 | 138.8 | 139.4 | bin | 236.9/242.9/247.1 | 5 |
| kilo code | 7.11.3 | 2268.5/2297.4/2479.1 | 1050.5 | 757.8 | pkg | 679.1/688.2/712.5 | 5 |
| droid | 1.42.0 | 192.3/197.2/198.2 | 238.5 | 183.8 | bin | 192.7/203.6/216.1 | 5 |
| kimi code | 2.11.0 | 1143.3/1337.5/1404.5 | 393.7 | 192.5 | bin | 533.2/568.7/574.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.4/50.7/60.0 | 81.1 | 281.1 | bin | 5.3/5.8/8.2 | 5 |
| cline | 3.0.77 | 619.7/623.1/632.5 | 221.6 | 344.1 | pkg | 722.1/725.4/740.6 | 5 |
| continue | 1.5.47 | 1110.9/1116.4/1155.1 | 310.4 | 82.7 | pkg | 910.1/926.1/937.3 | 5 |
| iflow cli | 0.5.19 | 1026.4/1034.5/1067.6 | 348.6 | 181.2 | pkg | 956.4/968.0/969.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 107.3/119.9/123.5 | 97.5 | 207.4 | bin | 66.0/68.0/68.5 | 5 |

</details>

_Generated 2026-12-25T15:13:10Z on Linux x86_64 (7.0.0-1024-azure), load 1.83 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
