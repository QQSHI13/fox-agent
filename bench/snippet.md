![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **37 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 18.0/18.9/19.4 | 59.1 | 117.3 | bin | 5.1/7.2/8.0 | 5 |
| claude code | 2.1.337 (Claude Code) | 171.3/173.9/193.1 | 189.4 | 428.3 | bin | 7.2/7.7/7.7 | 5 |
| codex | codex-cli 0.175.0 | 31.3/33.9/40.9 | 112.2 | 411.1 | pkg | 28.3/28.8/29.3 | 5 |
| jcode | jcode v1.5.0 (bcbc2f5fd) | 11.5/12.1/18.1 | 39.7 | 158.6 | bin | 9.8/11.0/11.2 | 5 |
| pi | 1.8.0 | 223.6/227.2/228.0 | 121.4 | 125.5 | pkg | 168.1/170.1/170.8 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 19.4/25.0/26.7 | 71.7 | 246.1 | bin | 5.9/6.7/7.0 | 5 |
| gemini cli | 0.73.0 | 1175.2/1181.0/1209.0 | 172.3 | 102.7 | pkg | 1103.7/1107.0/1117.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.123. | 421.0/450.1/588.5 | 382.1 | 246.8 | pkg | 96.2/99.0/102.3 | 5 |
| crush | crush version v0.105.0 | 141.2/143.4/326.3 | 157.6 | 145.2 | pkg | 100.7/102.9/106.4 | 5 |
| aider | aider 0.86.2 | 470.8/477.1/480.2 | 68.6 | 643.7 | pkg | 537.7/545.0/546.2 | 5 |
| amp | 0.0.1796817645-g356eb0 (released 2026-12-09T12:00:45.000Z, 1 | 184.9/218.5/225.8 | 149.3 | 157.6 | bin | 173.3/181.3/187.9 | 5 |
| cursor-agent | 2026.12.04-3564be9 | 379.7/529.3/534.8 | 3.4 | 566.1 | pkg | 398.6/412.0/414.9 | 5 |
| qwen code | 0.29.7 | 330.2/340.8/530.2 | 261.8 | 285.5 | pkg | 28.5/31.1/31.4 | 5 |
| codebuff | 1.0.689 | 211.5/214.3/219.0 | 136.4 | 139.4 | bin | 217.0/220.6/226.1 | 5 |
| kilo code | 7.8.40 | 1698.2/1706.1/1748.8 | 894.1 | 733.3 | pkg | 638.0/651.2/657.6 | 5 |
| droid | 1.30.0 | 95.5/100.7/106.9 | 282.2 | 385.0 | bin | 94.7/95.2/97.9 | 5 |
| kimi code | 2.9.1 | 1183.3/1221.5/1456.0 | 410.9 | 196.0 | bin | 469.9/486.2/486.5 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 28.0/46.8/54.4 | 79.9 | 269.2 | bin | 3.4/3.7/4.8 | 5 |
| cline | 3.0.76 | 975.2/994.4/1077.2 | 253.0 | 344.5 | pkg | 654.5/676.0/688.4 | 5 |
| continue | 1.5.47 | 962.7/972.5/986.9 | 307.9 | 82.7 | pkg | 821.1/833.7/835.2 | 5 |
| iflow cli | 0.5.19 | 931.2/940.9/946.4 | 340.3 | 180.4 | pkg | 863.3/879.7/883.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 100.7/115.9/116.9 | 97.7 | 207.4 | bin | 58.1/59.7/60.8 | 5 |

</details>

_Generated 2026-12-09T13:23:22Z on Linux x86_64 (7.0.0-1018-aws), load 0.83 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
