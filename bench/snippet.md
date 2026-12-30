![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **75 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 23.8/25.0/30.1 | 48.4 | 98.3 | bin | 7.3/8.9/9.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 77.7/82.3/91.0 | 120.2 | 326.5 | bin | 10.3/10.8/11.6 | 5 |
| codex | codex-cli 0.180.0 | 42.1/42.4/44.5 | 119.2 | 436.4 | pkg | 41.3/42.3/42.7 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 14.3/15.0/15.6 | 39.8 | 159.8 | bin | 13.8/14.4/14.6 | 5 |
| pi | 1.12.0 | 320.0/323.9/335.4 | 124.3 | 125.4 | pkg | 245.9/247.1/247.9 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 19.7/22.4/28.6 | 50.1 | 162.5 | bin | 7.6/8.4/9.9 | 5 |
| gemini cli | 0.74.1 | 1694.2/1698.3/1706.2 | 157.5 | 126.1 | pkg | 1614.5/1620.2/1626.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 553.7/566.0/789.0 | 383.1 | 258.3 | pkg | 128.6/132.4/137.7 | 5 |
| crush | crush version v1.2.1 | 199.3/200.7/462.3 | 162.9 | 152.4 | pkg | 147.1/148.4/148.5 | 5 |
| aider | aider 0.86.2 | 717.2/719.9/727.2 | 68.4 | 643.7 | pkg | 803.2/813.5/822.9 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 4 | 266.9/281.8/310.8 | 153.3 | 158.8 | bin | 254.2/260.2/262.9 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 496.4/777.0/781.4 | 3.5 | 528.6 | pkg | 531.4/537.8/550.3 | 5 |
| qwen code | 0.35.0 | 613.3/615.7/895.4 | 256.7 | 286.4 | pkg | 37.6/39.5/40.2 | 5 |
| codebuff | 1.0.689 | 280.8/284.5/302.4 | 141.2 | 139.4 | bin | 293.6/303.4/311.5 | 5 |
| kilo code | 7.11.3 | 2897.5/2959.1/3232.1 | 995.7 | 757.8 | pkg | 870.9/871.8/874.1 | 5 |
| droid | 1.42.0 | 236.2/245.3/266.5 | 238.5 | 183.8 | bin | 239.2/258.1/264.2 | 5 |
| kimi code | 2.12.0 | 94.5/100.3/116.0 | 323.2 | 207.0 | bin | 318.9/322.0/324.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 41.6/66.8/69.9 | 80.0 | 281.1 | bin | 7.3/7.5/7.6 | 5 |
| cline | 3.0.77 | 811.6/831.7/835.0 | 220.7 | 344.4 | pkg | 881.3/956.6/974.3 | 5 |
| continue | 1.5.47 | 1394.5/1415.3/1492.6 | 314.2 | 82.7 | pkg | 1182.0/1222.8/1291.1 | 5 |
| iflow cli | 0.5.19 | 1332.1/1336.7/1351.3 | 346.1 | 181.0 | pkg | 1239.9/1252.0/1255.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 138.5/158.3/162.8 | 97.7 | 207.4 | bin | 84.7/88.4/90.3 | 5 |

</details>

_Generated 2026-12-30T12:22:58Z on Linux x86_64 (7.0.0-1024-azure), load 1.34 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
