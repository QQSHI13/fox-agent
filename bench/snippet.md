![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **76 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 29.4/31.1/33.1 | 59.3 | 117.3 | bin | 8.4/9.4/10.7 | 5 |
| claude code | 2.1.332 (Claude Code) | 216.7/235.1/257.8 | 173.0 | 402.3 | bin | 12.9/14.1/14.8 | 5 |
| codex | codex-cli 0.172.0 | 45.1/46.5/48.1 | 94.0 | 449.4 | pkg | 41.4/45.1/48.3 | 5 |
| jcode | jcode v1.1.7 (f04e8d7f4) | 16.9/17.5/19.8 | 34.5 | 154.5 | bin | 16.6/17.8/18.2 | 5 |
| pi | 1.7.0 | 337.9/344.1/347.2 | 121.5 | 124.6 | pkg | 249.6/251.3/252.7 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 33.2/34.3/36.5 | 71.9 | 246.1 | bin | 11.8/13.5/13.9 | 5 |
| gemini cli | 0.71.1 | 1759.6/1790.7/1852.9 | 164.7 | 125.7 | pkg | 1664.4/1669.3/1683.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.117. | 636.1/694.6/845.0 | 376.3 | 234.8 | pkg | 115.8/117.2/120.0 | 5 |
| crush | crush version v0.104.0 | 601.4/694.9/837.5 | 159.3 | 143.3 | pkg | 154.8/158.4/162.0 | 5 |
| aider | aider 0.86.2 | 756.9/772.3/773.6 | 68.5 | 643.7 | pkg | 867.7/884.3/885.7 | 5 |
| amp | 0.0.1795924841-ge17ddd (released 2026-11-29T04:00:41.000Z, 1 | 266.4/307.0/331.6 | 148.1 | 156.8 | bin | 255.5/263.9/264.6 | 5 |
| cursor-agent | 2026.11.22-e9042b2 | 542.6/754.8/774.1 | 3.2 | 563.7 | pkg | 560.2/585.1/606.0 | 5 |
| qwen code | 0.29.0 | 527.6/541.3/801.4 | 257.1 | 300.9 | pkg | 40.7/45.3/47.6 | 5 |
| codebuff | 1.0.688 | 1020.7/1024.5/1079.5 | 279.9 | 140.0 | bin | 1011.9/1048.9/1066.2 | 5 |
| kilo code | 7.8.40 | 2459.4/2491.8/2510.8 | 891.4 | 733.3 | pkg | 877.9/896.5/905.0 | 5 |
| droid | 1.23.0 | 138.8/143.8/159.1 | 261.1 | 351.4 | bin | 131.0/134.7/138.4 | 5 |
| kimi code | 2.8.1 | 1255.0/1268.6/1325.3 | 382.2 | 194.2 | bin | 636.3/667.2/697.0 | 5 |
| devin | devin 3000.15.14 (cfa79668e1a5) | 53.8/67.8/83.5 | 78.6 | 262.4 | bin | 9.1/12.2/14.4 | 5 |
| cline | 3.0.76 | 1281.9/1304.1/1358.1 | 255.2 | 343.5 | pkg | 925.9/942.4/948.1 | 5 |
| continue | 1.5.47 | 1541.0/1563.7/1621.7 | 311.8 | 82.7 | pkg | 1167.9/1204.4/1205.3 | 5 |
| iflow cli | 0.5.19 | 1408.4/1449.2/1476.5 | 340.3 | 180.4 | pkg | 1304.0/1311.1/1315.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 165.1/186.1/189.5 | 97.8 | 207.4 | bin | 91.1/96.1/97.5 | 5 |

</details>

_Generated 2026-11-29T05:53:19Z on Linux x86_64 (7.0.0-1020-azure), load 1.6 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
