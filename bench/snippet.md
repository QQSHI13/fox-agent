![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **63 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 18.0/19.5/30.1 | 48.0 | 98.3 | bin | 4.9/5.7/7.3 | 5 |
| claude code | 2.1.358 (Claude Code) | 60.7/61.5/68.3 | 120.1 | 326.5 | bin | 5.7/7.0/7.1 | 5 |
| codex | codex-cli 0.180.0 | 29.9/33.4/37.8 | 120.4 | 436.4 | pkg | 26.2/29.5/31.0 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 10.6/11.2/62.8 | 40.6 | 159.8 | bin | 8.3/8.9/9.8 | 5 |
| pi | 1.12.0 | 218.4/219.9/246.4 | 125.3 | 125.4 | pkg | 186.9/187.8/188.6 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 16.4/17.9/19.8 | 50.2 | 162.5 | bin | 5.2/7.0/7.1 | 5 |
| gemini cli | 0.74.1 | 1124.1/1174.9/1183.8 | 157.1 | 126.1 | pkg | 1021.4/1093.2/1104.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 378.0/447.0/627.8 | 382.8 | 258.3 | pkg | 89.6/94.7/95.4 | 5 |
| crush | crush version v1.2.1 | 143.8/148.2/567.8 | 156.7 | 152.4 | pkg | 98.2/101.4/101.7 | 5 |
| aider | aider 0.86.2 | 443.9/448.1/452.7 | 68.4 | 643.7 | pkg | 520.1/525.6/529.3 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 4 | 188.5/196.7/221.9 | 153.0 | 158.8 | bin | 180.4/193.9/196.9 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 339.2/579.8/591.5 | 3.5 | 528.6 | pkg | 356.4/361.0/369.5 | 5 |
| qwen code | 0.35.0 | 383.3/386.0/590.0 | 256.1 | 286.4 | pkg | 25.6/27.4/28.9 | 5 |
| codebuff | 1.0.689 | 208.7/212.4/224.0 | 139.6 | 139.4 | bin | 214.9/216.5/221.4 | 5 |
| kilo code | 7.11.3 | 2091.0/2266.8/2274.4 | 1006.6 | 757.8 | pkg | 620.5/638.5/670.6 | 5 |
| droid | 1.42.0 | 184.8/196.7/213.0 | 239.2 | 183.8 | bin | 197.1/203.1/215.2 | 5 |
| kimi code | 2.12.0 | 71.3/75.3/321.8 | 300.2 | 207.0 | bin | 221.6/230.1/254.0 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 30.5/45.9/49.1 | 80.8 | 281.1 | bin | 4.2/6.2/6.6 | 5 |
| cline | 3.0.77 | 590.3/594.7/653.0 | 220.9 | 344.4 | pkg | 656.5/667.9/685.0 | 5 |
| continue | 1.5.47 | 948.7/1007.2/1025.9 | 310.5 | 82.7 | pkg | 802.2/813.6/849.1 | 5 |
| iflow cli | 0.5.19 | 882.9/889.5/920.6 | 344.9 | 181.0 | pkg | 828.1/866.4/885.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 104.5/124.0/130.5 | 97.5 | 207.4 | bin | 57.9/61.0/61.1 | 5 |

</details>

_Generated 2026-12-30T12:17:21Z on Linux x86_64 (7.0.0-1024-azure), load 1.11 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
