![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **74 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 24.5/26.3/28.6 | 49.3 | 98.7 | bin | 7.4/8.7/9.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 78.1/80.2/90.0 | 120.3 | 326.5 | bin | 12.0/12.7/13.2 | 5 |
| codex | codex-cli 0.180.0 | 42.0/43.5/45.4 | 119.3 | 436.4 | pkg | 39.6/41.4/43.3 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 14.3/14.9/15.5 | 41.2 | 164.1 | bin | 13.8/14.2/14.4 | 5 |
| pi | 1.12.0 | 316.9/322.9/326.2 | 125.8 | 125.5 | pkg | 245.2/249.1/272.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.5, Pi 1.12.0, linux-x64, JIT off | 20.2/21.3/25.3 | 50.1 | 162.5 | bin | 7.5/10.8/11.4 | 5 |
| gemini cli | 0.74.1 | 1676.5/1681.6/1737.4 | 157.6 | 126.1 | pkg | 1587.4/1600.9/1622.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 552.6/555.3/775.2 | 382.2 | 258.3 | pkg | 129.5/130.2/135.4 | 5 |
| crush | crush version v1.2.1 | 200.2/215.9/385.6 | 163.5 | 152.4 | pkg | 150.0/153.3/159.6 | 5 |
| aider | aider 0.86.2 | 715.8/719.4/724.2 | 68.5 | 643.7 | pkg | 770.8/777.0/779.1 | 5 |
| amp | 0.0.1798891237-g792894 (released 2027-01-02T12:00:37.000Z, 1 | 268.2/280.3/319.0 | 153.8 | 158.9 | bin | 249.3/257.1/266.6 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 496.1/770.8/780.7 | 2.9 | 528.6 | pkg | 539.3/557.7/568.8 | 5 |
| qwen code | 0.36.1 | 539.4/542.0/847.3 | 248.9 | 288.8 | pkg | 36.8/38.3/40.2 | 5 |
| codebuff | 1.0.689 | 277.2/282.4/290.6 | 139.3 | 139.4 | bin | 286.7/291.2/292.1 | 5 |
| kilo code | 7.11.5 | 2796.1/2913.6/3155.2 | 1002.4 | 759.6 | pkg | 845.3/885.0/888.3 | 5 |
| droid | 1.44.1 | 245.1/253.3/257.3 | 239.2 | 183.7 | bin | 258.3/261.7/261.8 | 5 |
| kimi code | 2.12.0 | 92.3/96.5/104.2 | 299.7 | 207.0 | bin | 308.2/314.6/316.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 34.7/64.6/69.3 | 80.1 | 281.1 | bin | 6.7/8.6/8.9 | 5 |
| cline | 3.0.77 | 806.2/812.8/825.2 | 221.6 | 344.5 | pkg | 900.2/925.7/933.2 | 5 |
| continue | 1.5.47 | 1367.4/1383.6/1401.9 | 315.1 | 82.7 | pkg | 1163.8/1181.3/1183.9 | 5 |
| iflow cli | 0.5.19 | 1331.9/1341.2/1359.7 | 346.8 | 181.0 | pkg | 1242.6/1271.1/1349.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 148.8/171.5/178.2 | 97.6 | 207.4 | bin | 83.8/86.5/89.8 | 5 |

</details>

_Generated 2027-01-02T14:00:01Z on Linux x86_64 (7.0.0-1024-azure), load 1.3 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
