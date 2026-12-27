![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **78 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 24.0/24.7/31.7 | 48.9 | 98.2 | bin | 9.1/10.0/11.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 82.1/83.1/95.9 | 119.5 | 326.5 | bin | 12.3/12.7/13.1 | 5 |
| codex | codex-cli 0.180.0 | 43.2/44.5/45.7 | 135.4 | 436.4 | pkg | 42.1/43.6/44.3 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 15.2/15.8/16.9 | 40.5 | 159.8 | bin | 14.2/14.7/15.0 | 5 |
| pi | 1.12.0 | 326.2/333.1/335.3 | 124.8 | 125.1 | pkg | 252.0/254.1/258.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 21.9/22.7/24.5 | 50.8 | 162.4 | bin | 8.3/9.6/9.7 | 5 |
| gemini cli | 0.74.1 | 1740.4/1749.3/1760.1 | 157.3 | 126.1 | pkg | 1642.2/1648.3/1662.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 565.7/639.5/801.9 | 382.8 | 258.3 | pkg | 134.2/135.5/135.7 | 5 |
| crush | crush version v1.2.1 | 199.1/204.6/431.3 | 162.2 | 152.4 | pkg | 150.3/152.0/153.6 | 5 |
| aider | aider 0.86.2 | 737.1/743.4/744.8 | 68.5 | 643.7 | pkg | 802.9/826.2/828.2 | 5 |
| amp | 0.0.1798344042-g4c85a9 (released 2026-12-27T04:00:42.000Z, 3 | 259.7/268.8/280.5 | 153.3 | 158.8 | bin | 258.7/277.4/290.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 575.9/793.2/853.2 | 3.4 | 527.8 | pkg | 597.0/629.7/630.3 | 5 |
| qwen code | 0.32.0 | 585.0/587.8/900.0 | 266.0 | 318.2 | pkg | 39.3/39.6/39.8 | 5 |
| codebuff | 1.0.689 | 283.3/288.8/292.8 | 139.0 | 139.4 | bin | 298.7/304.4/316.5 | 5 |
| kilo code | 7.11.3 | 3054.0/3073.6/3196.8 | 1008.5 | 757.8 | pkg | 882.6/893.3/896.5 | 5 |
| droid | 1.42.0 | 252.1/257.0/276.4 | 238.2 | 183.8 | bin | 251.3/266.6/276.1 | 5 |
| kimi code | 2.11.0 | 1503.4/1599.7/1752.7 | 411.5 | 192.5 | bin | 703.4/719.4/720.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 45.6/65.4/76.7 | 80.2 | 281.1 | bin | 10.0/11.0/13.9 | 5 |
| cline | 3.0.77 | 819.2/835.9/840.0 | 220.7 | 344.1 | pkg | 962.2/1233.6/1246.7 | 5 |
| continue | 1.5.47 | 1530.0/1541.7/1584.6 | 314.1 | 82.7 | pkg | 1214.9/1219.6/1222.1 | 5 |
| iflow cli | 0.5.19 | 1369.3/1374.0/1391.0 | 346.3 | 181.0 | pkg | 1293.1/1309.5/1320.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 141.2/159.6/167.2 | 97.4 | 207.4 | bin | 87.1/87.9/90.1 | 5 |

</details>

_Generated 2026-12-27T07:48:30Z on Linux x86_64 (7.0.0-1024-azure), load 1.67 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
