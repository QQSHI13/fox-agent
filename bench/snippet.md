![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **58 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 17.5/20.1/22.9 | 48.3 | 98.5 | bin | 4.7/5.6/5.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 56.3/57.7/61.6 | 120.0 | 326.5 | bin | 5.7/6.7/7.7 | 5 |
| codex | codex-cli 0.180.0 | 30.3/32.6/35.8 | 121.0 | 436.4 | pkg | 27.8/30.1/31.5 | 5 |
| jcode | jcode v1.12.1 (dd8b1f5cb) | 9.7/10.3/10.6 | 41.6 | 163.4 | bin | 8.2/9.1/9.7 | 5 |
| pi | 1.12.0 | 223.4/225.4/228.0 | 125.4 | 125.5 | pkg | 171.6/175.3/180.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.8/16.6/21.5 | 50.1 | 162.5 | bin | 3.8/4.9/5.2 | 5 |
| gemini cli | 0.74.1 | 1147.7/1153.0/1158.8 | 157.2 | 126.1 | pkg | 1071.0/1079.6/1082.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 395.9/404.2/561.2 | 381.9 | 258.3 | pkg | 92.8/95.5/95.8 | 5 |
| crush | crush version v1.2.1 | 142.1/143.0/280.3 | 158.7 | 152.4 | pkg | 96.4/98.2/99.2 | 5 |
| aider | aider 0.86.2 | 466.2/469.2/472.5 | 68.7 | 643.7 | pkg | 526.1/527.2/531.2 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 8 | 185.4/188.6/195.1 | 153.8 | 158.9 | bin | 170.1/175.8/191.0 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 338.4/517.6/538.1 | 3.8 | 528.6 | pkg | 366.1/372.3/374.7 | 5 |
| qwen code | 0.36.0 | 358.8/369.3/601.9 | 250.6 | 287.9 | pkg | 26.4/28.1/28.5 | 5 |
| codebuff | 1.0.689 | 209.2/211.3/223.5 | 138.8 | 139.4 | bin | 218.1/224.9/226.6 | 5 |
| kilo code | 7.11.3 | 2150.4/2193.9/2283.9 | 1013.7 | 757.8 | pkg | 656.2/657.2/658.0 | 5 |
| droid | 1.44.1 | 184.3/192.4/206.6 | 237.6 | 183.7 | bin | 191.2/198.3/202.5 | 5 |
| kimi code | 2.12.0 | 70.5/75.9/77.3 | 323.2 | 207.0 | bin | 223.2/224.6/229.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 25.1/45.4/54.8 | 81.2 | 281.1 | bin | 5.0/5.7/6.1 | 5 |
| cline | 3.0.77 | 585.0/601.7/603.8 | 221.1 | 344.5 | pkg | 653.7/663.0/665.9 | 5 |
| continue | 1.5.47 | 933.6/951.9/969.2 | 316.1 | 82.7 | pkg | 781.2/802.8/810.0 | 5 |
| iflow cli | 0.5.19 | 905.2/919.9/924.3 | 347.5 | 181.0 | pkg | 847.4/866.5/875.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 101.4/114.0/115.5 | 97.7 | 207.4 | bin | 57.6/59.0/59.6 | 5 |

</details>

_Generated 2027-01-01T08:12:44Z on Linux x86_64 (7.0.0-1021-aws), load 0.91 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
