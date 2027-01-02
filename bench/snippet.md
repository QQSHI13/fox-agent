![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **70 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 17.0/18.6/21.5 | 48.6 | 98.6 | bin | 4.8/6.6/6.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 54.8/56.4/63.5 | 119.9 | 326.5 | bin | 5.7/7.4/8.1 | 5 |
| codex | codex-cli 0.180.0 | 31.5/32.2/33.6 | 120.3 | 436.4 | pkg | 26.2/27.7/30.4 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 9.2/10.4/21.9 | 41.2 | 164.1 | bin | 8.0/8.8/9.3 | 5 |
| pi | 1.12.0 | 217.2/222.7/227.0 | 125.4 | 125.5 | pkg | 165.1/168.9/171.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.2/14.7/16.0 | 50.1 | 162.5 | bin | 4.2/5.3/5.4 | 5 |
| gemini cli | 0.74.1 | 1141.0/1143.5/1156.8 | 155.1 | 126.1 | pkg | 1055.3/1066.9/1069.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 393.2/433.6/562.6 | 378.2 | 258.3 | pkg | 98.4/99.0/99.5 | 5 |
| crush | crush version v1.2.1 | 139.7/140.4/422.9 | 156.7 | 152.4 | pkg | 97.0/99.5/101.4 | 5 |
| aider | aider 0.86.2 | 463.2/466.4/467.1 | 68.6 | 643.7 | pkg | 526.9/530.9/532.8 | 5 |
| amp | 0.0.1798862442-gad6b5a (released 2027-01-02T04:00:42.000Z, 2 | 175.4/196.7/208.1 | 153.2 | 158.9 | bin | 168.5/173.6/173.9 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 329.1/529.8/536.2 | 3.0 | 528.6 | pkg | 357.9/363.2/364.3 | 5 |
| qwen code | 0.36.1 | 361.2/373.4/601.3 | 251.3 | 288.8 | pkg | 26.2/28.9/31.0 | 5 |
| codebuff | 1.0.689 | 212.1/218.6/231.6 | 138.9 | 139.4 | bin | 223.9/225.7/231.4 | 5 |
| kilo code | 7.11.5 | 2261.1/2304.5/2398.4 | 1015.1 | 759.6 | pkg | 684.5/689.2/695.3 | 5 |
| droid | 1.44.1 | 187.9/199.6/250.0 | 239.0 | 183.7 | bin | 203.3/206.2/207.7 | 5 |
| kimi code | 2.12.0 | 73.3/74.7/77.7 | 310.8 | 207.0 | bin | 232.9/235.1/236.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 27.4/46.5/49.5 | 81.4 | 281.1 | bin | 3.8/4.9/5.1 | 5 |
| cline | 3.0.77 | 614.2/622.9/635.9 | 220.4 | 344.5 | pkg | 714.3/716.1/727.4 | 5 |
| continue | 1.5.47 | 1118.1/1121.7/1136.1 | 316.0 | 82.7 | pkg | 828.2/845.4/852.4 | 5 |
| iflow cli | 0.5.19 | 941.2/948.0/959.7 | 344.8 | 181.0 | pkg | 884.4/889.4/890.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 102.9/123.3/126.8 | 97.8 | 207.4 | bin | 59.5/60.7/61.6 | 5 |

</details>

_Generated 2027-01-02T07:01:49Z on Linux x86_64 (7.0.0-1021-aws), load 1.1 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
