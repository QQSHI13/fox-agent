![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **76 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 19.7/20.8/23.6 | 48.5 | 98.3 | bin | 7.6/8.3/9.2 | 5 |
| claude code | 2.1.358 (Claude Code) | 67.7/70.2/85.6 | 119.3 | 326.5 | bin | 10.2/11.2/11.7 | 5 |
| codex | codex-cli 0.180.0 | 37.1/38.2/39.2 | 137.6 | 436.4 | pkg | 34.9/37.3/37.5 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.7/12.9/13.2 | 40.8 | 159.8 | bin | 12.1/12.3/12.4 | 5 |
| pi | 1.12.0 | 245.2/249.4/252.2 | 124.3 | 125.4 | pkg | 188.4/192.7/192.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 17.4/18.1/19.7 | 50.2 | 162.5 | bin | 8.0/8.1/8.4 | 5 |
| gemini cli | 0.74.1 | 1303.1/1328.2/1342.1 | 156.7 | 126.1 | pkg | 1239.3/1252.1/1254.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 436.4/462.8/647.2 | 382.6 | 258.3 | pkg | 108.7/109.5/110.7 | 5 |
| crush | crush version v1.2.1 | 159.9/169.6/463.3 | 162.9 | 152.4 | pkg | 122.4/126.6/128.1 | 5 |
| aider | aider 0.86.2 | 553.0/560.6/562.3 | 68.4 | 643.7 | pkg | 631.3/671.4/676.5 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 4 | 203.9/212.2/227.5 | 153.6 | 158.8 | bin | 203.0/205.3/209.6 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 383.8/609.8/685.2 | 3.4 | 528.6 | pkg | 419.4/424.7/424.9 | 5 |
| qwen code | 0.35.0 | 449.6/450.9/691.4 | 257.8 | 286.4 | pkg | 31.2/32.7/32.9 | 5 |
| codebuff | 1.0.689 | 226.6/227.4/229.7 | 138.9 | 139.4 | bin | 236.9/238.5/239.4 | 5 |
| kilo code | 7.11.3 | 2350.3/2421.9/2580.0 | 1034.5 | 757.8 | pkg | 683.1/691.5/698.6 | 5 |
| droid | 1.42.0 | 198.9/203.5/205.5 | 239.2 | 183.8 | bin | 211.3/215.8/222.6 | 5 |
| kimi code | 2.12.0 | 77.4/79.6/83.1 | 310.4 | 207.0 | bin | 259.5/267.7/268.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 32.0/52.3/53.9 | 81.3 | 281.1 | bin | 6.1/6.6/6.8 | 5 |
| cline | 3.0.77 | 634.7/643.6/693.9 | 222.0 | 344.4 | pkg | 741.4/791.8/1029.0 | 5 |
| continue | 1.5.47 | 1226.1/1257.3/1316.4 | 311.8 | 82.7 | pkg | 936.2/946.4/948.8 | 5 |
| iflow cli | 0.5.19 | 1071.0/1084.9/1131.3 | 346.2 | 181.0 | pkg | 1007.9/1015.2/1017.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 116.8/146.4/151.0 | 97.3 | 207.4 | bin | 72.8/80.3/93.6 | 5 |

</details>

_Generated 2026-12-30T12:44:25Z on Linux x86_64 (7.0.0-1024-azure), load 0.78 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
