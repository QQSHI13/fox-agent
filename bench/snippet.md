![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **66 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 19.2/21.8/25.6 | 48.2 | 98.5 | bin | 5.1/5.5/5.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 59.0/60.7/67.5 | 120.1 | 326.5 | bin | 6.3/7.5/8.3 | 5 |
| codex | codex-cli 0.180.0 | 30.6/32.0/32.8 | 120.7 | 436.4 | pkg | 28.6/29.0/30.2 | 5 |
| jcode | jcode v1.12.1 (dd8b1f5cb) | 9.8/10.7/11.0 | 41.2 | 163.4 | bin | 9.2/9.4/10.3 | 5 |
| pi | 1.12.0 | 212.6/215.4/222.9 | 123.6 | 125.5 | pkg | 156.7/162.3/163.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 15.8/17.7/19.4 | 50.1 | 162.5 | bin | 4.7/4.9/6.6 | 5 |
| gemini cli | 0.74.1 | 1093.7/1108.0/1114.0 | 157.9 | 126.1 | pkg | 1013.3/1032.5/1044.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 381.0/390.7/560.5 | 377.5 | 258.3 | pkg | 86.2/90.4/91.5 | 5 |
| crush | crush version v1.2.1 | 140.0/142.6/500.8 | 158.1 | 152.4 | pkg | 95.4/98.4/99.4 | 5 |
| aider | aider 0.86.2 | 437.5/501.4/508.6 | 68.4 | 643.7 | pkg | 498.8/514.5/542.6 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 7 | 196.1/200.1/210.8 | 153.8 | 158.9 | bin | 173.7/184.6/198.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 328.3/513.9/581.7 | 3.4 | 528.6 | pkg | 345.3/353.3/353.8 | 5 |
| qwen code | n/a (not installed) | — | — | — | — | — | — |
| codebuff | 1.0.689 | 205.2/211.4/215.7 | 139.1 | 139.4 | bin | 214.2/217.0/217.6 | 5 |
| kilo code | 7.11.3 | 2041.8/2118.5/2205.1 | 1015.0 | 757.8 | pkg | 622.5/701.4/711.5 | 5 |
| droid | 1.44.1 | 180.4/198.9/256.7 | 238.2 | 183.7 | bin | 191.6/197.5/200.5 | 5 |
| kimi code | 2.12.0 | 67.2/69.8/74.1 | 309.6 | 207.0 | bin | 219.0/226.0/239.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 22.9/43.6/55.0 | 81.1 | 281.1 | bin | 4.5/5.3/5.6 | 5 |
| cline | 3.0.77 | 586.3/593.4/664.7 | 219.4 | 344.5 | pkg | 647.3/674.8/955.7 | 5 |
| continue | 1.5.47 | 960.3/969.7/1023.0 | 316.2 | 82.7 | pkg | 774.9/794.4/796.6 | 5 |
| iflow cli | 0.5.19 | 886.6/888.7/1001.2 | 346.2 | 181.0 | pkg | 817.2/827.4/831.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 97.5/125.5/139.1 | 97.4 | 207.4 | bin | 57.2/57.9/59.4 | 5 |

</details>

_Generated 2027-01-01T07:24:49Z on Linux x86_64 (7.0.0-1024-azure), load 0.7 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
