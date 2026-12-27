![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **81 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 23.6/25.5/35.0 | 48.7 | 97.8 | bin | 9.9/10.2/11.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 80.3/82.4/87.8 | 120.4 | 326.5 | bin | 10.9/11.3/11.3 | 5 |
| codex | codex-cli 0.180.0 | 44.0/44.9/46.4 | 120.5 | 436.4 | pkg | 41.2/41.9/42.2 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 14.3/14.6/15.4 | 36.4 | 159.8 | bin | 13.5/14.0/14.0 | 5 |
| pi | 1.12.0 | 316.4/324.6/326.4 | 124.3 | 125.1 | pkg | 244.8/248.7/253.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 20.7/21.6/23.2 | 50.9 | 162.4 | bin | 7.9/8.6/9.6 | 5 |
| gemini cli | 0.74.1 | 1689.6/1718.2/1725.1 | 157.8 | 126.1 | pkg | 1598.0/1606.4/1618.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 539.0/582.0/784.2 | 380.3 | 258.3 | pkg | 132.7/133.1/134.3 | 5 |
| crush | crush version v1.2.1 | 191.5/199.6/397.9 | 162.9 | 152.4 | pkg | 143.5/146.3/146.6 | 5 |
| aider | aider 0.86.2 | 716.8/719.4/724.6 | 68.5 | 643.7 | pkg | 788.4/796.9/798.4 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 3 | 261.1/268.4/273.2 | 152.6 | 158.8 | bin | 250.7/258.1/263.0 | 5 |
| cursor-agent | 2026.12.23-045d656 | 570.1/779.1/799.5 | 3.4 | 527.8 | pkg | 593.8/604.0/610.7 | 5 |
| qwen code | 0.32.0 | 566.8/570.5/877.6 | 264.7 | 318.2 | pkg | 38.5/39.1/41.7 | 5 |
| codebuff | 1.0.689 | 279.8/284.4/302.0 | 139.1 | 139.4 | bin | 289.4/303.9/304.2 | 5 |
| kilo code | 7.11.3 | 2898.5/2914.1/3363.5 | 995.6 | 757.8 | pkg | 849.5/856.6/856.6 | 5 |
| droid | 1.42.0 | 231.4/250.8/265.9 | 239.3 | 183.8 | bin | 250.7/260.3/276.4 | 5 |
| kimi code | 2.11.0 | 1492.2/1552.7/1636.0 | 411.8 | 192.5 | bin | 687.9/726.5/739.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 47.2/60.5/64.3 | 79.6 | 281.1 | bin | 7.8/9.5/10.2 | 5 |
| cline | 3.0.77 | 803.3/812.6/821.7 | 221.2 | 344.1 | pkg | 899.9/928.7/1068.1 | 5 |
| continue | 1.5.47 | 1380.1/1417.4/1432.4 | 314.7 | 82.7 | pkg | 1152.8/1185.2/1187.0 | 5 |
| iflow cli | 0.5.19 | 1343.3/1356.8/1423.1 | 346.0 | 181.2 | pkg | 1271.4/1276.1/1282.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 146.8/161.2/169.7 | 97.7 | 207.4 | bin | 82.8/87.5/90.7 | 5 |

</details>

_Generated 2026-12-27T03:47:59Z on Linux x86_64 (7.0.0-1024-azure), load 1.16 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
