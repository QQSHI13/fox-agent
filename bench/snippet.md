![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **64 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 18.4/18.9/55.4 | 48.4 | 97.1 | bin | 6.0/7.3/7.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 62.6/66.5/72.6 | 120.2 | 326.5 | bin | 9.3/10.1/10.6 | 5 |
| codex | codex-cli 0.180.0 | 33.2/33.8/34.8 | 120.2 | 436.4 | pkg | 33.0/35.0/35.3 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 13.9/14.4/166.9 | 42.3 | 170.5 | bin | 11.9/12.1/12.2 | 5 |
| pi | 1.12.0 | 212.5/213.1/217.0 | 124.9 | 125.1 | pkg | 159.8/165.0/166.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 17.1/17.5/19.4 | 50.6 | 162.4 | bin | 7.2/7.3/8.3 | 5 |
| gemini cli | 0.74.1 | 1115.6/1148.3/1179.4 | 155.1 | 126.1 | pkg | 1067.9/1082.3/1096.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 397.0/438.5/561.6 | 380.8 | 258.3 | pkg | 98.5/99.1/104.9 | 5 |
| crush | crush version v1.2.1 | 140.2/143.3/483.0 | 156.4 | 152.4 | pkg | 101.4/105.0/111.2 | 5 |
| aider | aider 0.86.2 | 443.5/465.0/473.9 | 68.4 | 643.7 | pkg | 544.7/580.1/582.5 | 5 |
| amp | 0.0.1798257650-gc3bb75 (released 2026-12-26T04:00:50.000Z, 1 | 178.2/181.8/201.3 | 154.5 | 158.8 | bin | 183.6/188.4/196.2 | 5 |
| cursor-agent | 2026.12.23-045d656 | 377.1/510.8/524.9 | 3.4 | 527.8 | pkg | 408.8/410.3/454.5 | 5 |
| qwen code | 0.31.1 | 332.4/357.3/566.3 | 274.7 | 315.5 | pkg | 29.3/32.0/32.5 | 5 |
| codebuff | 1.0.689 | 207.9/213.8/215.3 | 139.4 | 139.4 | bin | 219.1/223.3/228.5 | 5 |
| kilo code | 7.11.3 | 2136.6/2185.2/2371.2 | 1004.8 | 757.8 | pkg | 646.7/660.9/669.9 | 5 |
| droid | 1.42.0 | 176.7/191.4/193.9 | 238.3 | 183.8 | bin | 179.2/189.0/202.6 | 5 |
| kimi code | 2.11.0 | 1176.4/1294.7/1352.4 | 390.6 | 192.5 | bin | 456.2/467.5/469.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 32.8/47.6/51.4 | 80.9 | 281.1 | bin | 5.7/7.1/7.3 | 5 |
| cline | 3.0.77 | 571.2/580.0/606.0 | 221.1 | 344.1 | pkg | 714.9/741.4/809.5 | 5 |
| continue | 1.5.47 | 1022.2/1089.8/1100.9 | 315.3 | 82.7 | pkg | 809.2/820.8/838.6 | 5 |
| iflow cli | 0.5.19 | 913.5/986.7/1055.6 | 346.1 | 181.2 | pkg | 853.2/865.0/865.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 98.5/110.9/116.1 | 97.5 | 207.4 | bin | 62.4/65.0/65.6 | 5 |

</details>

_Generated 2026-12-26T05:10:32Z on Linux x86_64 (7.0.0-1024-azure), load 1.14 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
