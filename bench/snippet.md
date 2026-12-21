![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **75 ms**, peak RSS **49 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 16.2/18.3/20.7 | 49.7 | 169.4 | bin | 4.6/5.9/5.9 | 5 |
| claude code | 2.1.353 (Claude Code) | 54.7/55.8/77.9 | 118.7 | 324.4 | bin | 8.9/9.3/9.4 | 5 |
| codex | codex-cli 0.179.0 | 30.9/33.8/46.7 | 116.5 | 432.9 | pkg | 28.5/29.8/31.8 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 12.5/13.3/97.4 | 41.6 | 170.5 | bin | 11.1/11.3/11.4 | 5 |
| pi | 1.10.0 | 190.2/202.0/252.3 | 124.6 | 124.5 | pkg | 143.1/151.1/161.1 | 5 |
| pi-bolt | Pi-Bolt 1.5.0, Pi 1.10.0, linux-x64, JIT off | 21.1/22.8/24.4 | 66.4 | 247.0 | bin | 6.6/7.2/8.0 | 5 |
| gemini cli | 0.74.1 | 1036.0/1054.4/1136.2 | 154.3 | 126.1 | pkg | 924.2/968.7/987.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 370.3/375.6/515.6 | 380.8 | 258.3 | pkg | 92.1/97.2/101.0 | 5 |
| crush | crush version v1.1.0 | 131.3/135.3/540.6 | 155.2 | 147.9 | pkg | 94.9/97.4/97.7 | 5 |
| aider | aider 0.86.2 | 406.3/431.0/474.2 | 68.4 | 643.7 | pkg | 453.7/469.4/475.3 | 5 |
| amp | 0.0.1797840046-g9130e3 (released 2026-12-21T08:00:46.000Z, 2 | 174.4/179.2/206.5 | 153.0 | 158.4 | bin | 170.3/179.9/187.1 | 5 |
| cursor-agent | 2026.12.15-99da7c2 | 370.4/470.1/506.0 | 3.4 | 517.2 | pkg | 390.9/395.2/407.9 | 5 |
| qwen code | 0.30.9 | 337.6/345.2/546.5 | 273.3 | 292.4 | pkg | 29.5/30.4/30.4 | 5 |
| codebuff | 1.0.689 | 199.9/210.0/216.6 | 139.7 | 139.4 | bin | 217.3/228.2/233.0 | 5 |
| kilo code | 7.10.0 | 2034.6/2067.0/2287.1 | 985.0 | 753.3 | pkg | 614.8/685.2/725.8 | 5 |
| droid | 1.38.0 | 180.5/189.2/207.3 | 230.8 | 180.4 | bin | 182.6/189.6/193.8 | 5 |
| kimi code | 2.10.1 | 1218.8/1233.0/1356.5 | 411.1 | 195.8 | bin | 455.4/488.7/505.5 | 5 |
| devin | devin 3000.17.27 (42de450d5a72) | 31.2/49.5/51.5 | 79.7 | 263.5 | bin | 6.8/7.1/8.2 | 5 |
| cline | 3.0.77 | 568.3/584.6/603.2 | 221.9 | 343.5 | pkg | 675.7/736.6/785.0 | 5 |
| continue | 1.5.47 | 1019.1/1055.2/1113.8 | 315.5 | 82.7 | pkg | 806.4/850.6/891.5 | 5 |
| iflow cli | 0.5.19 | 895.4/919.9/1022.3 | 345.7 | 181.2 | pkg | 852.5/861.4/867.8 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 103.6/120.4/131.7 | 97.6 | 207.4 | bin | 61.1/65.8/66.3 | 5 |

</details>

_Generated 2026-12-21T10:43:35Z on Linux x86_64 (7.0.0-1024-azure), load 1.05 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
