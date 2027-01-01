![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **84 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 23.8/24.2/499.8 | 48.4 | 98.3 | bin | 6.8/7.6/8.2 | 5 |
| claude code | 2.1.358 (Claude Code) | 72.6/74.2/84.5 | 119.7 | 326.5 | bin | 7.7/9.1/10.8 | 5 |
| codex | codex-cli 0.180.0 | 40.4/41.4/43.2 | 119.7 | 436.4 | pkg | 37.2/40.3/43.0 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.7/13.2/82.9 | 41.2 | 159.8 | bin | 10.9/11.4/12.3 | 5 |
| pi | 1.12.0 | 289.3/292.5/299.8 | 127.5 | 125.4 | pkg | 224.7/228.2/231.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 18.2/20.4/21.0 | 50.7 | 162.5 | bin | 5.5/5.8/6.3 | 5 |
| gemini cli | 0.74.1 | 1473.3/1488.6/1506.1 | 157.3 | 126.1 | pkg | 1382.3/1407.9/1412.2 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 526.9/578.7/742.9 | 382.0 | 258.3 | pkg | 122.5/125.7/139.2 | 5 |
| crush | crush version v1.2.1 | 181.3/183.6/534.7 | 157.2 | 152.4 | pkg | 128.8/130.3/131.9 | 5 |
| aider | aider 0.86.2 | 613.8/617.6/618.4 | 68.6 | 643.7 | pkg | 695.6/698.1/700.0 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 2 | 249.4/256.6/269.9 | 154.1 | 158.9 | bin | 238.2/244.9/262.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 443.8/685.3/699.3 | 3.2 | 528.6 | pkg | 464.8/477.3/485.8 | 5 |
| qwen code | 0.35.1 | 483.5/489.3/776.3 | 255.2 | 287.0 | pkg | 34.2/35.2/37.9 | 5 |
| codebuff | 1.0.689 | 282.7/283.2/294.3 | 139.7 | 139.4 | bin | 287.0/296.6/297.1 | 5 |
| kilo code | 7.11.3 | 2890.2/2957.5/2981.3 | 997.5 | 757.8 | pkg | 868.5/883.8/892.7 | 5 |
| droid | 1.44.1 | 243.9/253.5/291.4 | 240.0 | 183.7 | bin | 258.2/262.4/267.5 | 5 |
| kimi code | 2.12.0 | 91.4/93.2/99.2 | 324.2 | 207.0 | bin | 285.3/292.0/294.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 28.4/61.1/65.7 | 80.6 | 281.1 | bin | 5.0/6.3/6.7 | 5 |
| cline | 3.0.77 | 788.7/811.2/834.6 | 223.2 | 344.5 | pkg | 898.1/910.9/962.6 | 5 |
| continue | 1.5.47 | 1402.3/1429.8/1504.4 | 310.1 | 82.7 | pkg | 1040.7/1048.6/1061.3 | 5 |
| iflow cli | 0.5.19 | 1176.3/1191.4/1209.4 | 347.5 | 181.0 | pkg | 1106.8/1109.1/1113.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 137.8/160.8/178.9 | 98.0 | 207.4 | bin | 75.5/79.2/79.4 | 5 |

</details>

_Generated 2027-01-01T02:39:33Z on Linux x86_64 (7.0.0-1024-azure), load 1.17 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
