![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **81 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 23.0/23.9/369.3 | 48.7 | 98.6 | bin | 6.1/7.6/9.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 71.6/73.5/80.9 | 120.0 | 326.5 | bin | 6.7/8.4/8.5 | 5 |
| codex | codex-cli 0.180.0 | 36.9/38.7/41.1 | 119.9 | 436.4 | pkg | 36.2/38.3/39.8 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 11.9/12.2/12.9 | 36.5 | 164.1 | bin | 10.2/11.0/11.6 | 5 |
| pi | 1.12.0 | 275.6/279.9/285.6 | 126.7 | 125.5 | pkg | 217.4/221.4/221.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 19.4/19.5/23.0 | 50.3 | 162.5 | bin | 6.6/7.1/8.3 | 5 |
| gemini cli | 0.74.1 | 1419.4/1422.4/1463.4 | 158.0 | 126.1 | pkg | 1316.4/1329.9/1331.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 483.8/540.2/698.2 | 379.6 | 258.3 | pkg | 115.0/119.0/120.1 | 5 |
| crush | crush version v1.2.1 | 171.5/173.0/617.9 | 157.7 | 152.4 | pkg | 124.3/129.1/129.3 | 5 |
| aider | aider 0.86.2 | 586.3/586.6/588.6 | 68.5 | 643.7 | pkg | 661.3/663.3/663.7 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 2 | 239.1/242.6/272.1 | 154.8 | 158.9 | bin | 224.7/237.6/238.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 422.0/651.7/658.6 | 3.4 | 528.6 | pkg | 454.3/463.2/604.8 | 5 |
| qwen code | 0.36.0 | 447.1/457.1/756.7 | 248.3 | 287.9 | pkg | 33.2/36.0/37.7 | 5 |
| codebuff | 1.0.689 | 266.3/268.0/271.4 | 142.2 | 139.4 | bin | 278.3/291.4/291.7 | 5 |
| kilo code | 7.11.5 | 2718.2/2748.7/2781.6 | 985.8 | 759.6 | pkg | 834.3/836.6/854.2 | 5 |
| droid | 1.44.1 | 242.3/248.6/259.3 | 239.7 | 183.7 | bin | 242.1/251.3/252.3 | 5 |
| kimi code | 2.12.0 | 87.6/89.7/96.8 | 323.5 | 207.0 | bin | 280.7/283.1/284.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 29.3/59.3/60.6 | 80.7 | 281.1 | bin | 4.5/6.6/6.9 | 5 |
| cline | 3.0.77 | 759.1/766.0/774.7 | 221.1 | 344.5 | pkg | 945.9/969.3/988.8 | 5 |
| continue | 1.5.47 | 1201.7/1213.0/1281.1 | 310.6 | 82.7 | pkg | 992.6/998.7/1008.6 | 5 |
| iflow cli | 0.5.19 | 1125.3/1129.2/1134.0 | 347.1 | 181.0 | pkg | 1050.9/1057.4/1066.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 126.6/155.1/157.5 | 97.5 | 207.4 | bin | 74.1/74.6/78.1 | 5 |

</details>

_Generated 2027-01-02T03:02:06Z on Linux x86_64 (7.0.0-1024-azure), load 1.05 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
