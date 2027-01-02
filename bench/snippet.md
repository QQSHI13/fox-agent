![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **65 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 17.5/20.0/22.5 | 48.7 | 98.6 | bin | 4.8/6.1/6.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 54.0/55.3/61.6 | 119.8 | 326.5 | bin | 5.1/5.9/6.8 | 5 |
| codex | codex-cli 0.180.0 | 31.1/32.7/33.6 | 120.9 | 436.4 | pkg | 28.4/28.8/28.9 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 9.3/10.3/10.6 | 36.7 | 164.1 | bin | 8.1/9.0/9.8 | 5 |
| pi | 1.12.0 | 222.0/223.1/231.1 | 124.2 | 125.5 | pkg | 167.6/169.1/171.1 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.0/15.0/16.9 | 50.1 | 162.5 | bin | 4.2/5.5/5.9 | 5 |
| gemini cli | 0.74.1 | 1153.0/1155.4/1168.2 | 156.2 | 126.1 | pkg | 1064.3/1081.8/1086.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 401.6/407.5/564.1 | 378.7 | 258.3 | pkg | 95.2/96.9/97.9 | 5 |
| crush | crush version v1.2.1 | 142.5/150.7/379.6 | 157.3 | 152.4 | pkg | 102.2/108.3/108.7 | 5 |
| aider | aider 0.86.2 | 466.3/469.4/476.1 | 68.6 | 643.7 | pkg | 540.7/542.4/546.9 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 2 | 182.2/189.6/204.9 | 154.7 | 158.9 | bin | 174.0/194.1/194.9 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 341.4/523.4/543.8 | 3.4 | 528.6 | pkg | 360.0/362.6/367.4 | 5 |
| qwen code | 0.36.0 | 374.4/375.8/605.8 | 250.0 | 287.9 | pkg | 26.4/29.6/30.9 | 5 |
| codebuff | 1.0.689 | 212.5/215.8/228.1 | 139.2 | 139.4 | bin | 219.1/226.3/230.1 | 5 |
| kilo code | 7.11.5 | 2273.2/2304.0/2433.5 | 1006.9 | 759.6 | pkg | 686.8/692.2/693.2 | 5 |
| droid | 1.44.1 | 191.4/200.1/256.4 | 238.2 | 183.7 | bin | 197.3/202.2/202.9 | 5 |
| kimi code | 2.12.0 | 72.9/74.4/75.5 | 300.0 | 207.0 | bin | 225.9/229.6/230.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 28.5/45.8/49.3 | 80.8 | 281.1 | bin | 5.7/6.4/6.8 | 5 |
| cline | 3.0.77 | 595.7/610.8/638.3 | 220.9 | 344.5 | pkg | 703.4/720.6/730.8 | 5 |
| continue | 1.5.47 | 1079.5/1093.9/1139.5 | 317.2 | 82.7 | pkg | 778.1/803.1/808.5 | 5 |
| iflow cli | 0.5.19 | 905.9/912.1/915.5 | 346.8 | 181.0 | pkg | 845.1/854.3/854.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 96.1/126.4/130.3 | 97.4 | 207.4 | bin | 57.9/58.6/59.0 | 5 |

</details>

_Generated 2027-01-02T02:55:05Z on Linux x86_64 (7.0.0-1021-aws), load 0.83 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
