![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **77 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 23.9/24.0/27.7 | 48.9 | 98.5 | bin | 6.7/9.6/9.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 77.8/79.0/88.7 | 120.4 | 326.5 | bin | 10.7/12.3/12.5 | 5 |
| codex | codex-cli 0.180.0 | 42.0/42.8/44.7 | 119.2 | 436.4 | pkg | 41.9/44.6/45.6 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 15.1/16.3/32.5 | 40.6 | 164.1 | bin | 13.7/14.0/14.2 | 5 |
| pi | 1.12.0 | 318.0/318.3/329.3 | 126.6 | 125.5 | pkg | 244.1/251.1/252.6 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.2/21.9/23.3 | 50.0 | 162.5 | bin | 8.6/9.4/10.1 | 5 |
| gemini cli | 0.74.1 | 1688.5/1699.7/1761.3 | 154.9 | 126.1 | pkg | 1592.0/1619.6/1620.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 547.5/608.0/768.4 | 383.0 | 258.3 | pkg | 130.4/132.4/135.0 | 5 |
| crush | crush version v1.2.1 | 191.1/196.8/463.0 | 162.3 | 152.4 | pkg | 150.9/154.9/162.9 | 5 |
| aider | aider 0.86.2 | 711.5/720.7/726.5 | 68.5 | 643.7 | pkg | 772.2/776.4/779.2 | 5 |
| amp | 0.0.1798833632-g0d2a81 (released 2027-01-01T20:00:32.000Z, 3 | 262.1/274.2/283.5 | 154.2 | 158.9 | bin | 249.1/257.7/270.9 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 495.0/771.0/817.5 | 3.2 | 528.6 | pkg | 520.1/536.2/544.1 | 5 |
| qwen code | 0.36.0 | 549.6/567.0/870.7 | 247.2 | 287.9 | pkg | 40.1/40.5/42.4 | 5 |
| codebuff | 1.0.689 | 284.0/287.0/302.3 | 139.4 | 139.4 | bin | 291.3/299.7/311.0 | 5 |
| kilo code | 7.11.5 | 2930.5/2959.3/3106.0 | 987.5 | 759.6 | pkg | 852.5/871.4/895.0 | 5 |
| droid | 1.44.1 | 234.4/245.8/260.6 | 238.3 | 183.7 | bin | 254.6/263.3/269.3 | 5 |
| kimi code | 2.12.0 | 94.7/99.2/104.6 | 323.4 | 207.0 | bin | 313.9/323.9/324.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 36.6/62.0/70.2 | 80.3 | 281.1 | bin | 7.0/8.4/8.5 | 5 |
| cline | 3.0.77 | 818.9/825.4/833.8 | 222.8 | 344.5 | pkg | 949.1/972.6/975.2 | 5 |
| continue | 1.5.47 | 1358.2/1411.0/1440.3 | 314.6 | 82.7 | pkg | 1178.3/1182.2/1192.9 | 5 |
| iflow cli | 0.5.19 | 1355.6/1371.6/1401.9 | 346.3 | 181.0 | pkg | 1258.6/1309.5/1346.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 152.8/155.5/160.9 | 97.7 | 207.4 | bin | 85.8/90.2/91.6 | 5 |

</details>

_Generated 2027-01-01T23:10:04Z on Linux x86_64 (7.0.0-1024-azure), load 0.99 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
