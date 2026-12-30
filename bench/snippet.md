![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **83 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 26.8/29.6/31.9 | 48.7 | 98.3 | bin | 8.5/10.8/11.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 81.9/86.4/100.9 | 120.4 | 326.5 | bin | 13.2/14.3/15.0 | 5 |
| codex | codex-cli 0.180.0 | 44.8/46.5/47.6 | 134.0 | 436.4 | pkg | 42.8/45.8/46.7 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 15.3/16.7/17.3 | 40.2 | 159.8 | bin | 15.0/15.3/15.3 | 5 |
| pi | 1.12.0 | 329.0/333.1/341.3 | 124.9 | 125.4 | pkg | 253.2/257.3/263.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 19.4/23.9/24.9 | 50.1 | 162.5 | bin | 9.0/10.4/10.8 | 5 |
| gemini cli | 0.74.1 | 1730.0/1751.0/1777.2 | 154.9 | 126.1 | pkg | 1639.1/1647.7/1674.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 554.2/574.1/782.2 | 383.0 | 258.3 | pkg | 133.7/140.1/143.3 | 5 |
| crush | crush version v1.2.1 | 202.5/209.3/596.7 | 160.6 | 152.4 | pkg | 148.2/149.1/149.8 | 5 |
| aider | aider 0.86.2 | 745.6/765.1/777.7 | 68.5 | 643.7 | pkg | 859.5/900.5/938.7 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 4 | 277.5/290.2/297.5 | 153.6 | 158.8 | bin | 265.1/275.7/283.3 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 514.8/801.4/817.0 | 3.5 | 528.6 | pkg | 531.1/554.8/563.5 | 5 |
| qwen code | 0.35.0 | 624.9/630.0/922.0 | 257.1 | 286.4 | pkg | 41.3/41.5/43.5 | 5 |
| codebuff | 1.0.689 | 285.7/298.4/306.0 | 139.2 | 139.4 | bin | 299.8/313.8/324.9 | 5 |
| kilo code | 7.11.3 | 3043.3/3126.8/3199.4 | 997.2 | 757.8 | pkg | 883.6/891.1/897.7 | 5 |
| droid | 1.42.0 | 260.5/263.7/275.7 | 239.5 | 183.8 | bin | 262.8/272.8/284.3 | 5 |
| kimi code | 2.12.0 | 97.3/104.3/117.1 | 309.1 | 207.0 | bin | 319.0/333.2/334.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 36.8/60.9/85.3 | 79.9 | 281.1 | bin | 7.9/9.2/9.3 | 5 |
| cline | 3.0.77 | 826.4/831.1/848.3 | 222.8 | 344.4 | pkg | 937.6/989.5/1001.5 | 5 |
| continue | 1.5.47 | 1586.1/1590.6/1651.1 | 314.2 | 82.7 | pkg | 1174.6/1202.6/1210.3 | 5 |
| iflow cli | 0.5.19 | 1376.5/1381.2/1401.9 | 345.9 | 181.0 | pkg | 1285.1/1292.8/1306.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 160.2/172.1/184.2 | 97.7 | 207.4 | bin | 96.2/105.7/109.2 | 5 |

</details>

_Generated 2026-12-30T12:21:53Z on Linux x86_64 (7.0.0-1024-azure), load 1.43 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
