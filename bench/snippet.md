![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **77 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 16.6/18.7/20.7 | 49.7 | 169.3 | bin | 5.1/6.0/6.4 | 5 |
| claude code | 2.1.353 (Claude Code) | 56.1/60.2/64.3 | 119.1 | 324.4 | bin | 7.8/9.0/9.1 | 5 |
| codex | codex-cli 0.179.0 | 32.3/34.9/35.4 | 116.7 | 432.9 | pkg | 31.1/34.5/35.0 | 5 |
| jcode | jcode v1.11.7 (632b29e76) | 12.7/13.6/28.5 | 42.4 | 170.5 | bin | 11.0/11.1/11.4 | 5 |
| pi | 1.10.0 | 183.3/186.6/222.8 | 121.0 | 124.5 | pkg | 144.6/146.6/147.9 | 5 |
| pi-bolt | Pi-Bolt 1.5.0, Pi 1.10.0, linux-x64, JIT off | 19.8/23.3/24.5 | 66.6 | 247.0 | bin | 6.6/8.1/8.5 | 5 |
| gemini cli | 0.74.1 | 1028.5/1040.7/1086.1 | 154.4 | 126.1 | pkg | 955.9/977.9/995.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 353.3/368.8/525.2 | 379.2 | 258.3 | pkg | 89.4/90.7/135.4 | 5 |
| crush | crush version v1.1.0 | 131.1/134.3/436.3 | 159.2 | 147.9 | pkg | 94.1/100.5/100.9 | 5 |
| aider | aider 0.86.2 | 418.0/431.7/454.2 | 68.4 | 643.7 | pkg | 507.1/530.6/542.2 | 5 |
| amp | 0.0.1797840046-g9130e3 (released 2026-12-21T08:00:46.000Z, 1 | 175.6/176.9/186.7 | 152.3 | 158.4 | bin | 170.7/179.6/185.0 | 5 |
| cursor-agent | 2026.12.15-99da7c2 | 337.4/460.3/482.3 | 3.3 | 517.2 | pkg | 348.6/368.7/373.0 | 5 |
| qwen code | 0.30.9 | 314.7/332.1/834.1 | 268.1 | 292.4 | pkg | 26.3/27.2/27.6 | 5 |
| codebuff | 1.0.689 | 187.9/189.4/203.5 | 139.4 | 139.4 | bin | 204.8/210.0/219.2 | 5 |
| kilo code | 7.10.0 | 1805.6/1896.7/2025.0 | 1030.3 | 753.3 | pkg | 565.0/582.8/591.9 | 5 |
| droid | 1.38.0 | 165.2/181.5/188.6 | 231.8 | 180.4 | bin | 184.0/188.3/194.8 | 5 |
| kimi code | 2.10.1 | 1171.8/1238.0/1258.2 | 411.7 | 195.8 | bin | 433.5/447.1/481.1 | 5 |
| devin | devin 3000.17.27 (42de450d5a72) | 31.7/44.8/46.4 | 80.1 | 263.5 | bin | 6.0/8.0/8.3 | 5 |
| cline | 3.0.77 | 556.5/565.7/580.8 | 221.7 | 343.5 | pkg | 689.5/788.1/818.7 | 5 |
| continue | 1.5.47 | 990.6/1036.9/1100.9 | 310.4 | 82.7 | pkg | 816.9/837.7/842.7 | 5 |
| iflow cli | 0.5.19 | 881.4/935.5/951.6 | 345.1 | 181.2 | pkg | 842.4/855.1/886.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 103.4/108.0/125.2 | 97.7 | 207.4 | bin | 62.2/63.5/66.4 | 5 |

</details>

_Generated 2026-12-21T09:50:59Z on Linux x86_64 (7.0.0-1024-azure), load 0.74 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
