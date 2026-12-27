![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **73 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.5/18.2/20.4 | 47.7 | 97.8 | bin | 5.1/5.6/7.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 56.7/57.2/63.2 | 119.8 | 326.5 | bin | 6.4/8.0/8.1 | 5 |
| codex | codex-cli 0.180.0 | 32.0/33.2/33.5 | 134.2 | 436.4 | pkg | 28.8/31.7/33.6 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 11.0/11.5/11.9 | 41.9 | 170.5 | bin | 8.9/9.7/9.9 | 5 |
| pi | 1.12.0 | 224.9/226.4/228.2 | 123.1 | 125.1 | pkg | 169.4/173.2/173.9 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 14.4/15.9/17.6 | 50.8 | 162.4 | bin | 4.2/6.0/6.3 | 5 |
| gemini cli | 0.74.1 | 1157.6/1166.0/1169.9 | 156.5 | 126.1 | pkg | 1079.3/1085.9/1095.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 401.6/412.8/597.6 | 379.3 | 258.3 | pkg | 100.8/102.6/103.4 | 5 |
| crush | crush version v1.2.1 | 141.8/144.4/402.9 | 157.2 | 152.4 | pkg | 101.6/104.1/104.6 | 5 |
| aider | aider 0.86.2 | 474.2/477.6/482.4 | 68.7 | 643.7 | pkg | 542.7/548.9/548.9 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 1 | 189.3/192.2/213.2 | 153.3 | 158.8 | bin | 186.5/194.2/195.3 | 5 |
| cursor-agent | 2026.12.23-045d656 | 400.8/540.7/550.5 | 3.6 | 527.8 | pkg | 421.5/425.7/427.2 | 5 |
| qwen code | 0.32.0 | 368.2/372.3/628.6 | 266.3 | 318.2 | pkg | 27.5/30.6/30.9 | 5 |
| codebuff | 1.0.689 | 218.2/220.3/226.3 | 139.1 | 139.4 | bin | 223.5/225.1/228.1 | 5 |
| kilo code | 7.11.3 | 2224.2/2246.1/2250.4 | 1008.9 | 757.8 | pkg | 682.2/691.5/704.6 | 5 |
| droid | 1.42.0 | 189.5/199.2/235.3 | 238.7 | 183.8 | bin | 195.3/201.5/207.0 | 5 |
| kimi code | 2.11.0 | 1162.1/1199.2/1470.5 | 411.8 | 192.5 | bin | 469.4/478.5/484.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.2/47.3/52.6 | 80.5 | 281.1 | bin | 4.4/5.8/5.8 | 5 |
| cline | 3.0.77 | 605.6/612.3/657.1 | 221.3 | 344.1 | pkg | 710.8/732.6/733.1 | 5 |
| continue | 1.5.47 | 1104.3/1106.7/1129.3 | 316.0 | 82.7 | pkg | 813.6/832.6/840.4 | 5 |
| iflow cli | 0.5.19 | 944.2/950.1/958.4 | 344.2 | 181.2 | pkg | 874.8/882.6/890.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 103.7/122.1/129.2 | 97.7 | 207.4 | bin | 60.4/62.3/63.0 | 5 |

</details>

_Generated 2026-12-27T01:40:17Z on Linux x86_64 (7.0.0-1021-aws), load 0.64 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
