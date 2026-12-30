![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **91 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 26.4/29.3/31.2 | 48.7 | 98.3 | bin | 9.0/10.1/11.2 | 5 |
| claude code | 2.1.358 (Claude Code) | 87.9/89.9/98.1 | 120.2 | 326.5 | bin | 12.4/12.8/14.0 | 5 |
| codex | codex-cli 0.180.0 | 46.7/49.7/50.6 | 119.5 | 436.4 | pkg | 44.7/46.2/46.2 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 16.2/16.5/18.1 | 41.2 | 159.8 | bin | 15.0/15.3/15.8 | 5 |
| pi | 1.12.0 | 318.5/325.8/333.2 | 124.6 | 125.4 | pkg | 248.0/248.9/250.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 23.9/24.2/25.3 | 50.0 | 162.5 | bin | 9.9/11.3/11.6 | 5 |
| gemini cli | 0.74.1 | 1682.4/1708.2/1733.8 | 157.3 | 126.1 | pkg | 1596.3/1634.8/1647.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 583.2/636.8/864.2 | 380.2 | 258.3 | pkg | 142.1/145.0/146.0 | 5 |
| crush | crush version v1.2.1 | 203.7/206.0/557.7 | 161.8 | 152.4 | pkg | 160.5/165.5/175.2 | 5 |
| aider | aider 0.86.2 | 732.6/747.1/795.4 | 68.5 | 643.7 | pkg | 863.4/878.9/900.4 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 4 | 268.0/275.3/287.4 | 153.7 | 158.8 | bin | 266.6/272.8/282.7 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 515.1/800.2/829.5 | 3.5 | 528.6 | pkg | 550.1/562.3/563.3 | 5 |
| qwen code | 0.35.0 | 584.1/616.0/927.5 | 255.3 | 286.4 | pkg | 42.8/44.7/45.0 | 5 |
| codebuff | 1.0.689 | 299.7/308.7/314.6 | 139.2 | 139.4 | bin | 314.5/323.6/329.1 | 5 |
| kilo code | 7.11.3 | 2866.5/2879.2/3209.5 | 986.9 | 757.8 | pkg | 912.1/922.8/925.0 | 5 |
| droid | 1.42.0 | 250.2/252.9/261.3 | 239.2 | 183.8 | bin | 249.0/266.4/273.8 | 5 |
| kimi code | 2.12.0 | 100.0/104.6/115.5 | 307.9 | 207.0 | bin | 331.0/339.3/352.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 39.3/66.1/73.1 | 79.7 | 281.1 | bin | 6.6/7.6/9.7 | 5 |
| cline | 3.0.77 | 796.9/816.4/843.1 | 223.7 | 344.4 | pkg | 952.0/972.8/1157.1 | 5 |
| continue | 1.5.47 | 1430.4/1448.9/1484.3 | 309.9 | 82.7 | pkg | 1168.3/1197.4/1198.5 | 5 |
| iflow cli | 0.5.19 | 1336.2/1346.6/1367.2 | 348.2 | 181.0 | pkg | 1258.8/1263.8/1287.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 155.6/174.1/183.0 | 97.8 | 207.4 | bin | 89.6/90.6/92.7 | 5 |

</details>

_Generated 2026-12-30T12:52:09Z on Linux x86_64 (7.0.0-1024-azure), load 1.65 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
