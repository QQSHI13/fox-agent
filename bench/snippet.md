![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **73 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.5/24.4/474.9 | 48.3 | 98.2 | bin | 4.9/6.1/7.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 57.5/62.0/65.8 | 120.0 | 326.5 | bin | 5.7/6.5/7.4 | 5 |
| codex | codex-cli 0.180.0 | 27.6/31.7/32.9 | 120.2 | 436.4 | pkg | 28.0/29.7/32.3 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 9.2/10.4/10.7 | 40.4 | 159.8 | bin | 8.2/9.1/9.4 | 5 |
| pi | 1.12.0 | 216.0/236.9/239.2 | 125.8 | 125.1 | pkg | 168.9/174.7/178.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 14.6/16.4/17.5 | 50.6 | 162.4 | bin | 4.2/4.9/5.2 | 5 |
| gemini cli | 0.74.1 | 1103.7/1216.6/1249.3 | 157.7 | 126.1 | pkg | 1028.7/1035.6/1115.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 388.9/397.4/567.0 | 382.9 | 258.3 | pkg | 89.1/98.3/102.6 | 5 |
| crush | crush version v1.2.1 | 139.6/144.8/451.3 | 156.9 | 152.4 | pkg | 99.3/101.2/105.2 | 5 |
| aider | aider 0.86.2 | 440.8/444.0/448.5 | 68.4 | 643.7 | pkg | 511.9/524.2/536.8 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 2 | 197.5/201.6/218.1 | 153.9 | 158.8 | bin | 188.2/199.6/212.8 | 5 |
| cursor-agent | 2026.12.23-045d656 | 380.4/522.0/573.6 | 3.5 | 527.8 | pkg | 399.1/416.6/464.5 | 5 |
| qwen code | 0.32.0 | 349.6/357.5/585.4 | 265.2 | 318.2 | pkg | 25.7/28.0/29.0 | 5 |
| codebuff | 1.0.689 | 207.1/212.0/236.1 | 139.2 | 139.4 | bin | 216.2/219.6/221.0 | 5 |
| kilo code | 7.11.3 | 2109.4/2183.1/2310.5 | 1015.8 | 757.8 | pkg | 633.1/708.6/714.7 | 5 |
| droid | 1.42.0 | 189.4/203.5/218.1 | 238.8 | 183.8 | bin | 179.5/194.0/228.3 | 5 |
| kimi code | 2.11.1 | 1166.7/1174.6/1467.9 | 392.8 | 192.6 | bin | 458.5/486.7/497.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 24.4/50.9/55.6 | 80.8 | 281.1 | bin | 6.1/7.2/7.4 | 5 |
| cline | 3.0.77 | 588.5/612.9/631.7 | 221.0 | 344.1 | pkg | 761.4/780.6/965.0 | 5 |
| continue | 1.5.47 | 1000.0/1052.8/1100.4 | 314.1 | 82.7 | pkg | 842.5/881.1/892.5 | 5 |
| iflow cli | 0.5.19 | 904.2/926.6/992.3 | 344.1 | 181.0 | pkg | 847.6/855.6/886.8 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 107.4/120.9/127.6 | 97.5 | 207.4 | bin | 59.5/60.1/61.6 | 5 |

</details>

_Generated 2026-12-27T11:02:02Z on Linux x86_64 (7.0.0-1024-azure), load 1.16 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
