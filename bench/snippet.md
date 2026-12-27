![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **68 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 19.6/21.1/29.3 | 48.7 | 98.2 | bin | 6.3/7.4/7.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 65.4/68.5/77.5 | 119.9 | 326.5 | bin | 9.6/9.9/10.5 | 5 |
| codex | codex-cli 0.180.0 | 36.8/37.8/39.5 | 120.2 | 436.4 | pkg | 34.4/37.4/37.5 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.8/13.0/13.6 | 40.1 | 159.8 | bin | 12.2/12.5/12.7 | 5 |
| pi | 1.12.0 | 249.8/255.0/256.2 | 124.3 | 125.1 | pkg | 189.9/191.8/192.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 18.9/20.4/21.7 | 50.8 | 162.4 | bin | 7.1/8.6/9.9 | 5 |
| gemini cli | 0.74.1 | 1320.2/1333.8/1349.7 | 157.8 | 126.1 | pkg | 1255.0/1270.1/1278.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 450.7/489.5/641.0 | 383.7 | 258.3 | pkg | 109.3/110.6/110.9 | 5 |
| crush | crush version v1.2.1 | 160.9/173.0/468.1 | 162.8 | 152.4 | pkg | 118.7/123.1/123.4 | 5 |
| aider | aider 0.86.2 | 554.3/562.2/570.1 | 68.6 | 643.7 | pkg | 641.9/647.2/681.8 | 5 |
| amp | 0.0.1798344042-g4c85a9 (released 2026-12-27T04:00:42.000Z, 2 | 208.1/218.4/223.4 | 152.8 | 158.8 | bin | 205.5/217.8/218.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 451.6/605.6/614.4 | 3.4 | 527.8 | pkg | 481.1/487.8/488.0 | 5 |
| qwen code | 0.32.0 | 422.3/433.5/692.6 | 268.0 | 318.2 | pkg | 33.0/34.3/35.2 | 5 |
| codebuff | 1.0.689 | 223.3/228.4/236.7 | 139.6 | 139.4 | bin | 236.5/239.2/247.8 | 5 |
| kilo code | 7.11.3 | 2355.2/2386.3/2560.3 | 909.6 | 757.8 | pkg | 681.6/703.6/706.2 | 5 |
| droid | 1.42.0 | 204.9/208.1/214.3 | 238.8 | 183.8 | bin | 208.7/219.5/224.2 | 5 |
| kimi code | 2.11.0 | 1262.9/1286.6/1610.6 | 411.0 | 192.5 | bin | 545.0/546.3/557.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 35.0/48.8/50.6 | 80.5 | 281.1 | bin | 6.9/7.3/7.5 | 5 |
| cline | 3.0.77 | 639.2/642.2/663.7 | 220.3 | 344.1 | pkg | 751.1/783.7/804.8 | 5 |
| continue | 1.5.47 | 1257.2/1274.9/1307.2 | 311.0 | 82.7 | pkg | 935.8/947.0/979.9 | 5 |
| iflow cli | 0.5.19 | 1055.0/1058.1/1074.9 | 346.7 | 181.0 | pkg | 998.4/1029.7/1032.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 111.3/128.4/136.0 | 97.6 | 207.4 | bin | 67.8/68.1/71.6 | 5 |

</details>

_Generated 2026-12-27T06:17:36Z on Linux x86_64 (7.0.0-1024-azure), load 1.17 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
