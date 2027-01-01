![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **60 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 17.2/17.6/25.8 | 48.3 | 98.5 | bin | 5.1/6.3/6.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 56.6/57.1/64.0 | 120.1 | 326.5 | bin | 5.2/6.5/7.3 | 5 |
| codex | codex-cli 0.180.0 | 32.1/35.3/37.0 | 119.8 | 436.4 | pkg | 29.0/30.5/31.1 | 5 |
| jcode | jcode v1.12.1 (dd8b1f5cb) | 9.7/10.5/10.7 | 41.1 | 163.4 | bin | 8.1/9.1/9.3 | 5 |
| pi | 1.12.0 | 218.1/225.0/228.4 | 124.7 | 125.5 | pkg | 166.8/169.1/172.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.0/15.4/18.2 | 50.1 | 162.5 | bin | 4.4/5.5/6.1 | 5 |
| gemini cli | 0.74.1 | 1158.3/1164.1/1178.2 | 155.4 | 126.1 | pkg | 1066.1/1079.7/1086.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 400.2/404.4/562.2 | 378.9 | 258.3 | pkg | 94.9/96.8/98.0 | 5 |
| crush | crush version v1.2.1 | 141.6/143.3/292.9 | 157.3 | 152.4 | pkg | 99.1/101.7/105.0 | 5 |
| aider | aider 0.86.2 | 470.7/471.5/476.3 | 68.6 | 643.7 | pkg | 537.0/538.8/544.6 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 7 | 182.5/195.7/203.1 | 154.2 | 158.9 | bin | 174.5/189.6/192.7 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 345.1/531.4/549.3 | 4.2 | 528.6 | pkg | 356.3/367.4/375.1 | 5 |
| qwen code | 0.36.0 | 360.8/377.6/604.1 | 249.4 | 287.9 | pkg | 27.8/28.7/28.8 | 5 |
| codebuff | 1.0.689 | 212.0/218.8/227.1 | 139.0 | 139.4 | bin | 219.5/222.7/224.9 | 5 |
| kilo code | 7.11.3 | 2208.5/2262.5/2289.8 | 1021.1 | 757.8 | pkg | 670.9/676.2/679.6 | 5 |
| droid | 1.44.1 | 185.6/192.3/199.7 | 238.3 | 183.7 | bin | 200.0/204.0/210.5 | 5 |
| kimi code | 2.12.0 | 71.8/75.1/79.2 | 323.6 | 207.0 | bin | 227.9/233.2/246.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 23.8/47.9/51.1 | 81.1 | 281.1 | bin | 3.9/4.7/6.5 | 5 |
| cline | 3.0.77 | 602.4/604.0/607.6 | 222.1 | 344.5 | pkg | 654.9/665.2/677.0 | 5 |
| continue | 1.5.47 | 966.5/971.5/973.4 | 316.7 | 82.7 | pkg | 815.3/824.6/832.3 | 5 |
| iflow cli | 0.5.19 | 935.9/937.2/962.2 | 346.0 | 181.0 | pkg | 868.0/875.1/876.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 101.5/118.5/120.0 | 97.6 | 207.4 | bin | 59.4/59.8/61.7 | 5 |

</details>

_Generated 2027-01-01T07:53:21Z on Linux x86_64 (7.0.0-1021-aws), load 0.75 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
