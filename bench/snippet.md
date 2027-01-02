![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **66 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 18.0/20.6/24.1 | 48.5 | 98.6 | bin | 5.1/5.4/6.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 57.8/58.9/63.6 | 120.2 | 326.5 | bin | 5.8/6.0/6.2 | 5 |
| codex | codex-cli 0.180.0 | 31.2/34.9/36.1 | 120.6 | 436.4 | pkg | 28.3/31.2/31.8 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 10.5/10.7/11.0 | 41.0 | 164.1 | bin | 8.8/9.9/10.3 | 5 |
| pi | 1.12.0 | 227.7/231.6/234.9 | 124.2 | 125.5 | pkg | 175.4/177.4/178.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 15.4/16.6/18.6 | 50.2 | 162.5 | bin | 4.3/5.9/6.8 | 5 |
| gemini cli | 0.74.1 | 1169.3/1175.6/1201.8 | 155.5 | 126.1 | pkg | 1103.4/1108.3/1119.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 395.2/415.5/580.9 | 383.3 | 258.3 | pkg | 96.1/97.5/97.9 | 5 |
| crush | crush version v1.2.1 | 140.8/142.3/286.0 | 157.5 | 152.4 | pkg | 104.1/106.9/110.6 | 5 |
| aider | aider 0.86.2 | 470.5/472.4/477.9 | 68.7 | 643.7 | pkg | 533.7/540.4/541.5 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 1 | 181.5/190.2/201.5 | 154.3 | 158.9 | bin | 175.9/183.4/187.3 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 336.6/531.7/538.6 | 4.1 | 528.6 | pkg | 355.5/362.6/366.4 | 5 |
| qwen code | 0.36.0 | 365.9/383.3/617.9 | 250.9 | 287.9 | pkg | 28.2/30.0/30.5 | 5 |
| codebuff | 1.0.689 | 211.5/215.8/229.9 | 138.8 | 139.4 | bin | 222.5/232.5/232.9 | 5 |
| kilo code | 7.11.5 | 2196.0/2250.0/2360.0 | 1013.3 | 759.6 | pkg | 671.6/676.4/678.7 | 5 |
| droid | 1.44.1 | 193.5/205.7/256.2 | 237.9 | 183.7 | bin | 194.9/201.9/202.2 | 5 |
| kimi code | 2.12.0 | 69.6/72.9/82.4 | 324.0 | 207.0 | bin | 230.2/232.9/234.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 26.3/45.7/49.6 | 81.2 | 281.1 | bin | 4.0/5.0/5.2 | 5 |
| cline | 3.0.77 | 603.0/618.6/620.5 | 220.8 | 344.5 | pkg | 661.5/673.0/685.9 | 5 |
| continue | 1.5.47 | 972.5/987.7/992.7 | 315.1 | 82.7 | pkg | 821.7/827.9/829.4 | 5 |
| iflow cli | 0.5.19 | 919.3/934.7/945.7 | 345.8 | 181.0 | pkg | 875.6/881.5/885.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 102.5/125.0/126.2 | 97.5 | 207.4 | bin | 58.5/60.3/61.9 | 5 |

</details>

_Generated 2027-01-02T01:19:10Z on Linux x86_64 (7.0.0-1021-aws), load 1.06 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
