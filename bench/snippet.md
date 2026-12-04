![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **58 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 27.2/28.7/31.6 | 59.3 | 117.3 | bin | 7.8/9.0/11.3 | 5 |
| claude code | 2.1.336 (Claude Code) | 231.3/237.5/256.9 | 179.9 | 425.9 | bin | 10.3/11.0/12.9 | 5 |
| codex | codex-cli 0.174.0 | 41.9/44.9/117.7 | 112.5 | 409.6 | pkg | 37.3/39.8/40.8 | 5 |
| jcode | jcode v1.4.0 (bd3c2a497) | 15.0/15.5/163.0 | 34.7 | 155.4 | bin | 14.0/14.2/14.4 | 5 |
| pi | 1.8.0 | 297.1/298.8/303.3 | 121.5 | 127.2 | pkg | 225.0/227.6/231.1 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 26.1/27.4/31.2 | 71.8 | 246.1 | bin | 8.5/9.0/9.7 | 5 |
| gemini cli | 0.72.0 | 1548.9/1550.7/1568.2 | 154.2 | 102.7 | pkg | 1458.2/1471.4/1478.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.120. | 554.4/574.0/776.2 | 369.0 | 237.3 | pkg | 108.4/109.9/111.4 | 5 |
| crush | crush version v0.105.0 | 183.1/185.5/664.7 | 158.6 | 145.2 | pkg | 136.6/137.9/139.8 | 5 |
| aider | aider 0.86.2 | 643.4/647.6/649.4 | 68.5 | 643.7 | pkg | 731.7/739.8/742.0 | 5 |
| amp | 0.0.1796371240-g779b68 (released 2026-12-04T08:00:40.000Z, 1 | 254.4/263.6/271.5 | 150.0 | 157.7 | bin | 245.2/257.0/272.8 | 5 |
| cursor-agent | 2026.12.02-8b70b6c | 515.0/719.4/730.9 | 3.4 | 565.0 | pkg | 542.2/554.2/554.6 | 5 |
| qwen code | 0.29.4 | 465.5/470.1/722.6 | 260.8 | 304.6 | pkg | 37.5/42.3/42.8 | 5 |
| codebuff | 1.0.689 | 292.6/298.2/307.1 | 136.4 | 139.4 | bin | 299.0/305.9/313.4 | 5 |
| kilo code | 7.8.40 | 2426.4/2458.9/2514.8 | 918.2 | 733.3 | pkg | 891.1/899.1/905.7 | 5 |
| droid | 1.27.0 | 132.8/138.6/144.9 | 265.2 | 355.9 | bin | 122.9/125.1/127.8 | 5 |
| kimi code | 2.9.0 | 1447.5/1591.1/1650.0 | 409.0 | 196.0 | bin | 667.0/668.6/673.9 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 33.0/62.7/66.7 | 79.3 | 269.2 | bin | 6.2/7.0/7.0 | 5 |
| cline | 3.0.76 | 1225.8/1234.9/1334.1 | 254.3 | 344.1 | pkg | 937.5/1160.9/1176.0 | 5 |
| continue | 1.5.47 | 1337.2/1384.7/1392.0 | 307.9 | 82.7 | pkg | 1069.5/1081.3/1093.2 | 5 |
| iflow cli | 0.5.19 | 1235.5/1237.5/1255.0 | 338.9 | 180.4 | pkg | 1148.1/1158.4/1169.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 142.1/159.9/161.0 | 97.8 | 207.4 | bin | 82.1/84.2/85.5 | 5 |

</details>

_Generated 2026-12-04T10:01:27Z on Linux x86_64 (7.0.0-1020-azure), load 1.43 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
