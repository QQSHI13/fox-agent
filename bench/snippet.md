![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **68 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 19.0/19.5/34.7 | 48.8 | 98.2 | bin | 6.3/7.6/8.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 64.5/64.8/75.3 | 119.9 | 326.5 | bin | 9.0/10.4/10.8 | 5 |
| codex | codex-cli 0.180.0 | 36.2/37.6/38.9 | 119.4 | 436.4 | pkg | 34.6/35.3/35.6 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.6/12.7/45.9 | 36.1 | 159.8 | bin | 12.0/12.2/12.3 | 5 |
| pi | 1.12.0 | 243.6/251.2/251.9 | 124.9 | 125.1 | pkg | 187.5/189.2/189.6 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 17.4/18.7/20.1 | 50.8 | 162.4 | bin | 6.4/7.2/9.0 | 5 |
| gemini cli | 0.74.1 | 1335.6/1358.7/1385.3 | 157.5 | 126.1 | pkg | 1245.2/1266.7/1294.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 443.5/461.0/671.3 | 380.2 | 258.3 | pkg | 114.8/117.5/118.2 | 5 |
| crush | crush version v1.2.1 | 157.4/163.5/662.4 | 163.0 | 152.4 | pkg | 120.0/122.7/123.6 | 5 |
| aider | aider 0.86.2 | 559.2/563.7/571.9 | 68.5 | 643.7 | pkg | 630.4/638.6/650.4 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 5 | 203.4/220.5/222.5 | 153.1 | 158.8 | bin | 201.5/214.3/219.1 | 5 |
| cursor-agent | 2026.12.23-045d656 | 451.8/638.0/657.1 | 3.4 | 527.8 | pkg | 480.0/486.2/490.3 | 5 |
| qwen code | 0.32.0 | 442.0/456.7/711.3 | 265.8 | 318.2 | pkg | 32.9/34.4/37.3 | 5 |
| codebuff | 1.0.689 | 237.4/250.2/257.5 | 139.5 | 139.4 | bin | 245.6/256.3/290.2 | 5 |
| kilo code | 7.11.3 | 2510.7/2554.2/2598.4 | 1048.8 | 757.8 | pkg | 750.0/759.5/767.0 | 5 |
| droid | 1.42.0 | 216.0/223.8/228.4 | 239.2 | 183.8 | bin | 227.3/232.0/239.5 | 5 |
| kimi code | 2.11.1 | 1351.8/1364.8/1424.0 | 412.3 | 192.6 | bin | 584.1/609.6/619.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 34.2/54.8/57.1 | 80.9 | 281.1 | bin | 6.9/7.2/7.5 | 5 |
| cline | 3.0.77 | 669.9/685.8/697.0 | 220.3 | 344.1 | pkg | 796.1/843.8/1234.3 | 5 |
| continue | 1.5.47 | 1268.8/1292.0/1311.0 | 311.9 | 82.7 | pkg | 966.0/981.5/982.0 | 5 |
| iflow cli | 0.5.19 | 1087.2/1103.6/1126.1 | 344.1 | 181.0 | pkg | 1019.5/1031.6/1046.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 122.1/148.0/152.5 | 97.5 | 207.4 | bin | 74.6/75.4/76.6 | 5 |

</details>

_Generated 2026-12-27T13:24:57Z on Linux x86_64 (7.0.0-1024-azure), load 1.65 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
