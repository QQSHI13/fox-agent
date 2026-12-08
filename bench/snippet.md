![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **53 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 20.2/21.8/24.6 | 59.4 | 117.3 | bin | 6.7/7.1/7.6 | 5 |
| claude code | 2.1.337 (Claude Code) | 172.4/189.2/252.8 | 187.3 | 428.3 | bin | 9.0/10.2/11.0 | 5 |
| codex | codex-cli 0.174.0 | 35.5/35.7/38.0 | 113.4 | 409.6 | pkg | 34.2/34.9/35.0 | 5 |
| jcode | jcode v1.4.0 (bd3c2a497) | 13.8/14.1/40.5 | 39.8 | 155.4 | bin | 12.4/13.9/14.0 | 5 |
| pi | 1.8.0 | 238.3/241.2/244.9 | 121.3 | 125.5 | pkg | 182.8/186.1/186.5 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 23.8/25.4/30.2 | 71.8 | 246.1 | bin | 8.4/8.5/8.8 | 5 |
| gemini cli | 0.72.1 | 1287.8/1291.0/1302.3 | 154.0 | 126.1 | pkg | 1202.8/1223.0/1236.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.122. | 451.3/457.8/643.9 | 376.1 | 245.1 | pkg | 89.0/90.3/90.4 | 5 |
| crush | crush version v0.105.0 | 154.4/155.3/891.7 | 159.1 | 145.2 | pkg | 111.6/115.7/117.2 | 5 |
| aider | aider 0.86.2 | 538.9/543.1/555.2 | 68.5 | 643.7 | pkg | 598.6/606.3/611.6 | 5 |
| amp | 0.0.1796702438-g53683a (released 2026-12-08T04:00:38.000Z, 1 | 200.0/202.5/203.4 | 150.0 | 158.1 | bin | 188.3/201.2/204.3 | 5 |
| cursor-agent | 2026.12.04-3564be9 | 405.5/599.8/610.5 | 3.2 | 566.1 | pkg | 428.5/446.8/453.2 | 5 |
| qwen code | 0.29.6 | 386.8/388.0/589.9 | 262.5 | 285.2 | pkg | 32.0/34.7/35.2 | 5 |
| codebuff | 1.0.689 | 220.4/232.7/237.0 | 136.6 | 139.4 | bin | 228.5/235.1/248.8 | 5 |
| kilo code | 7.8.40 | 1737.5/1742.8/1776.8 | 891.9 | 733.3 | pkg | 643.1/649.1/653.1 | 5 |
| droid | 1.28.0 | 105.2/111.2/115.6 | 266.9 | 360.1 | bin | 103.6/105.8/108.0 | 5 |
| kimi code | 2.9.1 | 1221.4/1290.4/1462.9 | 410.5 | 196.0 | bin | 513.4/531.8/534.6 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 36.7/52.6/59.4 | 79.2 | 269.2 | bin | 6.5/6.7/7.0 | 5 |
| cline | 3.0.76 | 933.7/967.8/1310.7 | 254.0 | 344.3 | pkg | 750.8/802.2/887.4 | 5 |
| continue | 1.5.47 | 1205.2/1247.3/1269.3 | 312.6 | 82.7 | pkg | 917.2/921.0/925.0 | 5 |
| iflow cli | 0.5.19 | 1024.2/1034.9/1059.9 | 339.9 | 180.4 | pkg | 962.7/968.2/1011.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 104.4/132.6/134.2 | 97.5 | 207.4 | bin | 65.5/66.2/66.4 | 5 |

</details>

_Generated 2026-12-08T05:08:21Z on Linux x86_64 (7.0.0-1020-azure), load 1.01 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
