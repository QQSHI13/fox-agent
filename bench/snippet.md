![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **55 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 23.6/25.5/26.5 | 59.4 | 117.3 | bin | 6.9/8.1/9.2 | 5 |
| claude code | 2.1.337 (Claude Code) | 232.5/242.0/251.1 | 181.0 | 428.3 | bin | 9.1/10.4/10.5 | 5 |
| codex | codex-cli 0.175.0 | 39.8/42.5/170.8 | 111.1 | 411.1 | pkg | 36.4/43.9/47.1 | 5 |
| jcode | jcode v1.5.0 (bcbc2f5fd) | 14.1/14.6/53.7 | 39.2 | 158.6 | bin | 12.4/13.3/13.8 | 5 |
| pi | 1.8.0 | 285.6/287.2/291.7 | 122.2 | 125.5 | pkg | 214.2/215.0/218.7 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 25.4/25.5/30.9 | 71.8 | 246.1 | bin | 8.5/10.1/10.8 | 5 |
| gemini cli | 0.73.0 | 1463.6/1468.8/1474.4 | 154.2 | 102.7 | pkg | 1366.5/1374.3/1406.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.123. | 535.5/575.4/707.6 | 380.5 | 246.8 | pkg | 121.6/123.1/123.5 | 5 |
| crush | crush version v0.105.0 | 175.3/179.4/393.8 | 158.9 | 145.2 | pkg | 135.6/144.1/153.1 | 5 |
| aider | aider 0.86.2 | 607.2/614.1/615.8 | 68.4 | 643.7 | pkg | 691.0/694.2/716.5 | 5 |
| amp | 0.0.1796817645-g356eb0 (released 2026-12-09T12:00:45.000Z, 1 | 231.4/240.3/249.8 | 149.3 | 157.6 | bin | 228.6/238.9/238.9 | 5 |
| cursor-agent | 2026.12.04-3564be9 | 494.7/678.2/694.7 | 3.3 | 566.1 | pkg | 520.5/523.9/524.9 | 5 |
| qwen code | 0.29.7 | 432.4/435.3/692.5 | 263.1 | 285.5 | pkg | 36.1/38.3/39.9 | 5 |
| codebuff | 1.0.689 | 268.8/279.4/287.1 | 136.6 | 139.4 | bin | 281.9/288.0/292.3 | 5 |
| kilo code | 7.8.40 | 2236.5/2265.9/2351.7 | 906.0 | 733.3 | pkg | 840.9/841.9/846.1 | 5 |
| droid | 1.30.0 | 124.3/126.0/132.6 | 275.9 | 385.0 | bin | 123.9/126.4/131.2 | 5 |
| kimi code | 2.9.1 | 1421.7/1499.8/1640.2 | 409.7 | 196.0 | bin | 621.7/663.5/666.7 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 32.8/59.7/67.0 | 79.5 | 269.2 | bin | 6.1/6.3/6.8 | 5 |
| cline | 3.0.76 | 1117.3/1131.6/1165.7 | 253.2 | 344.5 | pkg | 836.7/883.2/1020.1 | 5 |
| continue | 1.5.47 | 1217.4/1224.9/1247.2 | 310.2 | 82.7 | pkg | 1022.6/1023.7/1028.6 | 5 |
| iflow cli | 0.5.19 | 1157.9/1169.0/1175.5 | 340.8 | 180.4 | pkg | 1089.9/1090.3/1123.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 141.8/147.0/157.0 | 97.6 | 207.4 | bin | 78.7/81.1/91.8 | 5 |

</details>

_Generated 2026-12-09T13:33:47Z on Linux x86_64 (7.0.0-1020-azure), load 2.23 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
