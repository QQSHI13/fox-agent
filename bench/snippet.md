![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **75 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 24.3/26.3/29.5 | 49.0 | 98.4 | bin | 8.4/9.2/9.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 83.1/84.5/98.0 | 120.1 | 326.5 | bin | 11.4/12.2/12.2 | 5 |
| codex | codex-cli 0.180.0 | 45.6/48.2/48.7 | 119.5 | 436.4 | pkg | 42.8/46.9/48.3 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 15.7/15.9/16.7 | 40.2 | 159.8 | bin | 14.7/15.3/15.4 | 5 |
| pi | 1.12.0 | 310.7/317.6/318.9 | 126.5 | 125.5 | pkg | 242.0/245.6/248.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 22.3/23.4/25.5 | 49.9 | 162.5 | bin | 7.6/8.2/10.6 | 5 |
| gemini cli | 0.74.1 | 1629.7/1635.3/1641.3 | 156.8 | 126.1 | pkg | 1548.1/1556.6/1563.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 549.9/559.7/776.1 | 384.3 | 258.3 | pkg | 136.5/138.7/139.0 | 5 |
| crush | crush version v1.2.1 | 191.6/196.8/501.8 | 162.0 | 152.4 | pkg | 144.1/146.4/149.2 | 5 |
| aider | aider 0.86.2 | 698.1/700.7/721.1 | 68.4 | 643.7 | pkg | 778.0/780.2/781.6 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 4 | 258.7/270.4/276.3 | 154.0 | 158.9 | bin | 248.0/258.8/260.3 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 487.8/736.2/759.0 | 3.2 | 528.6 | pkg | 523.1/532.1/535.3 | 5 |
| qwen code | 0.35.1 | 542.3/554.9/879.8 | 254.8 | 287.0 | pkg | 39.9/41.2/41.4 | 5 |
| codebuff | 1.0.689 | 278.3/283.5/291.1 | 139.1 | 139.4 | bin | 296.8/303.9/306.4 | 5 |
| kilo code | 7.11.3 | 2741.5/2942.9/3012.8 | 995.9 | 757.8 | pkg | 842.4/843.6/856.1 | 5 |
| droid | 1.44.1 | 243.9/249.8/258.5 | 238.1 | 183.7 | bin | 247.9/266.8/276.2 | 5 |
| kimi code | 2.12.0 | 98.9/102.0/103.7 | 322.5 | 207.0 | bin | 320.5/324.7/328.0 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 36.7/64.3/68.6 | 80.0 | 281.1 | bin | 8.2/8.4/8.5 | 5 |
| cline | 3.0.77 | 795.7/797.9/799.8 | 222.9 | 344.5 | pkg | 907.6/1157.4/1212.0 | 5 |
| continue | 1.5.47 | 1524.2/1533.3/1559.6 | 311.5 | 82.7 | pkg | 1140.7/1153.8/1174.9 | 5 |
| iflow cli | 0.5.19 | 1298.0/1304.7/1315.3 | 345.4 | 181.0 | pkg | 1218.4/1223.6/1232.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 147.5/153.8/157.5 | 97.7 | 207.4 | bin | 81.8/85.8/88.4 | 5 |

</details>

_Generated 2027-01-01T04:28:38Z on Linux x86_64 (7.0.0-1024-azure), load 1.17 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
