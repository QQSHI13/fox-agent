![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **72 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 23.7/26.0/44.0 | 48.5 | 98.3 | bin | 6.0/8.0/8.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 71.9/74.4/82.8 | 120.0 | 326.5 | bin | 8.5/10.5/10.6 | 5 |
| codex | codex-cli 0.180.0 | 37.9/40.5/46.1 | 120.8 | 436.4 | pkg | 37.4/38.7/38.8 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.4/13.1/123.2 | 41.0 | 159.8 | bin | 10.9/11.7/12.1 | 5 |
| pi | 1.12.0 | 287.4/290.0/291.8 | 124.0 | 125.4 | pkg | 214.2/219.0/221.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 19.2/19.8/24.8 | 50.4 | 162.5 | bin | 5.7/6.5/8.3 | 5 |
| gemini cli | 0.74.1 | 1469.8/1473.2/1484.9 | 157.5 | 126.1 | pkg | 1381.2/1393.8/1398.2 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 519.1/584.3/732.6 | 379.6 | 258.3 | pkg | 120.6/124.7/126.8 | 5 |
| crush | crush version v1.2.1 | 179.4/182.4/373.8 | 162.3 | 152.4 | pkg | 129.6/131.7/132.9 | 5 |
| aider | aider 0.86.2 | 616.1/619.5/625.2 | 68.5 | 643.7 | pkg | 690.8/697.6/701.2 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 1 | 251.0/261.2/263.0 | 153.8 | 158.8 | bin | 241.5/244.8/246.8 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 459.6/692.8/700.8 | 3.3 | 528.6 | pkg | 479.2/493.3/493.4 | 5 |
| qwen code | 0.35.0 | 495.4/503.3/795.0 | 257.2 | 286.4 | pkg | 36.4/37.5/39.3 | 5 |
| codebuff | 1.0.689 | 283.6/289.7/299.7 | 139.5 | 139.4 | bin | 293.6/301.4/309.1 | 5 |
| kilo code | 7.11.3 | 2871.0/2879.4/3048.3 | 984.1 | 757.8 | pkg | 876.0/879.6/881.1 | 5 |
| droid | 1.42.0 | 251.0/252.0/255.3 | 238.3 | 183.8 | bin | 248.0/259.7/263.7 | 5 |
| kimi code | 2.12.0 | 92.7/94.4/105.2 | 310.1 | 207.0 | bin | 288.4/289.5/291.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.3/58.2/65.2 | 80.0 | 281.1 | bin | 6.3/7.6/8.2 | 5 |
| cline | 3.0.77 | 779.5/785.1/814.9 | 219.9 | 344.4 | pkg | 876.6/902.5/1065.5 | 5 |
| continue | 1.5.47 | 1219.7/1245.6/1274.0 | 311.0 | 82.7 | pkg | 1026.8/1046.8/1047.2 | 5 |
| iflow cli | 0.5.19 | 1170.6/1191.4/1195.9 | 345.1 | 181.0 | pkg | 1098.4/1106.5/1120.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 137.7/163.6/170.9 | 97.8 | 207.4 | bin | 77.7/80.0/80.2 | 5 |

</details>

_Generated 2026-12-30T13:43:16Z on Linux x86_64 (7.0.0-1024-azure), load 1.37 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
