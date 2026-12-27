![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **62 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.4/18.1/24.4 | 48.3 | 98.1 | bin | 7.2/7.7/8.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 64.6/65.1/75.2 | 119.9 | 326.5 | bin | 9.3/9.9/10.1 | 5 |
| codex | codex-cli 0.180.0 | 34.0/35.3/37.5 | 119.6 | 436.4 | pkg | 34.9/35.3/36.3 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 13.6/14.1/21.5 | 37.8 | 170.5 | bin | 11.8/12.4/12.4 | 5 |
| pi | 1.12.0 | 214.7/216.1/225.0 | 123.7 | 125.1 | pkg | 162.9/163.9/166.9 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 16.5/17.2/19.1 | 50.8 | 162.4 | bin | 6.3/8.0/10.0 | 5 |
| gemini cli | 0.74.1 | 1084.6/1110.4/1133.9 | 153.7 | 126.1 | pkg | 1031.0/1050.8/1056.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 392.6/400.0/555.2 | 380.6 | 258.3 | pkg | 99.5/102.7/104.0 | 5 |
| crush | crush version v1.2.1 | 138.6/140.6/467.4 | 156.7 | 152.4 | pkg | 101.7/103.6/104.2 | 5 |
| aider | aider 0.86.2 | 452.7/463.7/495.7 | 68.4 | 643.7 | pkg | 560.9/599.2/617.4 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 1 | 185.0/196.2/201.3 | 151.7 | 158.8 | bin | 177.2/184.4/190.1 | 5 |
| cursor-agent | 2026.12.23-045d656 | 351.8/526.5/569.5 | 3.4 | 527.8 | pkg | 366.2/406.1/431.4 | 5 |
| qwen code | 0.32.0 | 354.5/369.5/589.5 | 265.7 | 318.2 | pkg | 29.6/31.0/32.0 | 5 |
| codebuff | 1.0.689 | 204.8/209.1/270.4 | 141.9 | 139.4 | bin | 216.9/220.1/223.1 | 5 |
| kilo code | 7.11.3 | 2026.3/2116.2/2429.1 | 992.3 | 757.8 | pkg | 625.0/635.0/662.5 | 5 |
| droid | 1.42.0 | 173.3/176.9/214.5 | 238.4 | 183.8 | bin | 183.3/189.2/193.0 | 5 |
| kimi code | 2.11.0 | 1173.1/1204.6/1319.8 | 410.8 | 192.5 | bin | 448.0/467.5/489.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.6/46.3/48.3 | 80.7 | 281.1 | bin | 5.9/6.8/8.4 | 5 |
| cline | 3.0.77 | 525.2/532.7/571.5 | 223.0 | 344.1 | pkg | 689.3/910.5/1087.3 | 5 |
| continue | 1.5.47 | 979.3/991.7/1016.9 | 314.6 | 82.7 | pkg | 720.6/778.1/796.2 | 5 |
| iflow cli | 0.5.19 | 840.7/883.6/894.5 | 343.8 | 181.2 | pkg | 794.8/820.8/822.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 96.4/103.7/106.3 | 97.5 | 207.4 | bin | 57.1/58.0/58.1 | 5 |

</details>

_Generated 2026-12-27T01:28:59Z on Linux x86_64 (7.0.0-1024-azure), load 1.0 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
