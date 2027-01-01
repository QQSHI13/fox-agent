![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **85 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 23.7/27.4/30.7 | 48.6 | 98.5 | bin | 6.2/7.8/8.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 73.7/76.6/87.2 | 119.8 | 326.5 | bin | 8.3/9.0/9.1 | 5 |
| codex | codex-cli 0.180.0 | 40.9/42.9/44.1 | 120.9 | 436.4 | pkg | 38.8/39.4/39.5 | 5 |
| jcode | jcode v1.12.2 (a90f59a72) | 13.5/13.6/132.6 | 42.3 | 164.0 | bin | 10.9/11.3/11.7 | 5 |
| pi | 1.12.0 | 297.1/298.2/299.4 | 126.8 | 125.5 | pkg | 226.3/229.4/230.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.0/24.4/26.1 | 50.4 | 162.5 | bin | 5.6/6.6/7.3 | 5 |
| gemini cli | 0.74.1 | 1489.3/1504.0/1541.5 | 156.9 | 126.1 | pkg | 1406.2/1415.2/1415.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 521.6/571.8/730.0 | 380.4 | 258.3 | pkg | 123.4/128.1/130.3 | 5 |
| crush | crush version v1.2.1 | 178.6/182.0/711.6 | 157.5 | 152.4 | pkg | 132.3/135.8/138.4 | 5 |
| aider | aider 0.86.2 | 618.5/621.0/624.3 | 68.4 | 643.7 | pkg | 695.7/701.9/703.9 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 1 | 256.5/257.2/285.8 | 155.2 | 158.9 | bin | 244.9/258.8/268.6 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 452.6/684.8/700.0 | 3.3 | 528.6 | pkg | 484.3/487.2/496.0 | 5 |
| qwen code | 0.36.0 | 476.9/480.4/783.9 | 248.7 | 287.9 | pkg | 38.1/38.7/39.8 | 5 |
| codebuff | 1.0.689 | 289.4/290.7/292.6 | 139.4 | 139.4 | bin | 301.4/309.9/312.2 | 5 |
| kilo code | 7.11.3 | 2940.9/2952.3/3011.0 | 996.7 | 757.8 | pkg | 876.1/888.1/888.2 | 5 |
| droid | 1.44.1 | 251.2/255.5/265.5 | 238.9 | 183.7 | bin | 252.8/258.3/267.9 | 5 |
| kimi code | 2.12.0 | 90.1/91.9/98.3 | 323.4 | 207.0 | bin | 295.0/296.4/297.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 29.8/63.2/64.6 | 81.0 | 281.1 | bin | 5.2/6.9/8.9 | 5 |
| cline | 3.0.77 | 789.8/804.7/848.7 | 220.8 | 344.5 | pkg | 999.3/1270.8/1467.7 | 5 |
| continue | 1.5.47 | 1350.2/1360.4/1412.6 | 311.0 | 82.7 | pkg | 1048.1/1054.1/1057.6 | 5 |
| iflow cli | 0.5.19 | 1195.1/1197.9/1216.1 | 347.6 | 181.0 | pkg | 1108.5/1115.5/1119.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 138.8/158.1/172.3 | 97.5 | 207.4 | bin | 79.8/81.2/82.9 | 5 |

</details>

_Generated 2027-01-01T11:32:16Z on Linux x86_64 (7.0.0-1024-azure), load 1.32 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
