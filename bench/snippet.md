![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **87 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 25.1/25.3/31.0 | 49.3 | 98.6 | bin | 7.2/10.0/12.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 77.4/79.1/88.6 | 120.3 | 326.5 | bin | 10.3/10.9/11.0 | 5 |
| codex | codex-cli 0.180.0 | 43.4/44.7/45.7 | 134.3 | 436.4 | pkg | 40.5/43.2/44.4 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.6/15.4/416.5 | 36.6 | 164.1 | bin | 13.6/14.2/14.2 | 5 |
| pi | 1.12.0 | 326.9/328.2/331.1 | 125.3 | 125.5 | pkg | 247.4/254.7/257.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.5, Pi 1.12.0, linux-x64, JIT off | 20.5/21.8/22.5 | 50.1 | 162.5 | bin | 10.6/12.5/17.5 | 5 |
| gemini cli | 0.74.1 | 1669.7/1675.8/1690.2 | 156.7 | 126.1 | pkg | 1584.9/1593.6/1604.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 555.8/603.1/788.9 | 380.2 | 258.3 | pkg | 130.3/132.8/134.8 | 5 |
| crush | crush version v1.2.1 | 195.1/195.3/742.7 | 162.2 | 152.4 | pkg | 145.0/146.1/146.5 | 5 |
| aider | aider 0.86.2 | 703.5/708.7/714.3 | 68.5 | 643.7 | pkg | 774.0/789.7/793.0 | 5 |
| amp | 0.0.1798876844-gdcbf91 (released 2027-01-02T08:00:44.000Z, 4 | 259.4/271.2/303.2 | 153.3 | 158.9 | bin | 268.7/294.1/308.2 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 494.3/766.2/773.7 | 3.2 | 528.6 | pkg | 537.2/547.4/550.1 | 5 |
| qwen code | 0.36.1 | 542.0/547.2/841.7 | 248.1 | 288.8 | pkg | 36.7/38.0/38.4 | 5 |
| codebuff | 1.0.689 | 275.1/277.1/298.1 | 139.0 | 139.4 | bin | 284.7/285.2/305.6 | 5 |
| kilo code | 7.11.5 | 2872.7/2935.8/2964.7 | 996.7 | 759.6 | pkg | 824.3/837.1/839.7 | 5 |
| droid | 1.44.1 | 238.4/247.1/275.6 | 239.7 | 183.7 | bin | 243.2/253.1/259.3 | 5 |
| kimi code | 2.12.0 | 95.1/97.6/100.0 | 323.6 | 207.0 | bin | 316.2/318.2/322.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 37.6/61.3/68.3 | 80.1 | 281.1 | bin | 5.6/7.3/7.8 | 5 |
| cline | 3.0.77 | 793.5/817.6/1020.0 | 221.3 | 344.5 | pkg | 929.9/946.9/946.9 | 5 |
| continue | 1.5.47 | 1434.4/1449.9/1462.3 | 315.0 | 82.7 | pkg | 1144.5/1159.5/1162.0 | 5 |
| iflow cli | 0.5.19 | 1314.4/1323.6/1353.1 | 345.1 | 181.0 | pkg | 1222.0/1239.4/1246.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 140.9/159.3/168.6 | 97.6 | 207.4 | bin | 80.6/83.5/85.1 | 5 |

</details>

_Generated 2027-01-02T12:22:53Z on Linux x86_64 (7.0.0-1024-azure), load 1.57 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
