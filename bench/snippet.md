![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **60 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 16.0/18.2/21.1 | 48.6 | 98.2 | bin | 5.2/6.5/6.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 53.7/54.4/241.3 | 120.3 | 326.5 | bin | 7.9/8.5/8.9 | 5 |
| codex | codex-cli 0.180.0 | 30.6/31.3/31.5 | 134.0 | 436.4 | pkg | 29.7/30.2/32.1 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 11.1/11.3/12.2 | 40.7 | 159.8 | bin | 10.3/10.6/10.9 | 5 |
| pi | 1.12.0 | 184.4/186.8/189.5 | 125.3 | 125.1 | pkg | 142.3/144.7/147.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 15.0/15.4/19.2 | 50.7 | 162.4 | bin | 5.9/6.3/7.4 | 5 |
| gemini cli | 0.74.1 | 984.1/988.5/990.0 | 154.7 | 126.1 | pkg | 913.6/922.6/929.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 347.2/359.2/507.0 | 381.1 | 258.3 | pkg | 87.0/87.3/87.3 | 5 |
| crush | crush version v1.2.1 | 126.5/130.6/417.9 | 162.7 | 152.4 | pkg | 90.6/91.4/91.5 | 5 |
| aider | aider 0.86.2 | 390.4/400.4/403.0 | 68.5 | 643.7 | pkg | 449.7/455.5/460.3 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 3 | 159.1/163.8/177.3 | 153.8 | 158.8 | bin | 162.9/165.3/172.4 | 5 |
| cursor-agent | 2026.12.23-045d656 | 332.1/453.7/463.7 | 3.4 | 527.8 | pkg | 342.3/356.7/359.2 | 5 |
| qwen code | 0.32.0 | 306.1/316.2/500.4 | 265.9 | 318.2 | pkg | 25.2/26.3/26.9 | 5 |
| codebuff | 1.0.689 | 177.3/182.2/195.1 | 139.5 | 139.4 | bin | 187.9/188.6/232.1 | 5 |
| kilo code | 7.11.3 | 1759.8/1809.1/1868.4 | 989.1 | 757.8 | pkg | 543.5/547.9/550.2 | 5 |
| droid | 1.42.0 | 155.9/159.0/168.0 | 238.7 | 183.8 | bin | 158.5/161.5/180.5 | 5 |
| kimi code | 2.11.1 | 1063.8/1118.5/1216.4 | 392.2 | 192.6 | bin | 398.7/409.5/413.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 27.8/40.4/42.0 | 81.0 | 281.1 | bin | 5.0/5.9/6.7 | 5 |
| cline | 3.0.77 | 500.9/509.3/520.8 | 222.6 | 344.1 | pkg | 808.2/961.3/1113.1 | 5 |
| continue | 1.5.47 | 974.0/984.8/1040.5 | 316.0 | 82.7 | pkg | 702.8/712.0/715.4 | 5 |
| iflow cli | 0.5.19 | 795.1/804.8/811.8 | 345.7 | 181.0 | pkg | 751.1/759.4/771.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 90.1/101.3/107.8 | 97.7 | 207.4 | bin | 52.9/55.5/56.0 | 5 |

</details>

_Generated 2026-12-27T11:55:19Z on Linux x86_64 (7.0.0-1024-azure), load 1.36 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
