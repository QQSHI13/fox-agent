![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **41 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 18.5/19.4/26.5 | 59.2 | 117.3 | bin | 5.7/5.8/6.8 | 5 |
| claude code | 2.1.337 (Claude Code) | 178.2/181.5/196.7 | 189.6 | 428.3 | bin | 7.4/7.7/9.4 | 5 |
| codex | codex-cli 0.175.0 | 32.5/34.1/35.9 | 111.7 | 411.1 | pkg | 29.0/32.4/32.6 | 5 |
| jcode | jcode v1.5.0 (bcbc2f5fd) | 11.3/11.6/12.1 | 39.9 | 158.6 | bin | 9.8/10.3/10.8 | 5 |
| pi | 1.8.0 | 227.0/229.0/231.4 | 120.6 | 125.5 | pkg | 171.3/172.5/176.1 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 20.3/21.0/28.9 | 71.7 | 246.1 | bin | 6.5/7.2/7.8 | 5 |
| gemini cli | 0.73.0 | 1180.4/1185.3/1196.0 | 154.4 | 102.7 | pkg | 1091.0/1103.9/1111.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.123. | 418.9/464.3/608.0 | 380.7 | 246.8 | pkg | 98.1/99.7/100.8 | 5 |
| crush | crush version v0.105.0 | 142.4/144.1/442.3 | 157.9 | 145.2 | pkg | 108.3/110.6/112.2 | 5 |
| aider | aider 0.86.2 | 476.8/485.4/490.7 | 68.7 | 643.7 | pkg | 548.9/558.0/559.1 | 5 |
| amp | 0.0.1796817645-g356eb0 (released 2026-12-09T12:00:45.000Z, 2 | 182.8/188.4/197.3 | 150.3 | 157.6 | bin | 175.7/182.8/204.2 | 5 |
| cursor-agent | 2026.12.04-3564be9 | 399.7/546.0/560.9 | 3.9 | 566.1 | pkg | 423.1/427.4/445.8 | 5 |
| qwen code | 0.29.7 | 352.0/354.1/554.6 | 262.6 | 285.5 | pkg | 30.5/31.4/34.2 | 5 |
| codebuff | 1.0.689 | 214.3/218.5/228.8 | 136.3 | 139.4 | bin | 228.6/234.3/235.5 | 5 |
| kilo code | 7.8.40 | 1798.6/1822.6/1902.1 | 899.4 | 733.3 | pkg | 679.8/685.3/686.2 | 5 |
| droid | 1.30.0 | 102.4/103.1/109.7 | 281.6 | 385.0 | bin | 96.0/99.6/107.5 | 5 |
| kimi code | 2.9.1 | 1212.8/1280.1/1355.4 | 411.5 | 196.0 | bin | 487.9/501.4/526.7 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 31.9/49.6/53.8 | 79.8 | 269.2 | bin | 4.5/5.2/5.2 | 5 |
| cline | 3.0.76 | 1091.7/1156.8/1199.8 | 253.0 | 344.5 | pkg | 664.4/678.0/682.4 | 5 |
| continue | 1.5.47 | 983.3/1000.0/1008.4 | 312.8 | 82.7 | pkg | 842.9/845.9/850.7 | 5 |
| iflow cli | 0.5.19 | 955.2/968.3/971.8 | 339.8 | 180.4 | pkg | 895.1/900.5/901.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 103.5/126.1/134.5 | 97.6 | 207.4 | bin | 60.8/61.4/62.5 | 5 |

</details>

_Generated 2026-12-09T14:04:49Z on Linux x86_64 (7.0.0-1018-aws), load 0.63 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
