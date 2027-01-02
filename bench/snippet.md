![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **58 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 16.4/19.0/20.6 | 48.9 | 98.6 | bin | 5.1/6.2/6.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 52.5/53.0/101.4 | 120.1 | 326.5 | bin | 7.7/8.6/8.7 | 5 |
| codex | codex-cli 0.180.0 | 30.6/30.9/31.9 | 119.6 | 436.4 | pkg | 28.9/29.9/30.8 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 11.1/11.3/11.7 | 36.8 | 164.1 | bin | 9.9/10.2/10.7 | 5 |
| pi | 1.12.0 | 182.8/185.2/187.9 | 127.1 | 125.5 | pkg | 141.5/142.4/146.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.3/14.8/19.4 | 50.2 | 162.5 | bin | 5.0/6.3/6.6 | 5 |
| gemini cli | 0.74.1 | 955.1/961.4/970.5 | 158.1 | 126.1 | pkg | 888.7/897.9/900.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 339.1/343.1/480.6 | 385.3 | 258.3 | pkg | 84.0/85.5/85.9 | 5 |
| crush | crush version v1.2.1 | 126.0/126.8/712.8 | 158.3 | 152.4 | pkg | 89.3/90.9/91.2 | 5 |
| aider | aider 0.86.2 | 379.8/386.6/393.0 | 68.4 | 643.7 | pkg | 431.8/447.5/455.7 | 5 |
| amp | 0.0.1798862442-gad6b5a (released 2027-01-02T04:00:42.000Z, 2 | 159.1/160.0/163.8 | 153.7 | 158.9 | bin | 149.2/162.3/169.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 283.5/447.7/449.7 | 3.2 | 528.6 | pkg | 298.9/309.9/314.1 | 5 |
| qwen code | 0.36.1 | 296.4/308.8/504.0 | 248.0 | 288.8 | pkg | 24.9/26.0/28.9 | 5 |
| codebuff | 1.0.689 | 175.9/183.1/185.7 | 139.7 | 139.4 | bin | 183.8/189.4/194.1 | 5 |
| kilo code | 7.11.5 | 1699.5/1734.1/1879.7 | 992.1 | 759.6 | pkg | 512.5/518.6/523.2 | 5 |
| droid | 1.44.1 | 153.0/154.8/202.2 | 239.6 | 183.7 | bin | 155.8/160.9/167.7 | 5 |
| kimi code | 2.12.0 | 59.8/63.4/64.9 | 324.1 | 207.0 | bin | 187.9/191.2/197.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 24.5/41.5/47.8 | 81.1 | 281.1 | bin | 5.1/7.0/7.3 | 5 |
| cline | 3.0.77 | 488.4/493.0/496.1 | 222.9 | 344.5 | pkg | 651.3/657.4/692.3 | 5 |
| continue | 1.5.47 | 847.7/871.6/928.0 | 316.4 | 82.7 | pkg | 692.8/695.5/698.5 | 5 |
| iflow cli | 0.5.19 | 780.7/786.7/793.4 | 349.3 | 181.0 | pkg | 722.0/734.1/734.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 84.7/94.2/99.0 | 97.6 | 207.4 | bin | 50.4/52.1/52.7 | 5 |

</details>

_Generated 2027-01-02T06:24:21Z on Linux x86_64 (7.0.0-1024-azure), load 1.12 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
