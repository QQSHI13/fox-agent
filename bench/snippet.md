![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **66 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 19.2/21.6/25.4 | 48.7 | 98.5 | bin | 6.4/6.7/7.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 63.8/65.8/72.6 | 120.2 | 326.5 | bin | 9.5/10.7/10.8 | 5 |
| codex | codex-cli 0.180.0 | 34.7/36.0/37.2 | 120.3 | 436.4 | pkg | 34.4/35.1/36.1 | 5 |
| jcode | jcode v1.12.2 (a90f59a72) | 12.2/13.3/67.8 | 36.8 | 164.0 | bin | 11.7/12.0/12.2 | 5 |
| pi | 1.12.0 | 215.5/225.0/230.5 | 126.5 | 125.5 | pkg | 170.5/171.5/171.9 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 17.4/17.9/21.5 | 50.2 | 162.5 | bin | 8.0/8.8/9.7 | 5 |
| gemini cli | 0.74.1 | 1135.8/1147.2/1153.6 | 154.4 | 126.1 | pkg | 1077.0/1082.3/1088.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 409.1/434.9/575.5 | 382.8 | 258.3 | pkg | 97.7/104.0/104.5 | 5 |
| crush | crush version v1.2.1 | 142.8/147.0/744.3 | 157.5 | 152.4 | pkg | 105.0/110.9/111.4 | 5 |
| aider | aider 0.86.2 | 467.3/476.3/487.6 | 68.5 | 643.7 | pkg | 546.7/583.2/620.4 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 1 | 185.3/191.8/207.7 | 154.8 | 158.9 | bin | 194.7/206.0/213.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 353.3/530.2/538.2 | 3.2 | 528.6 | pkg | 359.9/370.4/376.8 | 5 |
| qwen code | 0.36.0 | 362.1/374.2/578.8 | 248.2 | 287.9 | pkg | 31.4/32.5/32.7 | 5 |
| codebuff | 1.0.689 | 203.4/207.9/213.5 | 139.4 | 139.4 | bin | 217.1/233.2/234.7 | 5 |
| kilo code | 7.11.3 | 2135.7/2348.4/2466.8 | 1007.2 | 757.8 | pkg | 641.1/657.4/663.4 | 5 |
| droid | 1.44.1 | 181.0/188.4/190.0 | 240.0 | 183.7 | bin | 191.3/194.8/197.5 | 5 |
| kimi code | 2.12.0 | 74.8/75.9/80.1 | 323.4 | 207.0 | bin | 232.8/235.5/239.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.1/47.1/51.2 | 81.0 | 281.1 | bin | 6.0/6.7/7.4 | 5 |
| cline | 3.0.77 | 600.4/626.0/635.5 | 221.2 | 344.5 | pkg | 740.1/745.5/1076.5 | 5 |
| continue | 1.5.47 | 1059.0/1098.6/1115.2 | 315.6 | 82.7 | pkg | 854.8/878.4/888.1 | 5 |
| iflow cli | 0.5.19 | 944.4/959.7/978.6 | 346.8 | 181.0 | pkg | 892.9/917.7/923.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 109.8/119.2/127.4 | 97.6 | 207.4 | bin | 67.9/70.3/70.7 | 5 |

</details>

_Generated 2027-01-01T11:28:15Z on Linux x86_64 (7.0.0-1024-azure), load 0.73 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
