![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **77 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 20.0/23.8/40.0 | 48.6 | 98.3 | bin | 7.0/7.9/8.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 67.1/69.3/73.7 | 120.2 | 326.5 | bin | 9.5/10.2/10.3 | 5 |
| codex | codex-cli 0.180.0 | 35.4/36.8/37.5 | 120.9 | 436.4 | pkg | 33.5/35.9/36.5 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.8/13.5/184.0 | 39.5 | 159.8 | bin | 11.8/12.0/12.4 | 5 |
| pi | 1.12.0 | 245.4/249.0/252.8 | 125.1 | 125.4 | pkg | 188.8/191.4/192.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 17.9/19.6/20.2 | 50.2 | 162.5 | bin | 6.7/7.4/8.3 | 5 |
| gemini cli | 0.74.1 | 1299.0/1303.7/1310.0 | 157.8 | 126.1 | pkg | 1198.2/1208.1/1238.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 446.1/459.7/619.9 | 380.8 | 258.3 | pkg | 105.6/108.2/112.2 | 5 |
| crush | crush version v1.2.1 | 157.6/163.0/334.9 | 162.7 | 152.4 | pkg | 117.7/120.1/121.4 | 5 |
| aider | aider 0.86.2 | 548.5/554.3/557.2 | 68.5 | 643.7 | pkg | 614.6/629.6/632.4 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 1 | 199.5/206.1/217.5 | 153.5 | 158.8 | bin | 195.8/198.6/211.4 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 390.6/594.8/599.4 | 3.5 | 528.6 | pkg | 411.5/419.4/421.7 | 5 |
| qwen code | 0.35.0 | 445.0/449.5/697.8 | 257.3 | 286.4 | pkg | 32.5/33.3/34.0 | 5 |
| codebuff | 1.0.689 | 219.4/222.7/230.9 | 139.7 | 139.4 | bin | 229.4/234.8/240.2 | 5 |
| kilo code | 7.11.3 | 2263.4/2323.2/2402.3 | 1005.8 | 757.8 | pkg | 673.1/679.5/681.5 | 5 |
| droid | 1.42.0 | 190.0/199.8/214.9 | 239.1 | 183.8 | bin | 195.5/200.4/214.5 | 5 |
| kimi code | 2.12.0 | 77.4/81.0/82.1 | 323.8 | 207.0 | bin | 251.9/256.9/260.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 27.9/49.3/55.4 | 80.8 | 281.1 | bin | 6.4/6.5/6.7 | 5 |
| cline | 3.0.77 | 629.4/643.1/647.5 | 220.7 | 344.4 | pkg | 722.9/730.2/965.8 | 5 |
| continue | 1.5.47 | 1077.5/1100.1/1116.3 | 314.4 | 82.7 | pkg | 905.5/920.8/967.5 | 5 |
| iflow cli | 0.5.19 | 4015.5/4034.9/4056.6 | 343.1 | 181.0 | pkg | 3938.7/3958.7/3962.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 119.5/132.8/142.4 | 97.5 | 207.4 | bin | 69.0/70.5/70.6 | 5 |

</details>

_Generated 2026-12-30T13:09:40Z on Linux x86_64 (7.0.0-1024-azure), load 0.86 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
