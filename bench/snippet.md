![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **183 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 20.4/23.4/494.6 | 48.6 | 98.3 | bin | 8.1/9.7/10.9 | 5 |
| claude code | 2.1.358 (Claude Code) | 65.7/68.5/78.7 | 120.1 | 326.5 | bin | 10.1/10.9/11.2 | 5 |
| codex | codex-cli 0.180.0 | 37.0/37.2/48.1 | 135.8 | 436.4 | pkg | 35.6/42.8/57.5 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.6/12.9/13.5 | 40.3 | 159.8 | bin | 12.3/12.5/12.8 | 5 |
| pi | 1.12.0 | 241.4/250.6/263.0 | 123.7 | 125.4 | pkg | 185.2/188.7/190.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 16.9/18.0/23.2 | 50.1 | 162.5 | bin | 8.9/9.4/10.0 | 5 |
| gemini cli | 0.74.1 | 1292.9/1299.8/1301.2 | 157.9 | 126.1 | pkg | 1217.6/1259.3/1270.2 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 444.8/449.4/624.6 | 383.6 | 258.3 | pkg | 106.3/108.0/108.1 | 5 |
| crush | crush version v1.2.1 | 157.2/160.5/442.9 | 158.1 | 152.4 | pkg | 118.4/121.6/124.3 | 5 |
| aider | aider 0.86.2 | 543.4/549.3/594.9 | 68.6 | 643.7 | pkg | 605.6/613.4/620.6 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 1 | 203.8/209.0/209.2 | 153.7 | 158.8 | bin | 198.9/200.2/208.0 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 386.3/597.3/601.9 | 2.3 | 528.6 | pkg | 388.8/417.2/418.9 | 5 |
| qwen code | 0.35.0 | 442.3/459.7/697.0 | 256.0 | 286.4 | pkg | 31.6/33.0/33.3 | 5 |
| codebuff | 1.0.689 | 225.2/230.0/241.1 | 138.8 | 139.4 | bin | 240.6/249.6/253.4 | 5 |
| kilo code | 7.11.3 | 2317.8/2373.1/2416.5 | 1002.8 | 757.8 | pkg | 688.8/722.9/750.5 | 5 |
| droid | 1.42.0 | 191.1/197.9/219.6 | 238.9 | 183.8 | bin | 198.0/208.9/213.9 | 5 |
| kimi code | 2.12.0 | 78.1/79.5/80.4 | 309.9 | 207.0 | bin | 250.9/253.1/255.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.4/54.6/59.2 | 80.7 | 281.1 | bin | 5.3/6.7/7.1 | 5 |
| cline | 3.0.77 | 628.6/638.2/644.6 | 221.2 | 344.4 | pkg | 734.3/771.1/784.6 | 5 |
| continue | 1.5.47 | 1230.3/1266.6/1303.6 | 316.7 | 82.7 | pkg | 907.4/929.5/930.6 | 5 |
| iflow cli | 0.5.19 | 1026.7/1035.8/1041.3 | 347.0 | 181.0 | pkg | 965.9/984.8/987.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 108.3/145.6/170.0 | 97.6 | 207.4 | bin | 66.1/67.6/68.4 | 5 |

</details>

_Generated 2026-12-30T13:49:16Z on Linux x86_64 (7.0.0-1024-azure), load 1.04 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
