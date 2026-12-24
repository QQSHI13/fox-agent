![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **86 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 16.1/19.2/20.5 | 48.1 | 97.0 | bin | 5.8/6.3/7.3 | 5 |
| claude code | 2.1.357 (Claude Code) | 56.8/59.4/283.3 | 120.3 | 326.4 | bin | 9.5/10.8/11.3 | 5 |
| codex | codex-cli 0.180.0 | 32.0/33.8/34.8 | 121.0 | 436.4 | pkg | 29.6/30.7/33.4 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 12.9/13.3/14.1 | 43.0 | 170.5 | bin | 10.8/11.1/11.5 | 5 |
| pi | 1.11.0 | 194.4/204.1/210.7 | 123.5 | 125.1 | pkg | 151.9/161.7/188.8 | 5 |
| pi-bolt | Pi-Bolt 1.6.0, Pi 1.10.0, linux-x64, JIT off | 18.1/21.8/42.1 | 65.8 | 234.8 | bin | 6.4/7.7/8.0 | 5 |
| gemini cli | 0.74.1 | 1141.3/1164.7/1227.2 | 154.0 | 126.1 | pkg | 1065.2/1089.5/1098.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 373.8/416.8/542.7 | 379.0 | 258.3 | pkg | 99.8/100.5/100.5 | 5 |
| crush | crush version v1.1.0 | 151.1/153.7/399.4 | 155.2 | 147.9 | pkg | 103.5/104.9/105.5 | 5 |
| aider | aider 0.86.2 | 481.5/499.2/515.0 | 68.5 | 643.7 | pkg | 642.3/691.2/692.0 | 5 |
| amp | 0.0.1798027261-ge3be1b (released 2026-12-23T12:01:01.000Z, 1 | 174.2/176.0/188.9 | 152.1 | 158.7 | bin | 182.9/187.2/189.3 | 5 |
| cursor-agent | 2026.12.15-99da7c2 | 372.4/524.6/584.0 | 3.4 | 517.2 | pkg | 396.0/423.5/431.7 | 5 |
| qwen code | 0.31.0 | 367.5/392.6/580.5 | 271.7 | 311.0 | pkg | 30.0/32.2/32.6 | 5 |
| codebuff | 1.0.689 | 209.3/213.4/219.6 | 141.9 | 139.4 | bin | 227.5/238.1/259.8 | 5 |
| kilo code | 7.11.2 | 1966.7/2052.0/2116.1 | 986.0 | 758.5 | pkg | 651.7/659.1/712.8 | 5 |
| droid | 1.40.0 | 153.1/168.0/188.1 | 237.2 | 182.2 | bin | 161.9/170.0/220.0 | 5 |
| kimi code | 2.11.0 | 1171.1/1194.1/1318.4 | 391.1 | 192.5 | bin | 420.2/454.2/508.6 | 5 |
| devin | devin 3000.18.2 (b22fc24837bd) | 30.6/42.9/46.1 | 80.3 | 280.8 | bin | 6.1/7.2/7.5 | 5 |
| cline | 3.0.77 | 528.7/530.9/549.1 | 223.0 | 343.9 | pkg | 651.7/909.7/1083.8 | 5 |
| continue | 1.5.47 | 944.7/990.3/1039.1 | 316.2 | 82.7 | pkg | 761.8/784.1/812.4 | 5 |
| iflow cli | 0.5.19 | 842.3/865.5/891.6 | 345.1 | 181.2 | pkg | 813.1/819.2/924.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 89.3/108.1/114.0 | 97.7 | 207.4 | bin | 55.8/57.9/58.8 | 5 |

</details>

_Generated 2026-12-23T13:58:03Z on Linux x86_64 (7.0.0-1024-azure), load 0.91 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
