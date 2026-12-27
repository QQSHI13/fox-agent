![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **75 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 25.0/29.0/30.7 | 48.9 | 98.2 | bin | 7.7/9.5/13.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 82.5/83.8/95.4 | 120.2 | 326.5 | bin | 11.0/12.2/14.2 | 5 |
| codex | codex-cli 0.180.0 | 43.5/44.7/48.9 | 120.5 | 436.4 | pkg | 41.3/43.3/43.6 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 14.7/15.4/15.9 | 40.8 | 159.8 | bin | 14.2/14.3/14.5 | 5 |
| pi | 1.12.0 | 329.1/330.4/338.5 | 124.6 | 125.1 | pkg | 248.6/252.6/254.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 21.2/22.4/23.9 | 50.8 | 162.4 | bin | 8.0/9.5/10.2 | 5 |
| gemini cli | 0.74.1 | 1736.1/1740.7/1742.5 | 157.8 | 126.1 | pkg | 1639.9/1654.8/1656.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 570.6/579.1/774.1 | 380.2 | 258.3 | pkg | 133.5/135.4/139.0 | 5 |
| crush | crush version v1.2.1 | 207.6/212.2/583.3 | 162.4 | 152.4 | pkg | 158.2/161.9/166.3 | 5 |
| aider | aider 0.86.2 | 731.5/741.6/758.8 | 68.5 | 643.7 | pkg | 821.8/833.0/838.0 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 4 | 266.1/278.9/308.7 | 153.0 | 158.8 | bin | 261.7/270.8/271.5 | 5 |
| cursor-agent | 2026.12.23-045d656 | 584.5/783.2/794.5 | 3.3 | 527.8 | pkg | 614.2/625.8/632.7 | 5 |
| qwen code | 0.32.0 | 573.8/581.4/910.7 | 264.3 | 318.2 | pkg | 38.5/38.9/40.4 | 5 |
| codebuff | 1.0.689 | 285.0/293.2/301.1 | 139.1 | 139.4 | bin | 289.5/298.3/303.9 | 5 |
| kilo code | 7.11.3 | 2890.4/2995.0/3159.3 | 1008.2 | 757.8 | pkg | 872.2/880.2/881.9 | 5 |
| droid | 1.42.0 | 234.0/248.7/257.8 | 238.4 | 183.8 | bin | 244.7/253.8/258.7 | 5 |
| kimi code | 2.11.1 | 1443.9/1474.5/1535.7 | 413.1 | 192.6 | bin | 661.5/732.5/752.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 38.0/61.3/68.5 | 79.9 | 281.1 | bin | 7.2/8.4/8.7 | 5 |
| cline | 3.0.77 | 799.1/803.5/817.0 | 220.8 | 344.1 | pkg | 957.8/1358.3/1405.7 | 5 |
| continue | 1.5.47 | 1457.0/1472.7/1538.7 | 315.2 | 82.7 | pkg | 1122.0/1156.3/1173.2 | 5 |
| iflow cli | 0.5.19 | 1317.7/1328.2/1348.1 | 346.8 | 181.0 | pkg | 1250.4/1263.4/1316.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 143.1/155.5/165.4 | 97.8 | 207.4 | bin | 88.3/90.9/91.2 | 5 |

</details>

_Generated 2026-12-27T12:20:07Z on Linux x86_64 (7.0.0-1024-azure), load 0.96 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
