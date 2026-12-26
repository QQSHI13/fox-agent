![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **81 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 24.2/26.9/28.9 | 48.7 | 97.1 | bin | 7.2/8.5/8.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 78.5/83.9/97.3 | 120.1 | 326.5 | bin | 11.2/13.8/14.1 | 5 |
| codex | codex-cli 0.180.0 | 44.2/44.8/46.5 | 134.2 | 436.4 | pkg | 42.2/42.9/45.2 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.4/16.9/17.8 | 37.4 | 170.5 | bin | 14.4/14.6/14.7 | 5 |
| pi | 1.12.0 | 318.7/324.7/339.6 | 125.1 | 125.1 | pkg | 247.2/247.9/248.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 20.8/23.4/25.8 | 50.6 | 162.4 | bin | 9.8/10.3/11.1 | 5 |
| gemini cli | 0.74.1 | 1704.4/1750.5/1832.7 | 156.7 | 126.1 | pkg | 1621.6/1625.9/1633.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 564.3/616.4/812.9 | 381.5 | 258.3 | pkg | 133.0/134.9/136.7 | 5 |
| crush | crush version v1.2.1 | 195.1/200.1/1129.0 | 162.2 | 152.4 | pkg | 149.2/150.3/153.0 | 5 |
| aider | aider 0.86.2 | 726.1/738.0/751.5 | 68.4 | 643.7 | pkg | 820.8/833.4/834.7 | 5 |
| amp | 0.0.1798243262-g8aed29 (released 2026-12-26T00:01:02.000Z, 2 | 264.3/267.5/285.7 | 153.3 | 158.8 | bin | 257.8/271.8/272.8 | 5 |
| cursor-agent | 2026.12.23-045d656 | 578.8/772.3/790.6 | 3.4 | 527.8 | pkg | 618.9/622.5/627.1 | 5 |
| qwen code | 0.31.1 | 569.9/573.7/875.5 | 265.9 | 315.5 | pkg | 39.1/40.0/40.5 | 5 |
| codebuff | 1.0.689 | 288.9/291.6/321.9 | 139.3 | 139.4 | bin | 292.9/294.5/296.5 | 5 |
| kilo code | 7.11.3 | 2970.8/3005.9/3031.6 | 868.6 | 757.8 | pkg | 874.1/890.1/891.0 | 5 |
| droid | 1.42.0 | 244.3/261.9/278.3 | 219.4 | 183.8 | bin | 249.9/259.8/269.2 | 5 |
| kimi code | 2.11.0 | 1651.1/1672.6/2004.0 | 411.1 | 192.5 | bin | 674.5/713.8/735.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 35.5/65.9/73.9 | 79.9 | 281.1 | bin | 7.7/8.9/8.9 | 5 |
| cline | 3.0.77 | 821.1/844.5/904.2 | 221.8 | 344.1 | pkg | 1017.1/1033.7/1572.4 | 5 |
| continue | 1.5.47 | 1694.8/1726.0/1824.3 | 312.1 | 82.7 | pkg | 1141.2/1186.7/1197.1 | 5 |
| iflow cli | 0.5.19 | 1369.6/1374.7/1378.9 | 347.0 | 181.2 | pkg | 1259.1/1267.7/1276.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 149.8/173.2/181.0 | 97.6 | 207.4 | bin | 86.2/90.5/91.2 | 5 |

</details>

_Generated 2026-12-26T00:33:53Z on Linux x86_64 (7.0.0-1024-azure), load 1.67 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
