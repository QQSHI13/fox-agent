![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **88 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 25.0/25.4/28.2 | 48.6 | 97.8 | bin | 8.8/10.9/11.3 | 5 |
| claude code | 2.1.358 (Claude Code) | 78.7/81.6/95.7 | 120.2 | 326.5 | bin | 10.8/12.3/13.4 | 5 |
| codex | codex-cli 0.180.0 | 43.9/45.9/54.6 | 137.3 | 436.4 | pkg | 41.3/44.6/46.1 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.1/16.8/17.8 | 41.9 | 170.5 | bin | 14.4/14.9/15.6 | 5 |
| pi | 1.12.0 | 324.1/331.2/332.3 | 123.8 | 125.1 | pkg | 249.6/254.0/254.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 20.9/22.7/22.8 | 51.1 | 162.4 | bin | 8.7/9.8/9.9 | 5 |
| gemini cli | 0.74.1 | 1719.3/1739.2/1759.1 | 157.6 | 126.1 | pkg | 1613.0/1629.7/1635.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 557.4/579.7/784.6 | 380.6 | 258.3 | pkg | 132.5/133.9/135.5 | 5 |
| crush | crush version v1.2.1 | 199.1/214.5/494.1 | 162.8 | 152.4 | pkg | 154.9/161.1/162.8 | 5 |
| aider | aider 0.86.2 | 718.6/724.7/732.1 | 68.5 | 643.7 | pkg | 811.8/826.4/830.4 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 2 | 261.7/274.5/282.6 | 153.8 | 158.8 | bin | 257.3/270.6/287.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 557.1/763.6/783.0 | 3.4 | 527.8 | pkg | 607.4/608.6/617.5 | 5 |
| qwen code | 0.32.0 | 573.3/582.6/909.3 | 265.4 | 318.2 | pkg | 37.6/39.9/40.8 | 5 |
| codebuff | 1.0.689 | 278.3/286.0/300.7 | 138.8 | 139.4 | bin | 289.6/296.7/306.2 | 5 |
| kilo code | 7.11.3 | 2876.2/3032.1/3071.7 | 1003.7 | 757.8 | pkg | 852.6/864.5/872.9 | 5 |
| droid | 1.42.0 | 241.1/249.8/256.4 | 238.6 | 183.8 | bin | 243.6/255.4/273.2 | 5 |
| kimi code | 2.11.0 | 1542.8/1628.2/1711.5 | 411.9 | 192.5 | bin | 683.4/698.8/747.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 42.9/70.3/77.4 | 79.8 | 281.1 | bin | 8.0/8.9/9.7 | 5 |
| cline | 3.0.77 | 817.1/823.5/843.9 | 221.2 | 344.1 | pkg | 907.5/939.6/1137.9 | 5 |
| continue | 1.5.47 | 1507.2/1522.4/1567.9 | 313.8 | 82.7 | pkg | 1170.4/1178.0/1187.7 | 5 |
| iflow cli | 0.5.19 | 1353.4/1369.3/1461.5 | 345.2 | 181.2 | pkg | 1259.7/1284.4/1293.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 143.9/175.0/185.3 | 97.5 | 207.4 | bin | 84.2/84.6/88.2 | 5 |

</details>

_Generated 2026-12-27T02:29:18Z on Linux x86_64 (7.0.0-1024-azure), load 0.89 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
