![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **73 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 19.2/20.6/29.0 | 48.3 | 98.2 | bin | 6.4/7.0/8.2 | 5 |
| claude code | 2.1.358 (Claude Code) | 63.2/64.1/86.1 | 119.8 | 326.5 | bin | 6.4/7.0/7.2 | 5 |
| codex | codex-cli 0.180.0 | 31.4/35.5/38.9 | 120.6 | 436.4 | pkg | 29.9/30.6/34.5 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 11.2/11.7/17.7 | 40.0 | 159.8 | bin | 9.1/9.6/10.0 | 5 |
| pi | 1.12.0 | 240.7/244.2/246.6 | 124.2 | 125.1 | pkg | 187.4/188.6/191.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 16.7/18.9/21.1 | 51.3 | 162.4 | bin | 5.0/6.6/7.2 | 5 |
| gemini cli | 0.74.1 | 1234.5/1255.8/1259.1 | 156.4 | 126.1 | pkg | 1183.5/1199.6/1244.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 428.0/451.1/630.4 | 382.7 | 258.3 | pkg | 102.6/103.9/104.8 | 5 |
| crush | crush version v1.2.1 | 152.6/158.1/679.3 | 158.2 | 152.4 | pkg | 105.4/109.6/112.3 | 5 |
| aider | aider 0.86.2 | 484.9/488.7/500.0 | 68.4 | 643.7 | pkg | 555.6/557.1/581.5 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 3 | 204.9/218.0/238.6 | 153.5 | 158.8 | bin | 201.8/210.1/307.3 | 5 |
| cursor-agent | 2026.12.23-045d656 | 406.5/554.3/579.4 | 3.5 | 527.8 | pkg | 432.4/446.6/461.2 | 5 |
| qwen code | 0.32.0 | 387.1/388.3/636.4 | 265.5 | 318.2 | pkg | 27.8/30.1/30.8 | 5 |
| codebuff | 1.0.689 | 232.4/243.6/249.5 | 138.7 | 139.4 | bin | 234.0/236.9/238.0 | 5 |
| kilo code | 7.11.3 | 2393.6/2499.1/2551.8 | 1005.8 | 757.8 | pkg | 697.5/706.6/707.6 | 5 |
| droid | 1.42.0 | 204.1/210.4/216.8 | 239.1 | 183.8 | bin | 208.2/210.0/219.4 | 5 |
| kimi code | 2.11.1 | 1224.7/1345.8/1592.7 | 411.5 | 192.6 | bin | 509.2/510.8/513.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 29.8/53.2/58.3 | 80.6 | 281.1 | bin | 4.7/5.3/6.3 | 5 |
| cline | 3.0.77 | 634.4/636.1/644.2 | 220.6 | 344.1 | pkg | 760.0/809.2/931.9 | 5 |
| continue | 1.5.47 | 1066.6/1124.0/1219.8 | 316.6 | 82.7 | pkg | 838.9/861.4/878.5 | 5 |
| iflow cli | 0.5.19 | 972.3/988.5/999.8 | 346.6 | 181.0 | pkg | 918.7/920.7/921.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 105.5/137.8/141.1 | 97.6 | 207.4 | bin | 61.3/63.4/64.5 | 5 |

</details>

_Generated 2026-12-27T11:58:03Z on Linux x86_64 (7.0.0-1024-azure), load 1.01 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
