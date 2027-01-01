![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **65 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 19.6/23.2/30.4 | 48.8 | 98.5 | bin | 7.0/7.1/7.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 63.7/63.9/75.1 | 119.8 | 326.5 | bin | 8.6/9.3/9.5 | 5 |
| codex | codex-cli 0.180.0 | 35.7/36.9/38.0 | 119.6 | 436.4 | pkg | 34.2/34.8/35.6 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 12.4/13.2/14.7 | 40.9 | 164.1 | bin | 11.8/12.3/12.5 | 5 |
| pi | 1.12.0 | 238.5/246.4/249.0 | 128.3 | 125.5 | pkg | 188.3/190.5/193.5 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 17.0/17.5/20.0 | 50.2 | 162.5 | bin | 6.1/7.6/7.7 | 5 |
| gemini cli | 0.74.1 | 1279.4/1292.1/1344.5 | 157.9 | 126.1 | pkg | 1197.5/1210.9/1212.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 426.7/431.9/618.4 | 383.2 | 258.3 | pkg | 105.0/107.7/114.1 | 5 |
| crush | crush version v1.2.1 | 158.3/164.3/848.3 | 162.0 | 152.4 | pkg | 119.5/123.8/124.5 | 5 |
| aider | aider 0.86.2 | 538.4/544.4/559.6 | 68.4 | 643.7 | pkg | 594.7/600.5/618.8 | 5 |
| amp | 0.0.1798833632-g0d2a81 (released 2027-01-01T20:00:32.000Z, 3 | 205.1/208.0/218.2 | 153.8 | 158.9 | bin | 202.9/208.4/219.3 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 376.1/593.1/610.6 | 3.2 | 528.6 | pkg | 390.7/411.6/417.3 | 5 |
| qwen code | 0.36.0 | 411.5/417.0/658.2 | 247.4 | 287.9 | pkg | 31.5/33.0/33.1 | 5 |
| codebuff | 1.0.689 | 220.0/224.6/231.6 | 139.9 | 139.4 | bin | 230.2/231.0/237.5 | 5 |
| kilo code | 7.11.5 | 2238.9/2259.6/2408.7 | 1034.3 | 759.6 | pkg | 656.8/661.3/674.4 | 5 |
| droid | 1.44.1 | 190.4/195.5/199.6 | 238.4 | 183.7 | bin | 197.6/206.1/211.1 | 5 |
| kimi code | 2.12.0 | 74.9/76.3/79.0 | 300.1 | 207.0 | bin | 244.6/248.8/249.6 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 28.1/51.4/56.9 | 80.7 | 281.1 | bin | 5.3/6.4/7.8 | 5 |
| cline | 3.0.77 | 617.0/619.1/626.3 | 221.8 | 344.5 | pkg | 721.7/750.3/769.7 | 5 |
| continue | 1.5.47 | 1211.1/1236.0/1277.9 | 311.2 | 82.7 | pkg | 888.9/900.1/918.2 | 5 |
| iflow cli | 0.5.19 | 1029.1/1031.1/1046.1 | 347.1 | 181.0 | pkg | 952.8/969.4/977.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 103.6/119.2/123.4 | 97.8 | 207.4 | bin | 63.5/65.0/65.6 | 5 |

</details>

_Generated 2027-01-01T23:12:38Z on Linux x86_64 (7.0.0-1024-azure), load 1.16 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
