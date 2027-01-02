![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **77 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 21.8/23.1/23.6 | 49.1 | 98.6 | bin | 6.4/6.7/8.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 69.0/70.0/83.6 | 120.4 | 326.5 | bin | 9.5/10.1/11.3 | 5 |
| codex | codex-cli 0.180.0 | 36.6/37.7/39.2 | 119.6 | 436.4 | pkg | 35.8/38.1/41.4 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 12.8/13.0/103.9 | 41.4 | 164.1 | bin | 12.6/12.7/13.1 | 5 |
| pi | 1.12.0 | 250.7/256.3/262.7 | 126.2 | 125.5 | pkg | 193.2/198.6/199.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 18.1/18.4/21.2 | 50.4 | 162.5 | bin | 6.2/7.0/7.5 | 5 |
| gemini cli | 0.74.1 | 1335.4/1343.0/1386.7 | 155.4 | 126.1 | pkg | 1252.2/1301.6/1305.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 452.5/460.1/643.7 | 382.2 | 258.3 | pkg | 108.8/112.4/112.6 | 5 |
| crush | crush version v1.2.1 | 160.5/171.5/371.1 | 160.1 | 152.4 | pkg | 124.7/125.0/127.7 | 5 |
| aider | aider 0.86.2 | 545.8/549.5/555.0 | 68.5 | 643.7 | pkg | 613.2/616.8/629.1 | 5 |
| amp | 0.0.1798862442-gad6b5a (released 2027-01-02T04:00:42.000Z, 4 | 213.6/221.9/230.1 | 153.6 | 158.9 | bin | 206.0/219.5/225.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 403.7/595.9/601.0 | 3.2 | 528.6 | pkg | 411.2/423.3/423.5 | 5 |
| qwen code | 0.36.0 | 410.9/429.4/690.5 | 247.0 | 287.9 | pkg | 32.8/34.4/35.1 | 5 |
| codebuff | 1.0.689 | 220.4/222.3/235.6 | 139.5 | 139.4 | bin | 233.8/239.8/243.4 | 5 |
| kilo code | 7.11.5 | 2270.5/2367.5/2466.6 | 965.9 | 759.6 | pkg | 666.3/683.0/695.1 | 5 |
| droid | 1.44.1 | 201.6/203.3/212.9 | 239.1 | 183.7 | bin | 200.8/208.0/209.7 | 5 |
| kimi code | 2.12.0 | 76.5/82.4/83.5 | 300.0 | 207.0 | bin | 257.6/259.3/261.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 37.1/49.9/65.6 | 80.7 | 281.1 | bin | 6.4/6.8/7.9 | 5 |
| cline | 3.0.77 | 631.7/643.1/653.9 | 220.6 | 344.5 | pkg | 793.2/926.8/932.2 | 5 |
| continue | 1.5.47 | 1098.5/1109.0/1148.9 | 317.2 | 82.7 | pkg | 931.1/947.7/955.2 | 5 |
| iflow cli | 0.5.19 | 1046.9/1060.1/1074.7 | 344.3 | 181.0 | pkg | 981.2/986.5/987.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 110.0/126.7/130.9 | 97.4 | 207.4 | bin | 68.7/71.2/71.5 | 5 |

</details>

_Generated 2027-01-02T04:51:37Z on Linux x86_64 (7.0.0-1024-azure), load 1.54 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
