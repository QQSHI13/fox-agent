![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **64 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.1/18.3/21.5 | 47.7 | 97.0 | bin | 4.4/5.1/7.3 | 5 |
| claude code | 2.1.358 (Claude Code) | 58.3/60.0/67.3 | 120.0 | 326.5 | bin | 5.8/6.9/8.6 | 5 |
| codex | codex-cli 0.180.0 | 31.3/32.3/33.5 | 120.4 | 436.4 | pkg | 26.7/29.7/29.9 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 10.7/12.1/13.1 | 42.0 | 170.5 | bin | 8.2/9.4/10.2 | 5 |
| pi | 1.11.0 | 216.1/218.0/269.7 | 124.4 | 125.1 | pkg | 155.0/159.9/162.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.0, Pi 1.11.0, linux-x64, JIT off | 16.6/19.1/20.1 | 50.2 | 162.2 | bin | 5.1/5.5/6.2 | 5 |
| gemini cli | 0.74.1 | 1086.5/1093.3/1109.0 | 157.2 | 126.1 | pkg | 1008.5/1021.7/1021.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 375.6/402.3/544.9 | 381.3 | 258.3 | pkg | 85.4/91.4/91.9 | 5 |
| crush | crush version v1.2.0 | 138.5/143.0/491.0 | 157.4 | 152.3 | pkg | 93.6/98.5/98.8 | 5 |
| aider | aider 0.86.2 | 441.3/450.1/507.7 | 68.4 | 643.7 | pkg | 497.7/504.2/506.0 | 5 |
| amp | 0.0.1798113653-g2071c5 (released 2026-12-24T12:00:53.000Z, 1 | 190.8/193.2/208.6 | 152.5 | 158.8 | bin | 180.5/185.5/190.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 372.1/506.1/520.1 | 3.3 | 527.8 | pkg | 396.3/401.9/402.3 | 5 |
| qwen code | 0.31.1 | 339.7/346.5/560.8 | 267.0 | 315.5 | pkg | 24.7/26.6/27.6 | 5 |
| codebuff | 1.0.689 | 205.7/213.8/247.2 | 139.5 | 139.4 | bin | 208.0/212.8/215.4 | 5 |
| kilo code | 7.11.3 | 2033.0/2047.6/2244.0 | 990.5 | 757.8 | pkg | 608.8/622.0/625.0 | 5 |
| droid | 1.41.0 | 184.7/193.0/211.1 | 238.1 | 183.2 | bin | 181.8/189.5/199.9 | 5 |
| kimi code | 2.11.0 | 1205.5/1269.0/1380.7 | 410.6 | 192.5 | bin | 441.2/454.4/491.5 | 5 |
| devin | devin 3000.18.2 (b22fc24837bd) | 28.6/47.8/52.6 | 80.3 | 280.8 | bin | 4.3/4.6/6.0 | 5 |
| cline | 3.0.77 | 581.0/593.3/716.0 | 221.2 | 344.1 | pkg | 667.1/682.7/885.2 | 5 |
| continue | 1.5.47 | 905.8/938.3/976.5 | 310.5 | 82.7 | pkg | 759.4/774.2/774.2 | 5 |
| iflow cli | 0.5.19 | 865.1/883.4/961.2 | 346.8 | 181.2 | pkg | 812.0/817.5/819.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 100.5/116.0/117.7 | 97.9 | 207.4 | bin | 57.1/58.0/58.8 | 5 |

</details>

_Generated 2026-12-24T13:26:23Z on Linux x86_64 (7.0.0-1024-azure), load 0.79 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
