![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **37 ms**, peak RSS **72 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.9/19.0/25.6 | 59.4 | 117.3 | bin | 6.7/7.7/10.0 | 5 |
| claude code | 2.1.347 (Claude Code) | 56.9/58.0/90.6 | 114.6 | 313.0 | bin | 8.0/8.5/8.7 | 5 |
| codex | codex-cli 0.177.4 | 33.3/34.5/38.1 | 114.3 | 419.5 | pkg | 29.6/31.2/32.1 | 5 |
| jcode | jcode v1.8.0 (0bc5e062b) | 13.4/13.6/14.3 | 39.8 | 165.1 | bin | 11.5/11.9/12.1 | 5 |
| pi | 1.10.0 | 198.8/202.2/207.3 | 121.8 | 126.4 | pkg | 151.9/157.8/157.8 | 5 |
| pi-bolt | 1.10.0 (Pi-Bolt 1.4.9, linux-x64, JIT off) | 23.0/24.3/25.5 | 72.4 | 250.4 | bin | 7.3/8.5/9.5 | 5 |
| gemini cli | 0.73.0 | 1047.1/1074.7/1128.7 | 150.6 | 102.7 | pkg | 984.8/1002.3/1021.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.126. | 371.1/392.5/563.6 | 386.2 | 249.8 | pkg | 95.3/98.2/99.0 | 5 |
| crush | crush version v1.0.0 | 130.8/137.3/574.3 | 159.7 | 147.5 | pkg | 99.3/105.1/106.0 | 5 |
| aider | aider 0.86.2 | 438.1/446.4/462.1 | 68.4 | 643.7 | pkg | 494.4/510.8/528.3 | 5 |
| amp | 0.0.1797292858-g09cb5e (released 2026-12-15T00:00:58.000Z, 1 | 172.5/185.1/200.8 | 152.9 | 157.9 | bin | 179.6/188.0/190.3 | 5 |
| cursor-agent | 2026.12.14-b001b4d | 345.7/491.9/503.2 | 3.4 | 516.6 | pkg | 374.2/379.2/386.2 | 5 |
| qwen code | 0.30.0 | 335.6/340.9/545.3 | 257.3 | 284.8 | pkg | 33.7/35.4/35.8 | 5 |
| codebuff | 1.0.689 | 184.8/187.9/197.8 | 136.3 | 139.4 | bin | 204.6/211.9/218.4 | 5 |
| kilo code | 7.8.40 | 1444.2/1487.7/1561.0 | 892.8 | 733.3 | pkg | 542.4/547.9/551.9 | 5 |
| droid | 1.33.0 | 94.0/100.4/103.6 | 287.1 | 393.7 | bin | 96.2/99.1/100.9 | 5 |
| kimi code | 2.10.0 | 1082.6/1157.1/1323.9 | 409.8 | 195.2 | bin | 406.2/429.5/449.8 | 5 |
| devin | devin 3000.17.20 (5f23852263c1) | 24.6/41.1/48.6 | 79.5 | 263.4 | bin | 5.8/6.0/6.1 | 5 |
| cline | 3.0.76 | 834.4/903.2/953.3 | 256.6 | 345.2 | pkg | 570.9/591.4/606.9 | 5 |
| continue | 1.5.47 | 1000.0/1037.2/1068.4 | 312.0 | 82.7 | pkg | 720.8/736.3/767.0 | 5 |
| iflow cli | 0.5.19 | 827.1/841.2/846.8 | 339.7 | 180.5 | pkg | 756.6/767.5/817.8 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 88.5/102.5/106.0 | 97.9 | 207.4 | bin | 52.7/54.2/55.8 | 5 |

</details>

_Generated 2026-12-15T01:22:46Z on Linux x86_64 (7.0.0-1020-azure), load 1.12 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
