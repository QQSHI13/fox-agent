![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **70 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 19.4/20.1/22.9 | 46.7 | 97.0 | bin | 6.0/8.6/9.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 67.5/71.1/78.1 | 120.1 | 326.5 | bin | 10.4/11.3/11.4 | 5 |
| codex | codex-cli 0.180.0 | 37.8/39.8/40.1 | 120.3 | 436.4 | pkg | 35.7/36.5/38.1 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 14.6/14.8/15.2 | 41.4 | 170.5 | bin | 13.1/13.4/13.5 | 5 |
| pi | 1.11.0 | 248.8/254.0/264.3 | 126.5 | 125.1 | pkg | 194.0/199.1/199.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 17.6/19.6/20.5 | 50.6 | 162.4 | bin | 7.7/9.0/9.4 | 5 |
| gemini cli | 0.74.1 | 1311.5/1320.6/1337.5 | 158.0 | 126.1 | pkg | 1265.7/1272.0/1287.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 455.0/474.0/635.9 | 382.3 | 258.3 | pkg | 107.7/111.8/113.5 | 5 |
| crush | crush version v1.2.1 | 161.0/166.4/516.2 | 162.7 | 152.4 | pkg | 133.4/138.1/166.0 | 5 |
| aider | aider 0.86.2 | 553.5/557.1/558.8 | 68.4 | 643.7 | pkg | 638.2/643.6/643.6 | 5 |
| amp | 0.0.1798200054-gda733e (released 2026-12-25T12:00:54.000Z, 2 | 206.5/213.9/227.0 | 154.2 | 158.8 | bin | 204.6/217.3/221.1 | 5 |
| cursor-agent | 2026.12.23-045d656 | 443.8/599.2/602.5 | 3.5 | 527.8 | pkg | 474.2/481.8/484.6 | 5 |
| qwen code | 0.31.1 | 412.8/427.7/680.7 | 266.0 | 315.5 | pkg | 32.4/33.7/34.3 | 5 |
| codebuff | 1.0.689 | 224.4/229.9/235.5 | 139.6 | 139.4 | bin | 233.9/237.0/245.8 | 5 |
| kilo code | 7.11.3 | 2302.9/2366.0/2471.6 | 1015.5 | 757.8 | pkg | 686.5/689.4/702.6 | 5 |
| droid | 1.42.0 | 190.9/201.4/206.7 | 238.9 | 183.8 | bin | 198.3/208.7/222.0 | 5 |
| kimi code | 2.11.0 | 1326.5/1353.3/1519.6 | 410.3 | 192.5 | bin | 549.2/555.6/602.1 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 35.2/46.3/58.2 | 80.7 | 281.1 | bin | 6.4/6.5/6.6 | 5 |
| cline | 3.0.77 | 652.3/669.2/697.7 | 221.2 | 344.1 | pkg | 771.5/819.4/819.6 | 5 |
| continue | 1.5.47 | 1112.0/1144.8/1200.8 | 314.6 | 82.7 | pkg | 930.8/950.4/964.4 | 5 |
| iflow cli | 0.5.19 | 1052.7/1069.5/1078.5 | 345.7 | 181.2 | pkg | 994.7/1001.0/1002.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 112.8/130.5/133.8 | 97.8 | 207.4 | bin | 68.6/71.2/71.2 | 5 |

</details>

_Generated 2026-12-25T12:28:18Z on Linux x86_64 (7.0.0-1024-azure), load 1.16 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
