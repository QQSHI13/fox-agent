![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **59 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.6/18.4/20.2 | 48.1 | 98.1 | bin | 5.0/5.9/6.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 57.2/58.1/68.9 | 119.9 | 326.5 | bin | 6.0/6.5/6.6 | 5 |
| codex | codex-cli 0.180.0 | 32.5/34.6/36.2 | 134.2 | 436.4 | pkg | 29.0/29.9/34.4 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 11.0/11.7/12.4 | 42.2 | 170.5 | bin | 8.6/9.1/9.5 | 5 |
| pi | 1.12.0 | 228.8/230.3/233.0 | 125.5 | 125.1 | pkg | 179.5/182.1/182.6 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 15.2/16.4/19.4 | 50.7 | 162.4 | bin | 4.7/5.1/5.2 | 5 |
| gemini cli | 0.74.1 | 1169.7/1174.4/1176.3 | 157.3 | 126.1 | pkg | 1093.2/1095.4/1098.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 391.2/396.2/581.0 | 378.6 | 258.3 | pkg | 94.3/95.5/100.0 | 5 |
| crush | crush version v1.2.1 | 143.5/144.3/333.1 | 157.1 | 152.4 | pkg | 100.2/103.7/104.1 | 5 |
| aider | aider 0.86.2 | 472.9/476.0/477.9 | 68.7 | 643.7 | pkg | 546.7/550.3/552.5 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 1 | 182.0/194.2/202.1 | 153.8 | 158.8 | bin | 178.2/180.0/186.6 | 5 |
| cursor-agent | 2026.12.23-045d656 | 398.8/533.5/543.4 | 3.5 | 527.8 | pkg | 413.9/421.3/423.1 | 5 |
| qwen code | 0.32.0 | 360.6/370.5/606.6 | 266.6 | 318.2 | pkg | 26.2/28.6/29.4 | 5 |
| codebuff | 1.0.689 | 213.2/219.6/221.4 | 139.8 | 139.4 | bin | 218.9/221.1/221.8 | 5 |
| kilo code | 7.11.3 | 2217.0/2288.8/2363.2 | 1006.7 | 757.8 | pkg | 669.1/679.6/686.3 | 5 |
| droid | 1.42.0 | 190.7/199.8/213.8 | 238.5 | 183.8 | bin | 196.9/205.0/208.6 | 5 |
| kimi code | 2.11.0 | 1139.8/1207.4/1357.5 | 410.8 | 192.5 | bin | 478.6/494.9/505.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 21.0/48.9/54.9 | 81.1 | 281.1 | bin | 3.9/4.5/4.6 | 5 |
| cline | 3.0.77 | 611.2/616.7/620.6 | 221.6 | 344.1 | pkg | 714.8/726.5/736.9 | 5 |
| continue | 1.5.47 | 1102.1/1111.6/1143.7 | 311.2 | 82.7 | pkg | 819.4/836.4/836.9 | 5 |
| iflow cli | 0.5.19 | 932.3/935.7/948.7 | 345.1 | 181.2 | pkg | 865.1/866.5/868.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 105.2/116.8/124.1 | 97.8 | 207.4 | bin | 59.6/60.4/61.9 | 5 |

</details>

_Generated 2026-12-27T01:13:44Z on Linux x86_64 (7.0.0-1021-aws), load 1.27 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
