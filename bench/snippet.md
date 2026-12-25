![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **94 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 23.0/23.9/27.6 | 48.3 | 97.0 | bin | 6.9/9.2/9.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 81.7/85.4/91.5 | 120.4 | 326.5 | bin | 10.7/11.1/11.7 | 5 |
| codex | codex-cli 0.180.0 | 42.3/43.7/46.6 | 119.8 | 436.4 | pkg | 40.5/41.8/45.0 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.3/16.6/19.7 | 42.4 | 170.5 | bin | 14.2/14.3/14.4 | 5 |
| pi | 1.11.0 | 316.2/318.7/321.5 | 123.4 | 125.1 | pkg | 244.7/248.4/248.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 21.0/23.0/25.5 | 50.6 | 162.4 | bin | 9.7/10.6/10.8 | 5 |
| gemini cli | 0.74.1 | 1720.3/1732.3/1744.3 | 156.8 | 126.1 | pkg | 1606.0/1652.6/1672.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 548.1/632.0/782.0 | 381.7 | 258.3 | pkg | 131.9/133.1/135.5 | 5 |
| crush | crush version v1.2.1 | 195.2/201.7/428.2 | 162.5 | 152.4 | pkg | 147.3/152.1/152.4 | 5 |
| aider | aider 0.86.2 | 718.9/726.6/729.3 | 68.5 | 643.7 | pkg | 784.7/802.0/805.8 | 5 |
| amp | 0.0.1798200054-gda733e (released 2026-12-25T12:00:54.000Z, 1 | 262.6/270.5/332.4 | 151.9 | 158.8 | bin | 254.5/272.2/279.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 569.8/766.4/783.9 | 3.3 | 527.8 | pkg | 604.2/619.8/630.5 | 5 |
| qwen code | 0.31.1 | 552.4/574.0/886.3 | 265.1 | 315.5 | pkg | 37.8/38.2/40.0 | 5 |
| codebuff | 1.0.689 | 280.1/283.0/296.7 | 139.5 | 139.4 | bin | 287.8/288.5/305.7 | 5 |
| kilo code | 7.11.3 | 2816.1/2934.8/3138.6 | 939.6 | 757.8 | pkg | 863.5/864.6/888.5 | 5 |
| droid | 1.42.0 | 242.7/251.8/253.8 | 237.0 | 183.8 | bin | 246.9/258.5/258.5 | 5 |
| kimi code | 2.11.0 | 1605.6/1635.5/1721.1 | 410.1 | 192.5 | bin | 698.7/699.3/706.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 40.9/64.1/78.7 | 79.9 | 281.1 | bin | 8.6/8.9/10.9 | 5 |
| cline | 3.0.77 | 837.5/850.9/937.3 | 222.9 | 344.1 | pkg | 914.5/952.8/990.7 | 5 |
| continue | 1.5.47 | 1416.4/1451.2/1526.4 | 310.7 | 82.7 | pkg | 1216.6/1227.4/1235.2 | 5 |
| iflow cli | 0.5.19 | 1402.4/1405.2/1410.9 | 346.5 | 181.2 | pkg | 1291.3/1303.9/1340.8 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 149.7/176.6/187.9 | 97.4 | 207.4 | bin | 93.8/95.5/95.8 | 5 |

</details>

_Generated 2026-12-25T13:46:43Z on Linux x86_64 (7.0.0-1024-azure), load 1.12 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
