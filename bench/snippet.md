![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **75 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 22.2/24.2/31.3 | 48.0 | 98.1 | bin | 6.7/8.8/9.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 72.4/75.9/85.9 | 120.1 | 326.5 | bin | 7.5/9.1/9.3 | 5 |
| codex | codex-cli 0.180.0 | 39.7/42.0/44.5 | 120.5 | 436.4 | pkg | 39.5/40.4/41.4 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 13.7/15.2/238.7 | 41.7 | 170.5 | bin | 11.2/11.9/12.5 | 5 |
| pi | 1.12.0 | 286.5/291.9/296.0 | 124.4 | 125.1 | pkg | 213.8/219.7/220.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 18.3/20.1/24.1 | 50.8 | 162.4 | bin | 6.9/8.2/8.9 | 5 |
| gemini cli | 0.74.1 | 1455.6/1469.7/1500.1 | 156.8 | 126.1 | pkg | 1383.1/1390.5/1410.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 521.4/534.5/710.9 | 383.6 | 258.3 | pkg | 120.2/123.6/124.9 | 5 |
| crush | crush version v1.2.1 | 178.2/181.5/554.5 | 158.2 | 152.4 | pkg | 136.6/138.4/138.7 | 5 |
| aider | aider 0.86.2 | 592.1/606.2/613.6 | 68.5 | 643.7 | pkg | 671.6/680.1/702.5 | 5 |
| amp | 0.0.1798286451-gb7ff14 (released 2026-12-26T12:00:51.000Z, 1 | 241.8/255.7/281.5 | 153.4 | 158.8 | bin | 235.9/245.4/263.2 | 5 |
| cursor-agent | 2026.12.23-045d656 | 491.3/661.8/673.7 | 3.5 | 527.8 | pkg | 520.9/525.6/533.3 | 5 |
| qwen code | 0.32.0 | 465.5/500.5/784.7 | 265.2 | 318.2 | pkg | 35.5/36.2/37.0 | 5 |
| codebuff | 1.0.689 | 288.9/296.4/300.0 | 139.0 | 139.4 | bin | 292.1/300.4/311.4 | 5 |
| kilo code | 7.11.3 | 2842.1/2949.7/3180.4 | 1003.6 | 757.8 | pkg | 874.7/884.7/897.1 | 5 |
| droid | 1.42.0 | 240.3/256.4/273.3 | 240.1 | 183.8 | bin | 251.3/262.9/266.3 | 5 |
| kimi code | 2.11.0 | 1397.5/1417.3/1571.7 | 411.2 | 192.5 | bin | 626.4/632.8/633.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 34.5/58.6/68.4 | 80.6 | 281.1 | bin | 4.3/6.0/6.1 | 5 |
| cline | 3.0.77 | 786.1/821.6/841.3 | 220.7 | 344.1 | pkg | 908.5/942.9/1087.9 | 5 |
| continue | 1.5.47 | 1263.6/1280.8/1312.8 | 310.9 | 82.7 | pkg | 1024.7/1050.7/1053.6 | 5 |
| iflow cli | 0.5.19 | 1151.2/1157.4/1180.8 | 342.7 | 181.2 | pkg | 1100.8/1110.0/1116.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 137.9/156.7/163.8 | 97.7 | 207.4 | bin | 76.8/79.1/82.3 | 5 |

</details>

_Generated 2026-12-26T13:11:52Z on Linux x86_64 (7.0.0-1024-azure), load 1.14 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
