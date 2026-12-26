![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **93 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 24.2/27.2/34.8 | 48.0 | 97.1 | bin | 9.5/10.3/11.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 85.1/89.8/99.7 | 120.1 | 326.5 | bin | 11.1/11.7/11.8 | 5 |
| codex | codex-cli 0.180.0 | 44.3/46.7/47.1 | 120.6 | 436.4 | pkg | 41.4/43.2/43.4 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.7/17.1/88.7 | 42.1 | 170.5 | bin | 14.3/14.8/15.0 | 5 |
| pi | 1.12.0 | 324.8/327.5/331.0 | 124.5 | 125.1 | pkg | 246.8/253.8/254.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 22.4/24.2/24.4 | 50.8 | 162.4 | bin | 9.2/10.4/10.6 | 5 |
| gemini cli | 0.74.1 | 1719.0/1748.3/1829.4 | 156.8 | 126.1 | pkg | 1635.9/1646.2/1670.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 573.5/588.3/796.0 | 379.2 | 258.3 | pkg | 134.0/137.7/139.7 | 5 |
| crush | crush version v1.2.1 | 201.1/210.3/517.3 | 161.8 | 152.4 | pkg | 156.6/161.6/162.3 | 5 |
| aider | aider 0.86.2 | 720.9/734.6/747.9 | 68.5 | 643.7 | pkg | 813.8/840.0/856.0 | 5 |
| amp | 0.0.1798272050-g49ee87 (released 2026-12-26T08:00:50.000Z, 3 | 257.3/273.8/284.7 | 153.5 | 158.8 | bin | 257.2/291.4/305.0 | 5 |
| cursor-agent | 2026.12.23-045d656 | 575.6/784.8/837.5 | 3.2 | 527.8 | pkg | 587.9/611.6/616.9 | 5 |
| qwen code | 0.32.0 | 553.5/566.4/853.4 | 266.1 | 318.2 | pkg | 36.6/38.3/40.8 | 5 |
| codebuff | 1.0.689 | 282.3/284.1/290.6 | 139.1 | 139.4 | bin | 288.1/291.1/295.6 | 5 |
| kilo code | 7.11.3 | 2846.3/2867.7/3114.5 | 984.8 | 757.8 | pkg | 833.1/847.3/876.3 | 5 |
| droid | 1.42.0 | 235.0/257.9/276.7 | 240.4 | 183.8 | bin | 237.9/252.1/270.5 | 5 |
| kimi code | 2.11.0 | 1504.7/1614.4/1763.1 | 410.2 | 192.5 | bin | 673.9/681.3/682.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 40.9/66.0/72.3 | 79.9 | 281.1 | bin | 6.6/7.9/8.9 | 5 |
| cline | 3.0.77 | 803.3/815.6/827.1 | 221.0 | 344.1 | pkg | 915.4/957.1/978.7 | 5 |
| continue | 1.5.47 | 1382.2/1407.7/1447.3 | 310.8 | 82.7 | pkg | 1145.4/1180.0/1204.9 | 5 |
| iflow cli | 0.5.19 | 1341.3/1380.5/1396.9 | 346.1 | 181.2 | pkg | 1252.3/1264.8/1280.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 142.4/167.9/188.0 | 97.4 | 207.4 | bin | 87.3/88.7/92.8 | 5 |

</details>

_Generated 2026-12-26T12:04:11Z on Linux x86_64 (7.0.0-1024-azure), load 2.09 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
