![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **66 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 16.3/20.6/21.8 | 48.4 | 98.6 | bin | 4.6/5.4/5.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 50.8/51.7/62.2 | 119.7 | 326.5 | bin | 5.5/6.7/6.9 | 5 |
| codex | codex-cli 0.180.0 | 28.0/30.2/32.5 | 134.4 | 436.4 | pkg | 26.5/27.4/28.9 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 9.2/10.1/16.0 | 40.9 | 164.1 | bin | 8.4/9.0/9.0 | 5 |
| pi | 1.12.0 | 212.7/220.5/222.2 | 124.1 | 125.5 | pkg | 160.8/167.8/169.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 12.8/15.0/15.9 | 50.1 | 162.5 | bin | 5.7/6.3/7.9 | 5 |
| gemini cli | 0.74.1 | 1122.9/1129.8/1137.1 | 157.1 | 126.1 | pkg | 1048.1/1061.5/1064.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 389.1/409.7/588.3 | 379.6 | 258.3 | pkg | 91.4/94.2/94.6 | 5 |
| crush | crush version v1.2.1 | 137.7/141.9/338.9 | 156.0 | 152.4 | pkg | 94.9/96.9/96.9 | 5 |
| aider | aider 0.86.2 | 450.6/462.1/463.6 | 68.7 | 643.7 | pkg | 505.3/507.7/519.1 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 2 | 175.3/184.4/201.2 | 153.9 | 158.9 | bin | 169.7/175.6/177.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 329.6/512.7/516.8 | 3.0 | 528.6 | pkg | 348.0/354.4/358.0 | 5 |
| qwen code | 0.36.0 | 353.1/364.6/583.5 | 250.1 | 287.9 | pkg | 25.2/27.5/29.2 | 5 |
| codebuff | 1.0.689 | 206.5/213.6/217.5 | 138.8 | 139.4 | bin | 216.2/218.2/221.7 | 5 |
| kilo code | 7.11.5 | 2047.8/2107.7/2219.0 | 997.0 | 759.6 | pkg | 646.9/658.4/660.1 | 5 |
| droid | 1.44.1 | 183.5/187.8/199.3 | 237.5 | 183.7 | bin | 186.6/195.8/199.3 | 5 |
| kimi code | 2.12.0 | 69.1/71.2/73.6 | 323.8 | 207.0 | bin | 215.2/220.0/221.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 25.6/43.5/47.6 | 81.2 | 281.1 | bin | 3.4/4.5/5.3 | 5 |
| cline | 3.0.77 | 569.9/583.4/622.1 | 220.5 | 344.5 | pkg | 665.9/685.8/693.0 | 5 |
| continue | 1.5.47 | 1040.4/1045.8/1053.7 | 311.3 | 82.7 | pkg | 769.0/780.9/786.3 | 5 |
| iflow cli | 0.5.19 | 882.8/885.9/891.6 | 345.4 | 181.0 | pkg | 819.5/832.7/843.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 97.5/115.2/120.2 | 97.6 | 207.4 | bin | 53.5/53.9/57.4 | 5 |

</details>

_Generated 2027-01-02T02:53:59Z on Linux x86_64 (7.0.0-1021-aws), load 1.77 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
