![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **74 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 25.0/27.5/30.8 | 49.1 | 98.6 | bin | 7.8/9.1/10.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 78.8/80.6/90.1 | 120.5 | 326.5 | bin | 10.5/12.0/12.1 | 5 |
| codex | codex-cli 0.180.0 | 42.7/44.4/45.0 | 119.6 | 436.4 | pkg | 39.9/41.2/42.3 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.4/14.6/15.3 | 41.7 | 164.1 | bin | 13.6/13.8/13.9 | 5 |
| pi | 1.12.0 | 319.3/324.2/328.8 | 126.5 | 125.5 | pkg | 248.1/254.4/255.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.6/21.8/23.4 | 50.1 | 162.5 | bin | 8.3/8.7/9.8 | 5 |
| gemini cli | 0.74.1 | 1716.0/1723.8/1785.3 | 157.2 | 126.1 | pkg | 1616.4/1629.0/1639.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 564.3/623.8/770.1 | 382.3 | 258.3 | pkg | 129.4/132.3/132.6 | 5 |
| crush | crush version v1.2.1 | 192.4/194.7/491.4 | 163.1 | 152.4 | pkg | 143.6/144.7/148.1 | 5 |
| aider | aider 0.86.2 | 722.4/723.8/735.3 | 68.4 | 643.7 | pkg | 785.6/796.7/801.1 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 1 | 268.6/277.1/289.5 | 154.5 | 158.9 | bin | 253.0/261.4/269.0 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 487.4/752.3/774.7 | 3.2 | 528.6 | pkg | 535.4/545.1/548.5 | 5 |
| qwen code | 0.36.0 | 546.4/548.8/859.6 | 248.3 | 287.9 | pkg | 38.2/39.1/39.1 | 5 |
| codebuff | 1.0.689 | 280.1/282.2/289.0 | 139.0 | 139.4 | bin | 292.0/297.0/301.1 | 5 |
| kilo code | 7.11.5 | 2827.0/2962.5/3190.2 | 1000.1 | 759.6 | pkg | 852.5/854.0/855.8 | 5 |
| droid | 1.44.1 | 238.4/244.1/269.6 | 239.8 | 183.7 | bin | 249.2/264.1/274.1 | 5 |
| kimi code | 2.12.0 | 93.0/96.2/99.1 | 300.2 | 207.0 | bin | 310.9/314.0/318.0 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 33.6/63.7/67.5 | 79.9 | 281.1 | bin | 7.2/9.3/10.9 | 5 |
| cline | 3.0.77 | 806.6/811.9/833.0 | 221.9 | 344.5 | pkg | 948.6/981.3/997.6 | 5 |
| continue | 1.5.47 | 1401.4/1422.3/1445.3 | 314.0 | 82.7 | pkg | 1142.2/1171.7/1172.6 | 5 |
| iflow cli | 0.5.19 | 1332.6/1351.2/1354.9 | 346.0 | 181.0 | pkg | 1258.8/1269.0/1352.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 145.2/154.0/166.7 | 97.4 | 207.4 | bin | 81.6/83.9/89.1 | 5 |

</details>

_Generated 2027-01-02T01:53:25Z on Linux x86_64 (7.0.0-1024-azure), load 0.78 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
