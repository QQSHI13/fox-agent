![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **70 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 15.5/19.6/23.0 | 47.8 | 97.1 | bin | 4.6/5.4/6.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 55.7/57.0/64.0 | 119.8 | 326.5 | bin | 5.7/7.2/7.3 | 5 |
| codex | codex-cli 0.180.0 | 31.2/32.0/33.2 | 119.6 | 436.4 | pkg | 28.7/30.0/33.2 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 10.7/11.6/29.4 | 42.9 | 170.5 | bin | 8.7/9.5/9.9 | 5 |
| pi | 1.12.0 | 224.5/226.7/228.1 | 125.7 | 125.1 | pkg | 168.4/172.9/173.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.2, Pi 1.11.0, linux-x64, JIT off | 14.6/15.4/20.1 | 50.5 | 162.4 | bin | 4.2/5.2/7.2 | 5 |
| gemini cli | 0.74.1 | 1159.0/1163.7/1168.3 | 157.5 | 126.1 | pkg | 1080.1/1088.8/1089.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 394.3/402.2/578.3 | 377.8 | 258.3 | pkg | 96.8/100.5/103.0 | 5 |
| crush | crush version v1.2.1 | 139.1/142.6/374.0 | 156.2 | 152.4 | pkg | 97.5/100.2/105.7 | 5 |
| aider | aider 0.86.2 | 469.3/472.4/475.9 | 68.6 | 643.7 | pkg | 530.3/537.2/538.2 | 5 |
| amp | 0.0.1798243262-g8aed29 (released 2026-12-26T00:01:02.000Z, 2 | 180.8/183.7/190.2 | 153.5 | 158.8 | bin | 173.8/182.6/191.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 386.0/527.1/531.3 | 3.5 | 527.8 | pkg | 408.6/409.6/421.0 | 5 |
| qwen code | 0.31.1 | 359.1/360.3/594.3 | 265.1 | 315.5 | pkg | 25.3/27.5/30.1 | 5 |
| codebuff | 1.0.689 | 210.6/214.3/218.5 | 138.9 | 139.4 | bin | 215.1/221.8/229.5 | 5 |
| kilo code | 7.11.3 | 2161.2/2223.2/2346.0 | 1018.6 | 757.8 | pkg | 661.7/668.2/674.5 | 5 |
| droid | 1.42.0 | 190.4/191.5/196.5 | 238.3 | 183.8 | bin | 191.6/196.0/206.1 | 5 |
| kimi code | 2.11.0 | 1126.3/1152.5/1350.7 | 411.3 | 192.5 | bin | 461.9/505.7/507.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 32.2/45.1/55.9 | 80.9 | 281.1 | bin | 4.6/5.5/5.8 | 5 |
| cline | 3.0.77 | 590.6/599.0/606.4 | 219.5 | 344.1 | pkg | 694.8/708.8/708.9 | 5 |
| continue | 1.5.47 | 1068.2/1093.1/1096.9 | 316.6 | 82.7 | pkg | 799.4/810.3/825.7 | 5 |
| iflow cli | 0.5.19 | 888.3/903.0/915.6 | 346.5 | 181.2 | pkg | 837.7/859.3/859.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 99.3/120.3/127.9 | 97.8 | 207.4 | bin | 54.7/57.7/60.4 | 5 |

</details>

_Generated 2026-12-26T02:07:47Z on Linux x86_64 (7.0.0-1021-aws), load 0.64 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
