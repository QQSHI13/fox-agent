![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **67 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 20.2/22.1/23.7 | 48.4 | 98.3 | bin | 5.9/8.0/9.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 64.1/64.7/74.8 | 120.0 | 326.5 | bin | 8.9/10.0/10.7 | 5 |
| codex | codex-cli 0.180.0 | 36.8/37.4/39.3 | 134.6 | 436.4 | pkg | 33.3/36.2/37.4 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.8/92.3/124.4 | 40.8 | 159.8 | bin | 11.6/12.1/12.5 | 5 |
| pi | 1.12.0 | 240.5/243.7/249.7 | 124.8 | 125.4 | pkg | 189.6/191.6/191.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 16.7/18.4/20.6 | 50.3 | 162.5 | bin | 7.2/8.3/9.4 | 5 |
| gemini cli | 0.74.1 | 1271.0/1285.4/1293.9 | 156.8 | 126.1 | pkg | 1212.7/1227.5/1228.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 435.0/442.8/616.2 | 380.4 | 258.3 | pkg | 105.3/105.9/107.9 | 5 |
| crush | crush version v1.2.1 | 156.7/159.1/928.0 | 160.1 | 152.4 | pkg | 114.7/116.9/117.2 | 5 |
| aider | aider 0.86.2 | 536.6/537.7/548.0 | 68.4 | 643.7 | pkg | 595.0/613.5/615.3 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 4 | 202.4/203.9/211.6 | 153.3 | 158.8 | bin | 201.3/213.4/217.4 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 381.9/598.1/605.6 | 2.3 | 528.6 | pkg | 409.8/412.0/419.3 | 5 |
| qwen code | 0.35.0 | 434.0/445.5/673.5 | 258.0 | 286.4 | pkg | 31.2/31.6/35.0 | 5 |
| codebuff | 1.0.689 | 220.6/224.3/228.4 | 139.2 | 139.4 | bin | 229.7/231.6/235.6 | 5 |
| kilo code | 7.11.3 | 2271.8/2337.2/2538.1 | 1014.3 | 757.8 | pkg | 664.6/676.7/677.1 | 5 |
| droid | 1.42.0 | 191.1/203.7/227.3 | 239.8 | 183.8 | bin | 200.9/204.5/221.8 | 5 |
| kimi code | 2.12.0 | 76.6/80.7/85.1 | 323.6 | 207.0 | bin | 249.6/251.5/254.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.9/49.2/53.2 | 80.9 | 281.1 | bin | 6.5/7.0/7.4 | 5 |
| cline | 3.0.77 | 622.7/633.2/636.2 | 220.3 | 344.4 | pkg | 741.4/754.5/787.6 | 5 |
| continue | 1.5.47 | 1186.1/1206.8/1271.4 | 311.3 | 82.7 | pkg | 901.7/912.9/939.9 | 5 |
| iflow cli | 0.5.19 | 1019.1/1028.4/1047.5 | 346.4 | 181.0 | pkg | 980.2/982.3/984.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 107.7/127.0/131.4 | 97.6 | 207.4 | bin | 66.8/68.8/71.5 | 5 |

</details>

_Generated 2026-12-30T12:13:05Z on Linux x86_64 (7.0.0-1024-azure), load 0.75 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
