![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **75 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 24.0/28.5/31.6 | 49.0 | 98.4 | bin | 8.3/9.7/9.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 80.3/81.4/94.0 | 120.3 | 326.5 | bin | 10.5/11.2/12.1 | 5 |
| codex | codex-cli 0.180.0 | 44.9/47.1/49.0 | 120.3 | 436.4 | pkg | 42.1/44.1/46.5 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 15.1/15.3/15.8 | 40.3 | 159.8 | bin | 14.4/14.9/15.1 | 5 |
| pi | 1.12.0 | 324.7/335.2/341.2 | 125.9 | 125.5 | pkg | 249.5/258.0/259.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 19.9/24.3/24.9 | 50.1 | 162.5 | bin | 8.4/9.8/9.8 | 5 |
| gemini cli | 0.74.1 | 1745.4/1773.1/1823.3 | 157.8 | 126.1 | pkg | 1644.5/1656.1/1766.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 573.0/623.0/803.0 | 383.0 | 258.3 | pkg | 134.5/136.2/136.3 | 5 |
| crush | crush version v1.2.1 | 201.3/203.3/437.2 | 161.5 | 152.4 | pkg | 160.2/164.5/166.5 | 5 |
| aider | aider 0.86.2 | 735.4/737.8/744.3 | 68.4 | 643.7 | pkg | 821.8/837.0/842.7 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 4 | 265.0/267.1/283.2 | 152.9 | 158.9 | bin | 253.3/264.2/282.2 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 501.9/782.8/794.3 | 3.3 | 528.6 | pkg | 517.6/546.4/557.8 | 5 |
| qwen code | 0.35.1 | 599.1/625.1/935.6 | 256.5 | 287.0 | pkg | 39.3/40.2/40.4 | 5 |
| codebuff | 1.0.689 | 283.3/286.5/292.8 | 139.3 | 139.4 | bin | 301.2/302.5/322.5 | 5 |
| kilo code | 7.11.3 | 2938.6/2977.3/3277.7 | 1003.2 | 757.8 | pkg | 874.2/888.4/891.0 | 5 |
| droid | 1.44.1 | 247.8/255.8/267.2 | 239.4 | 183.7 | bin | 246.1/253.2/275.7 | 5 |
| kimi code | 2.12.0 | 96.0/99.5/103.3 | 310.3 | 207.0 | bin | 324.2/325.5/325.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 35.6/61.5/63.3 | 80.0 | 281.1 | bin | 7.2/8.2/8.8 | 5 |
| cline | 3.0.77 | 805.0/840.8/867.4 | 220.7 | 344.5 | pkg | 885.6/1007.5/1233.7 | 5 |
| continue | 1.5.47 | 1381.2/1387.6/1463.2 | 314.5 | 82.7 | pkg | 1155.3/1194.4/1212.4 | 5 |
| iflow cli | 0.5.19 | 1350.9/1355.5/1369.1 | 347.2 | 181.0 | pkg | 1256.4/1263.4/1272.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 145.4/160.2/164.0 | 98.0 | 207.4 | bin | 84.4/85.7/89.2 | 5 |

</details>

_Generated 2027-01-01T04:37:56Z on Linux x86_64 (7.0.0-1024-azure), load 0.91 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
