![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **62 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 16.5/18.3/23.3 | 48.0 | 97.1 | bin | 5.3/5.7/8.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 56.6/60.8/64.0 | 120.0 | 326.5 | bin | 5.8/6.5/7.3 | 5 |
| codex | codex-cli 0.180.0 | 31.5/33.6/35.1 | 120.6 | 436.4 | pkg | 28.6/29.5/31.2 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 11.1/11.9/12.2 | 43.3 | 170.5 | bin | 9.0/9.4/9.9 | 5 |
| pi | 1.12.0 | 220.4/223.5/228.3 | 123.3 | 125.1 | pkg | 171.4/173.7/174.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 15.4/15.7/17.7 | 50.7 | 162.4 | bin | 4.5/5.3/5.4 | 5 |
| gemini cli | 0.74.1 | 1158.3/1170.4/1181.4 | 155.1 | 126.1 | pkg | 1083.8/1086.8/1088.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 403.7/413.0/582.2 | 380.1 | 258.3 | pkg | 97.6/98.8/100.2 | 5 |
| crush | crush version v1.2.1 | 141.3/143.7/255.7 | 157.4 | 152.4 | pkg | 102.7/103.3/108.0 | 5 |
| aider | aider 0.86.2 | 473.7/474.8/475.8 | 68.7 | 643.7 | pkg | 541.7/543.6/545.3 | 5 |
| amp | 0.0.1798243262-g8aed29 (released 2026-12-26T00:01:02.000Z, 3 | 183.5/187.9/195.7 | 154.7 | 158.8 | bin | 176.9/181.4/188.0 | 5 |
| cursor-agent | 2026.12.23-045d656 | 391.4/523.6/531.0 | 3.3 | 527.8 | pkg | 416.6/417.3/424.5 | 5 |
| qwen code | 0.31.1 | 355.3/361.0/591.8 | 269.4 | 315.5 | pkg | 25.9/26.7/31.5 | 5 |
| codebuff | 1.0.689 | 210.7/212.8/221.0 | 139.6 | 139.4 | bin | 216.6/218.1/220.5 | 5 |
| kilo code | 7.11.3 | 2190.9/2232.2/2294.4 | 1012.7 | 757.8 | pkg | 668.0/673.2/674.1 | 5 |
| droid | 1.42.0 | 187.9/191.3/211.7 | 239.5 | 183.8 | bin | 192.5/198.9/201.2 | 5 |
| kimi code | 2.11.0 | 1223.8/1286.8/1352.8 | 411.8 | 192.5 | bin | 460.2/476.9/482.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 21.6/46.7/50.3 | 81.2 | 281.1 | bin | 3.8/4.9/5.2 | 5 |
| cline | 3.0.77 | 592.5/596.7/600.8 | 219.3 | 344.1 | pkg | 655.1/658.7/660.7 | 5 |
| continue | 1.5.47 | 941.2/958.4/959.8 | 316.9 | 82.7 | pkg | 811.2/821.2/822.9 | 5 |
| iflow cli | 0.5.19 | 924.8/932.9/945.8 | 345.7 | 181.2 | pkg | 859.4/868.6/871.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 102.5/116.8/117.8 | 97.7 | 207.4 | bin | 57.7/60.6/62.6 | 5 |

</details>

_Generated 2026-12-26T03:27:59Z on Linux x86_64 (7.0.0-1021-aws), load 0.86 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
