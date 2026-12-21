![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **75 ms**, peak RSS **46 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 19.5/22.8/27.4 | 49.7 | 169.4 | bin | 6.1/7.5/8.5 | 5 |
| claude code | 2.1.353 (Claude Code) | 68.9/72.6/79.1 | 118.7 | 324.4 | bin | 9.7/10.3/10.4 | 5 |
| codex | codex-cli 0.179.0 | 36.4/37.7/38.9 | 117.4 | 432.9 | pkg | 38.3/40.8/42.5 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 14.5/15.0/15.4 | 42.5 | 170.5 | bin | 12.7/13.1/13.5 | 5 |
| pi | 1.10.0 | 241.0/243.3/256.1 | 125.3 | 124.5 | pkg | 183.9/193.6/195.1 | 5 |
| pi-bolt | Pi-Bolt 1.6.0, Pi 1.10.0, linux-x64, JIT off | 22.1/22.9/24.6 | 65.7 | 234.8 | bin | 8.1/8.6/8.9 | 5 |
| gemini cli | 0.74.1 | 1313.5/1332.1/1357.7 | 157.5 | 126.1 | pkg | 1248.2/1254.3/1286.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 457.5/497.2/664.4 | 382.0 | 258.3 | pkg | 108.3/111.0/111.9 | 5 |
| crush | crush version v1.1.0 | 168.5/172.0/518.8 | 159.2 | 147.9 | pkg | 124.4/126.2/129.4 | 5 |
| aider | aider 0.86.2 | 579.7/595.4/607.8 | 68.4 | 643.7 | pkg | 649.4/667.8/702.9 | 5 |
| amp | 0.0.1797854438-gacdabd (released 2026-12-21T12:00:38.000Z, 2 | 214.8/223.5/238.1 | 152.8 | 158.4 | bin | 216.7/227.6/237.7 | 5 |
| cursor-agent | 2026.12.15-99da7c2 | 447.5/611.8/658.1 | 3.4 | 517.2 | pkg | 467.7/482.7/491.6 | 5 |
| qwen code | 0.30.9 | 437.1/450.7/697.9 | 273.2 | 292.4 | pkg | 34.2/36.1/36.7 | 5 |
| codebuff | 1.0.689 | 233.4/242.9/245.6 | 139.6 | 139.4 | bin | 251.1/258.0/260.4 | 5 |
| kilo code | 7.10.0 | 2406.4/2476.2/2573.8 | 982.6 | 753.3 | pkg | 743.0/749.6/752.8 | 5 |
| droid | 1.38.0 | 228.9/234.5/241.5 | 229.2 | 180.4 | bin | 219.5/227.1/236.3 | 5 |
| kimi code | 2.10.2 | 1432.8/1436.2/1598.8 | 413.2 | 196.2 | bin | 530.2/533.8/553.3 | 5 |
| devin | devin 3000.17.27 (42de450d5a72) | 34.6/55.1/61.1 | 80.0 | 263.5 | bin | 6.8/7.3/8.2 | 5 |
| cline | 3.0.77 | 653.8/675.0/680.6 | 221.2 | 343.5 | pkg | 741.1/765.3/771.7 | 5 |
| continue | 1.5.47 | 1125.2/1151.3/1195.3 | 312.0 | 82.7 | pkg | 943.8/962.8/981.6 | 5 |
| iflow cli | 0.5.19 | 1070.5/1083.8/1105.0 | 346.8 | 181.2 | pkg | 1001.9/1007.0/1015.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 112.2/126.2/131.8 | 97.6 | 207.4 | bin | 68.0/74.4/74.5 | 5 |

</details>

_Generated 2026-12-21T14:56:11Z on Linux x86_64 (7.0.0-1024-azure), load 1.4 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
