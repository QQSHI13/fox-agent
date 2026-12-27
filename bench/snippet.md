![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **66 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.1/18.3/206.4 | 48.3 | 98.2 | bin | 4.8/7.1/8.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 55.9/56.6/68.1 | 119.8 | 326.5 | bin | 6.2/6.6/7.9 | 5 |
| codex | codex-cli 0.180.0 | 31.2/33.9/35.0 | 120.8 | 436.4 | pkg | 29.6/29.9/31.5 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 10.0/10.0/10.3 | 40.7 | 159.8 | bin | 8.3/8.9/9.7 | 5 |
| pi | 1.12.0 | 226.0/230.0/231.9 | 124.8 | 125.1 | pkg | 171.2/172.7/175.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 15.0/15.7/16.8 | 50.7 | 162.4 | bin | 4.0/5.5/6.1 | 5 |
| gemini cli | 0.74.1 | 1153.3/1165.0/1173.3 | 157.4 | 126.1 | pkg | 1085.6/1086.2/1100.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 379.8/402.9/600.2 | 378.4 | 258.3 | pkg | 95.4/97.1/101.7 | 5 |
| crush | crush version v1.2.1 | 144.4/149.2/370.1 | 156.5 | 152.4 | pkg | 99.3/102.7/109.7 | 5 |
| aider | aider 0.86.2 | 463.2/467.3/471.0 | 68.7 | 643.7 | pkg | 530.3/533.0/536.4 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 3 | 180.4/187.0/216.6 | 153.9 | 158.8 | bin | 168.2/179.7/181.0 | 5 |
| cursor-agent | 2026.12.23-045d656 | 382.3/518.0/531.0 | 3.5 | 527.8 | pkg | 404.6/412.0/416.0 | 5 |
| qwen code | 0.32.0 | 353.0/363.2/618.0 | 266.4 | 318.2 | pkg | 26.5/28.4/29.1 | 5 |
| codebuff | 1.0.689 | 211.5/216.4/231.3 | 139.4 | 139.4 | bin | 212.7/220.9/223.4 | 5 |
| kilo code | 7.11.3 | 2158.8/2200.4/2226.8 | 1027.1 | 757.8 | pkg | 660.5/671.4/674.1 | 5 |
| droid | 1.42.0 | 180.8/190.7/203.4 | 239.1 | 183.8 | bin | 193.0/194.1/196.3 | 5 |
| kimi code | 2.11.0 | 1131.7/1161.7/1341.6 | 393.2 | 192.5 | bin | 462.2/469.5/470.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 28.7/46.6/56.4 | 80.6 | 281.1 | bin | 4.0/5.9/6.2 | 5 |
| cline | 3.0.77 | 582.0/592.6/600.2 | 220.1 | 344.1 | pkg | 691.5/699.0/700.0 | 5 |
| continue | 1.5.47 | 1076.0/1079.7/1096.3 | 310.6 | 82.7 | pkg | 796.7/803.9/807.3 | 5 |
| iflow cli | 0.5.19 | 914.4/926.7/941.6 | 347.4 | 181.2 | pkg | 853.1/859.1/863.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 100.3/118.0/125.9 | 97.5 | 207.4 | bin | 58.7/60.9/60.9 | 5 |

</details>

_Generated 2026-12-27T03:50:28Z on Linux x86_64 (7.0.0-1021-aws), load 0.75 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
