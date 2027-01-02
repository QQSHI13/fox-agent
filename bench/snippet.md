![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **59 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 16.7/17.7/25.0 | 48.7 | 98.6 | bin | 6.5/6.8/7.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 58.7/61.2/69.1 | 119.8 | 326.5 | bin | 9.8/10.3/10.6 | 5 |
| codex | codex-cli 0.180.0 | 31.2/32.7/33.9 | 119.9 | 436.4 | pkg | 32.6/34.2/34.9 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 11.5/68.9/123.0 | 36.6 | 164.1 | bin | 11.4/11.5/11.6 | 5 |
| pi | 1.12.0 | 193.4/197.1/202.2 | 126.2 | 125.5 | pkg | 154.0/159.1/161.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 15.9/16.6/19.3 | 50.7 | 162.5 | bin | 5.9/7.7/8.2 | 5 |
| gemini cli | 0.74.1 | 1045.3/1063.4/1072.7 | 155.1 | 126.1 | pkg | 983.8/992.8/999.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 366.3/388.4/534.4 | 384.1 | 258.3 | pkg | 90.0/90.9/91.4 | 5 |
| crush | crush version v1.2.1 | 132.2/133.7/357.8 | 155.0 | 152.4 | pkg | 94.5/95.7/96.5 | 5 |
| aider | aider 0.86.2 | 435.6/447.2/530.4 | 68.4 | 643.7 | pkg | 553.0/564.9/618.7 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 3 | 175.4/178.2/187.8 | 154.4 | 158.9 | bin | 187.0/189.4/193.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 302.3/461.2/501.3 | 3.0 | 528.6 | pkg | 319.9/326.7/331.5 | 5 |
| qwen code | 0.36.0 | 303.3/318.6/509.6 | 247.8 | 287.9 | pkg | 27.8/29.1/31.8 | 5 |
| codebuff | 1.0.689 | 179.2/183.5/195.1 | 139.6 | 139.4 | bin | 191.7/200.2/203.6 | 5 |
| kilo code | 7.11.5 | 1863.6/1886.5/1957.0 | 999.1 | 759.6 | pkg | 540.2/556.7/562.2 | 5 |
| droid | 1.44.1 | 155.5/163.7/164.4 | 240.4 | 183.7 | bin | 160.2/168.7/187.8 | 5 |
| kimi code | 2.12.0 | 62.7/67.0/69.3 | 322.5 | 207.0 | bin | 198.8/202.1/213.0 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 25.4/40.4/41.5 | 80.8 | 281.1 | bin | 6.1/7.3/9.2 | 5 |
| cline | 3.0.77 | 517.6/520.9/632.9 | 221.9 | 344.5 | pkg | 648.8/671.3/703.0 | 5 |
| continue | 1.5.47 | 921.9/951.9/979.3 | 316.1 | 82.7 | pkg | 703.1/714.8/736.4 | 5 |
| iflow cli | 0.5.19 | 808.8/815.5/835.4 | 345.0 | 181.0 | pkg | 768.5/773.1/811.7 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 85.9/97.7/102.1 | 97.6 | 207.4 | bin | 53.5/55.0/55.0 | 5 |

</details>

_Generated 2027-01-02T00:40:55Z on Linux x86_64 (7.0.0-1024-azure), load 0.64 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
