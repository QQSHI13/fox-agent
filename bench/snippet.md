![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **81 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 19.3/22.4/24.1 | 48.3 | 97.1 | bin | 6.4/6.8/6.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 67.1/68.6/74.3 | 120.0 | 326.5 | bin | 9.0/9.2/9.3 | 5 |
| codex | codex-cli 0.180.0 | 36.1/37.3/38.9 | 119.4 | 436.4 | pkg | 35.1/36.8/37.7 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 14.0/118.1/257.4 | 42.0 | 170.5 | bin | 12.2/12.5/12.8 | 5 |
| pi | 1.11.0 | 244.9/245.2/246.2 | 123.8 | 125.1 | pkg | 185.9/190.2/191.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 17.3/18.1/20.2 | 50.6 | 162.4 | bin | 6.9/7.3/8.3 | 5 |
| gemini cli | 0.74.1 | 1281.6/1303.4/1416.4 | 157.1 | 126.1 | pkg | 1210.6/1226.9/1237.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 459.7/483.1/632.7 | 380.3 | 258.3 | pkg | 106.6/107.4/107.6 | 5 |
| crush | crush version v1.2.1 | 157.1/170.4/333.5 | 161.3 | 152.4 | pkg | 118.4/118.6/120.5 | 5 |
| aider | aider 0.86.2 | 547.5/549.9/563.1 | 68.6 | 643.7 | pkg | 608.9/616.5/635.4 | 5 |
| amp | 0.0.1798200054-gda733e (released 2026-12-25T12:00:54.000Z, 3 | 208.4/209.7/214.9 | 152.3 | 158.8 | bin | 205.2/211.8/247.3 | 5 |
| cursor-agent | 2026.12.23-045d656 | 454.5/594.4/610.9 | 3.2 | 527.8 | pkg | 480.9/484.2/499.5 | 5 |
| qwen code | 0.31.1 | 413.2/416.6/674.4 | 271.6 | 315.5 | pkg | 33.6/33.8/34.2 | 5 |
| codebuff | 1.0.689 | 219.7/224.3/236.9 | 138.9 | 139.4 | bin | 230.4/240.8/247.5 | 5 |
| kilo code | 7.11.3 | 2307.9/2338.7/2473.3 | 1006.5 | 757.8 | pkg | 668.7/679.5/683.1 | 5 |
| droid | 1.42.0 | 193.3/197.8/201.6 | 239.0 | 183.8 | bin | 194.0/198.1/217.7 | 5 |
| kimi code | 2.11.0 | 1356.5/1385.6/1551.3 | 411.6 | 192.5 | bin | 538.7/562.3/570.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 33.3/48.8/53.9 | 80.5 | 281.1 | bin | 6.6/6.8/8.2 | 5 |
| cline | 3.0.77 | 628.9/631.5/640.4 | 221.4 | 344.1 | pkg | 725.9/764.8/799.4 | 5 |
| continue | 1.5.47 | 1084.3/1095.4/1134.4 | 310.4 | 82.7 | pkg | 919.5/929.8/932.3 | 5 |
| iflow cli | 0.5.19 | 1038.6/1042.9/1051.8 | 346.8 | 181.2 | pkg | 963.4/968.1/982.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 112.2/129.2/133.5 | 97.4 | 207.4 | bin | 66.5/70.4/70.5 | 5 |

</details>

_Generated 2026-12-25T15:43:48Z on Linux x86_64 (7.0.0-1024-azure), load 1.22 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
