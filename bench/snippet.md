![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **86 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 22.8/28.5/32.4 | 48.2 | 97.0 | bin | 6.1/8.0/8.3 | 5 |
| claude code | 2.1.358 (Claude Code) | 72.5/75.2/85.3 | 119.9 | 326.5 | bin | 7.5/8.8/9.2 | 5 |
| codex | codex-cli 0.180.0 | 38.8/40.6/45.6 | 119.9 | 436.4 | pkg | 37.1/39.0/39.1 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 13.8/14.6/84.6 | 41.9 | 170.5 | bin | 11.3/12.2/12.6 | 5 |
| pi | 1.11.0 | 286.5/290.7/295.3 | 124.3 | 125.1 | pkg | 217.6/222.1/223.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 20.3/21.8/23.3 | 50.6 | 162.4 | bin | 6.8/7.3/8.7 | 5 |
| gemini cli | 0.74.1 | 1465.9/1495.8/1514.4 | 156.9 | 126.1 | pkg | 1378.7/1386.5/1386.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 528.6/533.4/724.8 | 380.5 | 258.3 | pkg | 122.5/124.4/127.4 | 5 |
| crush | crush version v1.2.1 | 182.0/184.8/663.5 | 162.5 | 152.4 | pkg | 132.8/133.9/134.0 | 5 |
| aider | aider 0.86.2 | 618.5/619.8/622.5 | 68.5 | 643.7 | pkg | 702.9/713.6/721.7 | 5 |
| amp | 0.0.1798200054-gda733e (released 2026-12-25T12:00:54.000Z, 1 | 248.9/250.4/259.5 | 153.3 | 158.8 | bin | 243.0/247.2/247.3 | 5 |
| cursor-agent | 2026.12.23-045d656 | 499.2/682.8/694.1 | 3.3 | 527.8 | pkg | 529.8/531.0/544.6 | 5 |
| qwen code | 0.31.1 | 468.3/473.4/785.9 | 265.3 | 315.5 | pkg | 35.9/39.3/41.1 | 5 |
| codebuff | 1.0.689 | 280.7/283.0/295.3 | 138.9 | 139.4 | bin | 289.8/290.8/296.3 | 5 |
| kilo code | 7.11.3 | 2873.5/2909.4/3120.9 | 988.2 | 757.8 | pkg | 875.1/882.3/886.9 | 5 |
| droid | 1.42.0 | 241.0/250.6/254.7 | 237.2 | 183.8 | bin | 248.4/258.7/267.2 | 5 |
| kimi code | 2.11.0 | 1423.1/1458.5/2339.5 | 392.4 | 192.5 | bin | 626.4/631.9/636.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 29.9/61.9/68.5 | 80.5 | 281.1 | bin | 5.3/7.2/7.5 | 5 |
| cline | 3.0.77 | 803.6/810.5/854.5 | 222.0 | 344.1 | pkg | 862.9/916.9/1041.1 | 5 |
| continue | 1.5.47 | 1235.3/1251.3/1266.2 | 311.4 | 82.7 | pkg | 1049.0/1061.2/1066.9 | 5 |
| iflow cli | 0.5.19 | 1190.8/1196.1/1201.1 | 346.2 | 181.2 | pkg | 1098.0/1129.7/1190.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 133.1/165.9/171.7 | 97.8 | 207.4 | bin | 81.5/83.2/83.8 | 5 |

</details>

_Generated 2026-12-25T13:50:23Z on Linux x86_64 (7.0.0-1024-azure), load 1.52 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
