![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **65 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 15.9/16.5/21.6 | 49.0 | 98.6 | bin | 6.5/8.1/8.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 57.3/61.5/228.3 | 119.8 | 326.5 | bin | 8.6/9.6/10.0 | 5 |
| codex | codex-cli 0.180.0 | 32.6/33.3/37.1 | 120.3 | 436.4 | pkg | 31.1/32.3/35.1 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 11.5/11.9/12.9 | 41.1 | 164.1 | bin | 10.1/10.6/11.1 | 5 |
| pi | 1.12.0 | 187.3/189.4/194.0 | 126.5 | 125.5 | pkg | 148.8/153.3/154.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 15.9/16.2/17.3 | 50.3 | 162.5 | bin | 6.1/7.3/8.1 | 5 |
| gemini cli | 0.74.1 | 994.2/1029.0/1050.3 | 154.3 | 126.1 | pkg | 964.1/1014.0/1053.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 359.6/366.8/516.1 | 383.5 | 258.3 | pkg | 91.6/92.2/92.7 | 5 |
| crush | crush version v1.2.1 | 135.0/139.8/575.4 | 157.6 | 152.4 | pkg | 96.5/101.7/103.4 | 5 |
| aider | aider 0.86.2 | 393.0/402.7/411.7 | 68.5 | 643.7 | pkg | 459.6/483.5/485.5 | 5 |
| amp | 0.0.1798862442-gad6b5a (released 2027-01-02T04:00:42.000Z, 2 | 179.8/182.6/191.7 | 153.2 | 158.9 | bin | 163.8/172.0/183.7 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 323.3/486.6/493.6 | 2.9 | 528.6 | pkg | 330.1/356.7/368.8 | 5 |
| qwen code | 0.36.1 | 323.3/337.6/533.7 | 248.9 | 288.8 | pkg | 31.8/32.5/33.9 | 5 |
| codebuff | 1.0.689 | 197.2/199.1/200.9 | 139.6 | 139.4 | bin | 204.0/210.7/216.8 | 5 |
| kilo code | 7.11.5 | 1888.8/1908.0/2109.1 | 1014.9 | 759.6 | pkg | 580.2/633.4/641.6 | 5 |
| droid | 1.44.1 | 170.2/184.6/207.6 | 240.5 | 183.7 | bin | 170.9/186.8/188.8 | 5 |
| kimi code | 2.12.0 | 63.8/70.6/76.2 | 323.6 | 207.0 | bin | 207.1/213.1/215.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 25.6/43.6/51.0 | 81.0 | 281.1 | bin | 4.4/5.8/6.7 | 5 |
| cline | 3.0.77 | 512.0/535.9/586.9 | 221.5 | 344.5 | pkg | 594.2/636.1/653.8 | 5 |
| continue | 1.5.47 | 1008.7/1080.8/1124.5 | 315.9 | 82.7 | pkg | 741.8/767.2/773.0 | 5 |
| iflow cli | 0.5.19 | 817.7/843.6/873.2 | 348.0 | 181.0 | pkg | 768.0/781.5/802.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 88.9/107.1/112.1 | 97.7 | 207.4 | bin | 56.0/57.8/58.6 | 5 |

</details>

_Generated 2027-01-02T06:04:48Z on Linux x86_64 (7.0.0-1024-azure), load 0.86 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
