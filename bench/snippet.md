![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **73 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 23.2/23.6/462.3 | 49.0 | 98.7 | bin | 6.9/8.7/8.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 75.0/76.7/83.7 | 120.0 | 326.5 | bin | 8.3/8.7/9.7 | 5 |
| codex | codex-cli 0.180.0 | 39.4/41.2/44.3 | 120.2 | 436.4 | pkg | 37.3/41.2/41.2 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 12.8/13.3/14.2 | 41.1 | 164.1 | bin | 10.6/11.7/12.2 | 5 |
| pi | 1.12.0 | 290.4/290.9/300.5 | 126.9 | 125.5 | pkg | 223.6/226.6/227.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.5, Pi 1.12.0, linux-x64, JIT off | 18.8/22.9/23.9 | 50.1 | 162.5 | bin | 6.0/6.7/8.1 | 5 |
| gemini cli | 0.74.1 | 1467.0/1478.3/1491.2 | 157.5 | 126.1 | pkg | 1381.0/1396.3/1399.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 506.6/530.4/726.7 | 384.0 | 258.3 | pkg | 121.2/123.3/125.5 | 5 |
| crush | crush version v1.2.1 | 176.1/183.3/362.3 | 158.2 | 152.4 | pkg | 128.5/131.2/134.1 | 5 |
| aider | aider 0.86.2 | 611.3/615.8/618.1 | 68.4 | 643.7 | pkg | 691.2/691.9/693.4 | 5 |
| amp | 0.0.1798891237-g792894 (released 2027-01-02T12:00:37.000Z, 2 | 253.7/264.1/268.9 | 154.8 | 158.9 | bin | 238.7/246.5/267.7 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 442.3/687.2/696.1 | 3.4 | 528.6 | pkg | 473.5/477.2/486.8 | 5 |
| qwen code | 0.36.1 | 469.1/476.4/772.6 | 247.6 | 288.8 | pkg | 34.6/37.8/39.3 | 5 |
| codebuff | 1.0.689 | 279.7/282.8/290.9 | 140.0 | 139.4 | bin | 284.6/298.0/310.1 | 5 |
| kilo code | 7.11.5 | 2891.9/2899.1/3131.0 | 1005.3 | 759.6 | pkg | 872.3/877.3/885.1 | 5 |
| droid | 1.44.1 | 244.7/258.5/265.6 | 237.7 | 183.7 | bin | 255.8/257.3/262.0 | 5 |
| kimi code | 2.12.0 | 91.3/96.8/103.6 | 300.0 | 207.0 | bin | 290.2/294.1/330.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 33.5/58.4/69.6 | 81.0 | 281.1 | bin | 6.2/7.3/8.6 | 5 |
| cline | 3.0.77 | 799.3/805.6/816.0 | 221.1 | 344.5 | pkg | 913.5/1316.1/1524.5 | 5 |
| continue | 1.5.47 | 1256.4/1261.8/1265.9 | 310.5 | 82.7 | pkg | 1027.2/1058.6/1081.6 | 5 |
| iflow cli | 0.5.19 | 1179.7/1183.4/1193.4 | 345.7 | 181.0 | pkg | 1109.9/1117.2/1128.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 142.9/152.7/154.7 | 97.7 | 207.4 | bin | 76.9/81.2/81.8 | 5 |

</details>

_Generated 2027-01-02T14:40:00Z on Linux x86_64 (7.0.0-1024-azure), load 1.01 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
