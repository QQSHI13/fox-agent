![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **76 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 26.0/26.4/29.1 | 49.0 | 98.6 | bin | 8.9/10.1/10.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 80.3/83.5/91.3 | 120.3 | 326.5 | bin | 11.5/11.8/13.0 | 5 |
| codex | codex-cli 0.180.0 | 43.5/44.4/132.0 | 119.8 | 436.4 | pkg | 40.9/43.9/46.1 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.3/14.8/15.5 | 36.4 | 164.1 | bin | 13.7/14.3/14.4 | 5 |
| pi | 1.12.0 | 325.5/327.6/332.8 | 126.1 | 125.5 | pkg | 246.4/253.3/255.6 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 18.8/21.3/23.6 | 50.1 | 162.5 | bin | 7.7/9.6/9.9 | 5 |
| gemini cli | 0.74.1 | 1685.5/1697.8/1728.1 | 157.3 | 126.1 | pkg | 1601.5/1604.6/1625.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 552.2/560.7/780.3 | 383.1 | 258.3 | pkg | 132.4/135.7/137.5 | 5 |
| crush | crush version v1.2.1 | 195.6/196.6/590.0 | 163.5 | 152.4 | pkg | 143.3/145.9/146.9 | 5 |
| aider | aider 0.86.2 | 718.6/720.4/727.9 | 68.4 | 643.7 | pkg | 785.2/789.9/796.5 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 2 | 266.7/270.3/278.5 | 154.0 | 158.9 | bin | 257.4/263.5/265.7 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 489.2/762.2/771.1 | 3.2 | 528.6 | pkg | 524.8/544.1/548.9 | 5 |
| qwen code | 0.36.0 | 540.8/553.2/873.0 | 248.0 | 287.9 | pkg | 38.5/40.0/40.5 | 5 |
| codebuff | 1.0.689 | 282.7/283.6/306.8 | 139.6 | 139.4 | bin | 290.3/300.9/301.6 | 5 |
| kilo code | 7.11.5 | 2828.4/2926.7/3215.1 | 1000.7 | 759.6 | pkg | 830.8/854.7/855.2 | 5 |
| droid | 1.44.1 | 244.9/264.2/278.4 | 237.8 | 183.7 | bin | 256.8/277.0/278.1 | 5 |
| kimi code | 2.12.0 | 105.2/108.4/111.3 | 310.2 | 207.0 | bin | 346.6/356.3/358.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 42.7/68.3/74.5 | 79.9 | 281.1 | bin | 7.0/8.0/9.8 | 5 |
| cline | 3.0.77 | 845.9/854.0/902.6 | 222.5 | 344.5 | pkg | 1033.1/1090.0/1096.5 | 5 |
| continue | 1.5.47 | 1412.8/1448.5/1482.3 | 311.3 | 82.7 | pkg | 1181.6/1186.9/1201.5 | 5 |
| iflow cli | 0.5.19 | 1343.4/1347.4/1391.8 | 344.6 | 181.0 | pkg | 1258.9/1265.1/1286.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 152.6/157.2/165.2 | 97.6 | 207.4 | bin | 85.5/90.1/92.9 | 5 |

</details>

_Generated 2027-01-02T02:13:43Z on Linux x86_64 (7.0.0-1024-azure), load 1.1 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
