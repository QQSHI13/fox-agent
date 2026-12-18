![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **72 ms**, peak RSS **71 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 29.7/31.9/32.2 | 59.6 | 117.3 | bin | 10.8/14.3/14.5 | 5 |
| claude code | 2.1.352 (Claude Code) | 81.8/86.9/103.1 | 118.2 | 319.9 | bin | 11.6/12.2/12.9 | 5 |
| codex | codex-cli 0.179.0 | 43.9/45.4/46.1 | 116.1 | 432.9 | pkg | 41.0/43.6/44.6 | 5 |
| jcode | jcode v1.10.0 (78c18a2a7) | 16.7/17.4/18.5 | 37.0 | 168.8 | bin | 15.9/17.1/17.3 | 5 |
| pi | 1.10.0 | 317.1/320.6/327.5 | 124.0 | 126.2 | pkg | 244.3/248.0/255.1 | 5 |
| pi-bolt | 1.10.0 (Pi-Bolt 1.4.9, linux-x64, JIT off) | 30.2/31.0/37.2 | 72.1 | 250.4 | bin | 11.3/12.3/12.8 | 5 |
| gemini cli | 0.74.1 | 1720.0/1737.5/1743.6 | 157.2 | 126.1 | pkg | 1626.4/1699.0/1734.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.128. | 555.9/624.8/799.5 | 385.0 | 248.9 | pkg | 130.0/135.1/136.5 | 5 |
| crush | crush version v1.1.0 | 198.8/201.1/437.7 | 160.9 | 147.9 | pkg | 147.8/153.1/153.7 | 5 |
| aider | aider 0.86.2 | 731.3/744.0/754.1 | 68.5 | 643.7 | pkg | 829.3/878.4/879.8 | 5 |
| amp | 0.0.1797595243-gf5e5f3 (released 2026-12-18T12:00:43.000Z, 2 | 256.1/271.9/284.3 | 152.5 | 158.2 | bin | 253.1/264.8/282.4 | 5 |
| cursor-agent | 2026.12.15-99da7c2 | 591.2/777.8/799.0 | 3.5 | 517.2 | pkg | 601.8/613.5/619.8 | 5 |
| qwen code | 0.30.6 | 533.1/546.5/842.8 | 268.8 | 289.1 | pkg | 39.6/40.2/40.6 | 5 |
| codebuff | 1.0.689 | 289.6/301.1/335.9 | 139.3 | 139.4 | bin | 298.7/307.3/322.0 | 5 |
| kilo code | 7.9.0 | 2945.0/2972.1/3085.2 | 990.2 | 738.9 | pkg | 874.4/882.2/918.9 | 5 |
| droid | 1.37.0 | 261.2/266.6/276.9 | 238.6 | 180.0 | bin | 260.1/262.3/278.0 | 5 |
| kimi code | 2.10.1 | 1557.6/1613.2/1644.8 | 411.8 | 195.8 | bin | 663.4/668.7/672.4 | 5 |
| devin | devin 3000.17.20 (5f23852263c1) | 33.9/66.0/76.1 | 79.2 | 263.4 | bin | 6.9/9.1/9.5 | 5 |
| cline | 3.0.77 | 823.9/837.9/865.2 | 221.6 | 343.4 | pkg | 928.5/950.8/1135.1 | 5 |
| continue | 1.5.47 | 1589.2/1610.6/1635.4 | 315.2 | 82.7 | pkg | 1191.0/1217.6/1284.5 | 5 |
| iflow cli | 0.5.19 | 1365.7/1380.8/1383.3 | 346.7 | 181.2 | pkg | 1279.4/1288.1/1294.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 139.6/172.4/178.6 | 97.9 | 207.4 | bin | 84.4/90.7/91.9 | 5 |

</details>

_Generated 2026-12-18T14:30:42Z on Linux x86_64 (7.0.0-1024-azure), load 1.19 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
