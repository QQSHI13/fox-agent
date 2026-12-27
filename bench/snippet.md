![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **90 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 23.2/25.7/27.8 | 48.7 | 98.1 | bin | 7.6/8.9/9.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 79.0/81.1/91.0 | 121.2 | 326.5 | bin | 10.8/11.6/11.9 | 5 |
| codex | codex-cli 0.180.0 | 44.1/44.6/46.6 | 119.8 | 436.4 | pkg | 41.3/42.4/42.6 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 16.8/16.9/17.5 | 41.6 | 170.5 | bin | 14.5/14.9/15.0 | 5 |
| pi | 1.12.0 | 320.8/328.0/335.0 | 123.7 | 125.1 | pkg | 250.3/252.6/256.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 22.3/22.7/23.9 | 50.8 | 162.4 | bin | 6.3/7.1/7.6 | 5 |
| gemini cli | 0.74.1 | 1699.8/1701.9/1737.6 | 156.6 | 126.1 | pkg | 1603.7/1610.2/1610.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 561.1/571.6/815.3 | 380.0 | 258.3 | pkg | 131.8/134.9/138.5 | 5 |
| crush | crush version v1.2.1 | 197.2/199.4/531.3 | 163.1 | 152.4 | pkg | 147.7/152.1/152.6 | 5 |
| aider | aider 0.86.2 | 716.6/717.0/732.5 | 68.5 | 643.7 | pkg | 785.8/793.4/794.4 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 1 | 259.9/272.1/277.6 | 154.0 | 158.8 | bin | 254.2/262.6/272.9 | 5 |
| cursor-agent | 2026.12.23-045d656 | 566.4/770.4/836.3 | 3.4 | 527.8 | pkg | 578.4/597.7/604.2 | 5 |
| qwen code | 0.32.0 | 562.9/568.0/886.2 | 266.6 | 318.2 | pkg | 39.2/39.8/40.8 | 5 |
| codebuff | 1.0.689 | 278.1/290.2/295.2 | 139.2 | 139.4 | bin | 290.0/297.1/297.7 | 5 |
| kilo code | 7.11.3 | 2811.8/2931.0/3052.9 | 993.9 | 757.8 | pkg | 840.7/847.4/858.5 | 5 |
| droid | 1.42.0 | 233.3/249.3/280.7 | 241.1 | 183.8 | bin | 258.0/259.5/269.0 | 5 |
| kimi code | 2.11.0 | 1545.5/1673.9/1778.1 | 410.6 | 192.5 | bin | 683.5/696.1/741.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 44.1/69.2/74.8 | 80.2 | 281.1 | bin | 9.1/10.2/11.0 | 5 |
| cline | 3.0.77 | 799.1/831.1/852.4 | 220.3 | 344.1 | pkg | 884.4/914.6/956.3 | 5 |
| continue | 1.5.47 | 1360.7/1393.0/1421.8 | 314.8 | 82.7 | pkg | 1163.0/1176.8/1199.8 | 5 |
| iflow cli | 0.5.19 | 1345.7/1362.1/1372.2 | 346.5 | 181.2 | pkg | 1237.7/1269.7/1275.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 143.5/152.6/177.9 | 98.1 | 207.4 | bin | 82.1/84.6/86.9 | 5 |

</details>

_Generated 2026-12-27T01:29:32Z on Linux x86_64 (7.0.0-1024-azure), load 1.48 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
