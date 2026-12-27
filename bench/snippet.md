![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **70 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 19.3/20.3/131.7 | 48.2 | 97.8 | bin | 6.2/7.2/7.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 67.0/67.4/75.6 | 120.2 | 326.5 | bin | 9.5/10.5/10.6 | 5 |
| codex | codex-cli 0.180.0 | 36.0/36.8/40.4 | 119.7 | 436.4 | pkg | 35.5/35.7/36.8 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 14.1/14.6/128.5 | 41.9 | 170.5 | bin | 12.4/12.6/13.1 | 5 |
| pi | 1.12.0 | 243.1/246.6/248.2 | 124.2 | 125.1 | pkg | 189.2/191.6/193.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 16.6/17.7/19.4 | 50.9 | 162.4 | bin | 6.3/6.6/7.6 | 5 |
| gemini cli | 0.74.1 | 1288.3/1298.4/1338.7 | 156.8 | 126.1 | pkg | 1211.4/1219.0/1220.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 447.1/479.1/617.7 | 380.9 | 258.3 | pkg | 104.9/107.7/107.9 | 5 |
| crush | crush version v1.2.1 | 155.9/164.5/533.6 | 162.1 | 152.4 | pkg | 114.3/117.8/119.7 | 5 |
| aider | aider 0.86.2 | 539.1/548.0/558.1 | 68.4 | 643.7 | pkg | 604.6/608.6/614.0 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 2 | 202.2/210.1/229.5 | 153.4 | 158.8 | bin | 196.0/201.3/217.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 432.2/590.0/602.4 | 3.3 | 527.8 | pkg | 450.4/461.9/468.0 | 5 |
| qwen code | 0.32.0 | 423.4/431.0/678.1 | 266.4 | 318.2 | pkg | 32.1/33.3/34.3 | 5 |
| codebuff | 1.0.689 | 223.7/228.8/237.0 | 139.4 | 139.4 | bin | 236.9/239.9/240.5 | 5 |
| kilo code | 7.11.3 | 2263.4/2335.5/2508.6 | 1041.8 | 757.8 | pkg | 680.4/682.2/686.6 | 5 |
| droid | 1.42.0 | 196.0/199.3/216.7 | 238.8 | 183.8 | bin | 197.4/205.9/225.6 | 5 |
| kimi code | 2.11.0 | 1286.3/1371.5/1544.0 | 410.4 | 192.5 | bin | 529.4/561.2/577.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 35.2/49.3/60.5 | 80.8 | 281.1 | bin | 5.9/7.6/7.7 | 5 |
| cline | 3.0.77 | 625.8/630.4/662.5 | 221.5 | 344.1 | pkg | 738.8/750.7/976.4 | 5 |
| continue | 1.5.47 | 1081.6/1110.0/1131.5 | 313.6 | 82.7 | pkg | 908.4/924.4/928.3 | 5 |
| iflow cli | 0.5.19 | 1038.3/1049.5/1061.2 | 343.8 | 181.2 | pkg | 965.5/982.0/997.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 110.9/118.1/127.9 | 97.6 | 207.4 | bin | 63.6/66.0/68.5 | 5 |

</details>

_Generated 2026-12-27T02:05:52Z on Linux x86_64 (7.0.0-1024-azure), load 0.86 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
