![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **91 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 23.3/27.8/28.2 | 48.7 | 97.1 | bin | 7.5/8.9/10.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 79.3/82.6/93.9 | 120.1 | 326.5 | bin | 10.6/13.2/13.4 | 5 |
| codex | codex-cli 0.180.0 | 42.8/43.2/43.6 | 135.5 | 436.4 | pkg | 39.7/41.7/41.8 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.8/17.5/100.2 | 42.6 | 170.5 | bin | 14.1/14.7/15.5 | 5 |
| pi | 1.12.0 | 321.3/325.0/327.9 | 125.0 | 125.1 | pkg | 251.3/252.7/253.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 20.5/21.2/22.7 | 50.6 | 162.4 | bin | 7.1/9.6/10.1 | 5 |
| gemini cli | 0.74.1 | 1704.9/1712.0/1749.9 | 157.1 | 126.1 | pkg | 1617.6/1632.2/1639.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 569.0/632.7/785.5 | 380.9 | 258.3 | pkg | 138.1/139.7/150.1 | 5 |
| crush | crush version v1.2.1 | 192.9/196.6/733.7 | 162.8 | 152.4 | pkg | 147.2/149.7/150.8 | 5 |
| aider | aider 0.86.2 | 723.7/725.3/732.0 | 68.5 | 643.7 | pkg | 791.5/797.7/803.5 | 5 |
| amp | 0.0.1798243262-g8aed29 (released 2026-12-26T00:01:02.000Z, 3 | 263.4/270.3/290.6 | 153.6 | 158.8 | bin | 250.0/263.8/269.0 | 5 |
| cursor-agent | 2026.12.23-045d656 | 559.9/775.1/782.1 | 3.4 | 527.8 | pkg | 591.3/611.7/617.1 | 5 |
| qwen code | 0.31.1 | 553.0/557.9/876.3 | 268.8 | 315.5 | pkg | 37.6/40.4/40.7 | 5 |
| codebuff | 1.0.689 | 279.6/281.9/283.7 | 139.0 | 139.4 | bin | 291.4/300.8/301.9 | 5 |
| kilo code | 7.11.3 | 2848.8/2922.1/3240.1 | 985.2 | 757.8 | pkg | 859.2/861.1/864.7 | 5 |
| droid | 1.42.0 | 238.1/252.0/276.7 | 238.6 | 183.8 | bin | 243.8/257.0/264.7 | 5 |
| kimi code | 2.11.0 | 1547.7/1573.9/1674.0 | 410.4 | 192.5 | bin | 684.1/708.4/714.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 36.1/62.6/67.9 | 80.0 | 281.1 | bin | 8.2/9.2/9.3 | 5 |
| cline | 3.0.77 | 796.6/807.7/820.5 | 221.1 | 344.1 | pkg | 939.0/1456.6/1530.0 | 5 |
| continue | 1.5.47 | 1473.5/1496.8/1512.3 | 313.1 | 82.7 | pkg | 1143.7/1179.0/1179.9 | 5 |
| iflow cli | 0.5.19 | 1336.8/1342.4/1345.3 | 347.6 | 181.2 | pkg | 1260.4/1274.6/1274.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 144.9/169.4/179.0 | 97.6 | 207.4 | bin | 83.8/85.7/89.1 | 5 |

</details>

_Generated 2026-12-26T00:40:16Z on Linux x86_64 (7.0.0-1024-azure), load 1.65 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
