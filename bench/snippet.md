![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **73 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 16.7/17.5/20.6 | 47.9 | 97.1 | bin | 4.4/4.9/7.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 57.4/58.1/63.9 | 120.2 | 326.5 | bin | 5.7/6.3/8.4 | 5 |
| codex | codex-cli 0.180.0 | 31.8/33.2/36.7 | 120.7 | 436.4 | pkg | 30.6/31.9/32.9 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 11.6/12.0/27.5 | 42.3 | 170.5 | bin | 9.1/9.4/9.8 | 5 |
| pi | 1.12.0 | 229.9/233.6/235.8 | 125.0 | 125.1 | pkg | 173.9/176.3/179.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 15.8/17.5/21.1 | 50.6 | 162.4 | bin | 4.2/5.5/5.9 | 5 |
| gemini cli | 0.74.1 | 1186.1/1189.8/1196.9 | 154.3 | 126.1 | pkg | 1100.7/1110.8/1111.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 417.4/447.7/603.0 | 381.2 | 258.3 | pkg | 100.5/101.1/102.4 | 5 |
| crush | crush version v1.2.1 | 143.1/146.4/236.2 | 156.5 | 152.4 | pkg | 107.3/110.0/110.9 | 5 |
| aider | aider 0.86.2 | 476.8/481.1/485.1 | 68.6 | 643.7 | pkg | 557.8/563.8/566.0 | 5 |
| amp | 0.0.1798243262-g8aed29 (released 2026-12-26T00:01:02.000Z, 1 | 190.9/198.6/203.9 | 153.3 | 158.8 | bin | 174.7/186.0/194.7 | 5 |
| cursor-agent | 2026.12.23-045d656 | 398.0/549.3/554.8 | 3.5 | 527.8 | pkg | 405.2/421.5/431.4 | 5 |
| qwen code | 0.31.1 | 366.6/369.7/616.5 | 268.0 | 315.5 | pkg | 28.4/29.7/29.9 | 5 |
| codebuff | 1.0.689 | 217.5/224.4/231.2 | 138.5 | 139.4 | bin | 226.0/228.1/235.5 | 5 |
| kilo code | 7.11.3 | 2265.3/2309.1/2343.2 | 1010.1 | 757.8 | pkg | 686.4/691.1/694.2 | 5 |
| droid | 1.42.0 | 188.7/197.2/251.3 | 237.5 | 183.8 | bin | 199.7/205.3/210.0 | 5 |
| kimi code | 2.11.0 | 1189.1/1285.9/1316.8 | 410.6 | 192.5 | bin | 480.4/484.1/512.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 21.1/46.8/50.7 | 81.2 | 281.1 | bin | 5.3/6.0/6.0 | 5 |
| cline | 3.0.77 | 603.6/607.0/618.4 | 220.3 | 344.1 | pkg | 658.2/668.7/669.6 | 5 |
| continue | 1.5.47 | 945.9/961.1/968.7 | 311.1 | 82.7 | pkg | 817.0/825.2/829.2 | 5 |
| iflow cli | 0.5.19 | 923.3/924.4/937.9 | 343.9 | 181.2 | pkg | 856.8/865.4/867.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 97.1/120.0/126.7 | 97.6 | 207.4 | bin | 57.6/58.3/60.2 | 5 |

</details>

_Generated 2026-12-26T01:52:21Z on Linux x86_64 (7.0.0-1021-aws), load 0.55 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
