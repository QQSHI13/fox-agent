![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **41 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 20.5/24.1/24.8 | 59.4 | 117.3 | bin | 6.7/8.0/8.0 | 5 |
| claude code | 2.1.337 (Claude Code) | 181.8/187.7/310.4 | 187.8 | 428.3 | bin | 10.1/11.1/11.3 | 5 |
| codex | codex-cli 0.174.0 | 35.6/37.1/38.6 | 112.9 | 409.6 | pkg | 32.9/34.5/35.3 | 5 |
| jcode | jcode v1.5.0 (bcbc2f5fd) | 14.0/16.1/65.7 | 39.5 | 158.6 | bin | 12.8/13.3/14.1 | 5 |
| pi | 1.8.0 | 243.2/246.0/247.7 | 120.8 | 125.5 | pkg | 186.1/187.2/187.9 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 25.2/27.2/28.5 | 71.9 | 246.1 | bin | 8.1/9.6/9.7 | 5 |
| gemini cli | 0.72.1 | 1293.2/1305.3/1364.9 | 172.4 | 126.1 | pkg | 1225.0/1236.4/1236.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.122. | 463.2/471.8/654.3 | 374.6 | 245.1 | pkg | 89.8/92.4/93.3 | 5 |
| crush | crush version v0.105.0 | 154.9/156.0/702.9 | 157.8 | 145.2 | pkg | 116.8/117.8/117.9 | 5 |
| aider | aider 0.86.2 | 542.1/546.7/551.3 | 68.4 | 643.7 | pkg | 608.5/619.4/629.0 | 5 |
| amp | 0.0.1796731248-ga3960d (released 2026-12-08T12:00:48.000Z, 2 | 196.4/203.3/217.6 | 150.7 | 158.1 | bin | 190.2/197.7/200.4 | 5 |
| cursor-agent | 2026.12.04-3564be9 | 416.9/577.7/588.5 | 3.3 | 566.1 | pkg | 432.5/450.0/487.9 | 5 |
| qwen code | 0.29.6 | 389.2/397.9/655.7 | 261.3 | 285.2 | pkg | 36.4/36.9/37.0 | 5 |
| codebuff | 1.0.689 | 223.2/227.3/241.2 | 136.7 | 139.4 | bin | 234.7/241.1/246.1 | 5 |
| kilo code | 7.8.40 | 1775.8/1799.6/1845.7 | 895.9 | 733.3 | pkg | 659.1/664.2/675.5 | 5 |
| droid | 1.29.0 | 110.6/114.6/120.5 | 279.4 | 381.8 | bin | 105.4/111.3/121.7 | 5 |
| kimi code | 2.9.1 | 1277.9/1360.9/1694.6 | 410.3 | 196.0 | bin | 526.1/532.5/549.5 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 41.1/50.6/57.8 | 79.6 | 269.2 | bin | 6.0/6.5/7.1 | 5 |
| cline | 3.0.76 | 931.1/948.5/1015.3 | 254.1 | 344.3 | pkg | 723.9/778.8/1167.2 | 5 |
| continue | 1.5.47 | 1208.1/1257.4/1265.0 | 312.7 | 82.7 | pkg | 923.7/964.0/995.5 | 5 |
| iflow cli | 0.5.19 | 1038.5/1060.1/1063.6 | 338.0 | 180.4 | pkg | 971.2/987.1/992.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 115.7/126.0/129.2 | 97.7 | 207.4 | bin | 65.1/67.0/67.8 | 5 |

</details>

_Generated 2026-12-08T14:06:37Z on Linux x86_64 (7.0.0-1020-azure), load 1.62 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
