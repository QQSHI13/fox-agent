![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **76 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 20.4/21.8/189.3 | 48.4 | 98.3 | bin | 6.6/7.5/9.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 63.7/65.4/73.9 | 120.0 | 326.5 | bin | 10.6/10.7/11.4 | 5 |
| codex | codex-cli 0.180.0 | 35.9/36.9/39.7 | 134.4 | 436.4 | pkg | 33.8/35.9/36.1 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 13.9/16.6/105.7 | 36.2 | 159.8 | bin | 12.6/13.0/13.1 | 5 |
| pi | 1.12.0 | 219.0/226.2/249.0 | 124.9 | 125.4 | pkg | 165.4/171.8/174.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 17.3/19.3/20.5 | 50.3 | 162.5 | bin | 6.5/7.6/10.0 | 5 |
| gemini cli | 0.74.1 | 1124.8/1136.7/1185.9 | 154.8 | 126.1 | pkg | 1067.7/1111.3/1131.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 389.0/397.9/593.8 | 379.1 | 258.3 | pkg | 94.9/98.7/105.4 | 5 |
| crush | crush version v1.2.1 | 141.1/150.9/498.8 | 158.0 | 152.4 | pkg | 113.1/117.1/125.6 | 5 |
| aider | aider 0.86.2 | 448.9/463.4/472.6 | 68.5 | 643.7 | pkg | 581.9/584.3/589.6 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 4 | 183.0/189.9/193.2 | 153.9 | 158.8 | bin | 193.0/201.1/220.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 328.6/516.2/545.9 | 3.5 | 528.6 | pkg | 343.9/359.5/360.0 | 5 |
| qwen code | 0.35.0 | 378.1/387.0/579.0 | 256.1 | 286.4 | pkg | 30.7/31.3/33.5 | 5 |
| codebuff | 1.0.689 | 206.0/211.2/215.3 | 139.4 | 139.4 | bin | 223.8/227.5/250.8 | 5 |
| kilo code | 7.11.3 | 2119.9/2213.6/2262.4 | 1004.6 | 757.8 | pkg | 653.6/656.6/662.2 | 5 |
| droid | 1.42.0 | 183.7/191.2/206.5 | 239.7 | 183.8 | bin | 185.6/194.9/196.3 | 5 |
| kimi code | 2.12.0 | 73.7/76.7/81.8 | 300.0 | 207.0 | bin | 220.7/229.3/237.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 29.1/47.3/55.3 | 80.9 | 281.1 | bin | 6.8/7.0/7.8 | 5 |
| cline | 3.0.77 | 582.8/595.4/633.0 | 220.9 | 344.4 | pkg | 687.4/705.9/946.2 | 5 |
| continue | 1.5.47 | 1082.6/1102.1/1180.3 | 316.4 | 82.7 | pkg | 835.0/837.1/840.5 | 5 |
| iflow cli | 0.5.19 | 920.4/930.2/935.3 | 345.9 | 181.0 | pkg | 849.2/883.2/909.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 107.1/126.8/128.2 | 97.4 | 207.4 | bin | 64.6/66.8/67.0 | 5 |

</details>

_Generated 2026-12-30T12:21:19Z on Linux x86_64 (7.0.0-1024-azure), load 1.1 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
