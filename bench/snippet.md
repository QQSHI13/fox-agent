![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **56 ms**, peak RSS **70 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 24.0/28.2/28.7 | 59.3 | 117.3 | bin | 7.7/9.6/10.2 | 5 |
| claude code | 2.1.332 (Claude Code) | 207.3/213.4/225.0 | 172.8 | 402.3 | bin | 11.4/11.6/11.7 | 5 |
| codex | codex-cli 0.172.0 | 42.7/43.9/45.0 | 94.0 | 449.4 | pkg | 39.5/42.1/42.7 | 5 |
| jcode | jcode v1.1.7 (f04e8d7f4) | 15.6/16.2/20.5 | 33.9 | 154.5 | bin | 15.3/15.8/18.1 | 5 |
| pi | 1.7.0 | 313.8/315.2/320.2 | 121.9 | 124.6 | pkg | 235.9/239.8/240.8 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 27.7/30.1/33.0 | 71.9 | 246.1 | bin | 9.8/11.2/11.2 | 5 |
| gemini cli | 0.71.1 | 1661.5/1670.8/1674.4 | 179.3 | 125.7 | pkg | 1565.8/1577.7/1579.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.117. | 575.6/653.5/797.5 | 375.1 | 234.8 | pkg | 106.3/110.1/114.0 | 5 |
| crush | crush version v0.104.0 | 594.5/721.4/780.7 | 161.0 | 143.3 | pkg | 144.6/146.0/146.2 | 5 |
| aider | aider 0.86.2 | 708.0/724.7/727.5 | 68.4 | 643.7 | pkg | 765.8/773.2/781.8 | 5 |
| amp | 0.0.1795939239-g2d9651 (released 2026-11-29T08:00:39.000Z, 1 | 248.7/254.7/270.3 | 148.2 | 156.8 | bin | 239.2/244.9/257.9 | 5 |
| cursor-agent | 2026.11.22-e9042b2 | 521.4/697.8/708.3 | 3.3 | 563.7 | pkg | 533.9/547.9/570.0 | 5 |
| qwen code | 0.29.0 | 494.8/508.8/751.2 | 259.0 | 300.9 | pkg | 38.2/41.9/42.6 | 5 |
| codebuff | 1.0.688 | 863.9/892.2/928.8 | 279.5 | 140.0 | bin | 890.8/926.2/933.5 | 5 |
| kilo code | 7.8.40 | 2218.8/2243.5/2568.0 | 902.1 | 733.3 | pkg | 811.9/818.4/821.9 | 5 |
| droid | 1.23.0 | 134.2/136.0/138.6 | 261.2 | 351.4 | bin | 126.7/131.9/145.6 | 5 |
| kimi code | 2.8.1 | 1196.6/1245.3/1285.5 | 382.0 | 194.2 | bin | 603.5/607.2/610.5 | 5 |
| devin | devin 3000.15.14 (cfa79668e1a5) | 33.3/60.3/71.8 | 79.1 | 262.4 | bin | 6.8/7.5/7.7 | 5 |
| cline | 3.0.76 | 1196.2/1205.3/1275.9 | 254.0 | 343.5 | pkg | 866.9/894.5/1134.8 | 5 |
| continue | 1.5.47 | 1457.9/1466.5/1523.7 | 311.9 | 82.7 | pkg | 1142.9/1144.7/1153.0 | 5 |
| iflow cli | 0.5.19 | 1322.9/1324.8/1394.8 | 339.7 | 180.4 | pkg | 1218.5/1230.8/1260.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 141.4/153.4/165.8 | 97.8 | 207.4 | bin | 82.0/83.4/84.4 | 5 |

</details>

_Generated 2026-11-29T09:55:26Z on Linux x86_64 (7.0.0-1020-azure), load 1.47 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
