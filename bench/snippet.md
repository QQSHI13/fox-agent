![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **89 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 23.9/29.5/30.9 | 49.4 | 98.7 | bin | 6.9/9.1/10.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 77.0/78.3/92.4 | 120.1 | 326.5 | bin | 10.4/10.9/10.9 | 5 |
| codex | codex-cli 0.180.0 | 42.6/43.7/44.8 | 120.1 | 436.4 | pkg | 40.6/41.7/41.8 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.9/15.5/15.7 | 41.0 | 164.1 | bin | 13.6/13.9/14.3 | 5 |
| pi | 1.12.0 | 313.8/319.8/323.6 | 125.8 | 125.5 | pkg | 244.2/248.2/248.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.5, Pi 1.12.0, linux-x64, JIT off | 19.8/22.4/24.6 | 50.0 | 162.5 | bin | 7.8/9.2/9.6 | 5 |
| gemini cli | 0.74.1 | 1679.0/1723.1/1732.1 | 156.9 | 126.1 | pkg | 1592.4/1599.2/1605.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 561.9/622.7/763.5 | 381.6 | 258.3 | pkg | 132.7/134.9/135.0 | 5 |
| crush | crush version v1.2.1 | 196.4/196.8/653.8 | 163.4 | 152.4 | pkg | 143.0/146.0/146.1 | 5 |
| aider | aider 0.86.2 | 726.8/737.8/744.9 | 68.5 | 643.7 | pkg | 808.4/822.9/838.0 | 5 |
| amp | 0.0.1798876844-gdcbf91 (released 2027-01-02T08:00:44.000Z, 3 | 258.6/262.7/284.1 | 154.3 | 158.9 | bin | 253.0/268.7/278.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 490.6/755.8/768.9 | 3.2 | 528.6 | pkg | 531.8/536.8/541.2 | 5 |
| qwen code | 0.36.1 | 543.3/550.0/849.8 | 247.4 | 288.8 | pkg | 38.2/39.2/39.8 | 5 |
| codebuff | 1.0.689 | 275.6/281.0/284.6 | 139.1 | 139.4 | bin | 287.4/303.2/308.0 | 5 |
| kilo code | 7.11.5 | 2886.8/2923.7/3009.6 | 999.8 | 759.6 | pkg | 838.9/847.3/863.2 | 5 |
| droid | 1.44.1 | 244.1/252.8/259.5 | 239.5 | 183.7 | bin | 253.8/265.6/273.8 | 5 |
| kimi code | 2.12.0 | 98.2/98.5/105.8 | 323.3 | 207.0 | bin | 318.4/327.6/330.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 35.4/60.3/65.4 | 80.3 | 281.1 | bin | 7.2/7.6/8.1 | 5 |
| cline | 3.0.77 | 788.5/826.4/860.0 | 221.2 | 344.5 | pkg | 922.6/954.0/1197.1 | 5 |
| continue | 1.5.47 | 1464.9/1479.8/1493.2 | 311.9 | 82.7 | pkg | 1167.4/1176.8/1190.0 | 5 |
| iflow cli | 0.5.19 | 1320.5/1333.7/1356.7 | 345.5 | 181.0 | pkg | 1227.4/1237.0/1256.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 137.0/175.3/187.2 | 97.6 | 207.4 | bin | 82.6/88.9/89.8 | 5 |

</details>

_Generated 2027-01-02T11:47:06Z on Linux x86_64 (7.0.0-1024-azure), load 1.33 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
