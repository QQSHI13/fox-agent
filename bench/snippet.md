![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **62 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 19.9/24.7/282.6 | 48.6 | 98.3 | bin | 6.3/7.3/9.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 64.9/68.4/79.8 | 120.1 | 326.5 | bin | 10.1/10.9/11.5 | 5 |
| codex | codex-cli 0.180.0 | 33.7/34.9/35.7 | 120.6 | 436.4 | pkg | 32.6/33.6/34.4 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.5/13.2/15.9 | 40.6 | 159.8 | bin | 12.7/12.8/13.0 | 5 |
| pi | 1.12.0 | 219.2/223.7/229.9 | 125.2 | 125.4 | pkg | 163.6/175.0/199.6 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 18.0/20.2/23.9 | 50.2 | 162.5 | bin | 8.5/9.5/11.0 | 5 |
| gemini cli | 0.74.1 | 1162.3/1172.0/1184.9 | 154.4 | 126.1 | pkg | 1068.9/1077.3/1090.8 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 421.0/425.4/657.4 | 380.4 | 258.3 | pkg | 101.2/102.1/103.1 | 5 |
| crush | crush version v1.2.1 | 149.8/160.1/413.2 | 158.1 | 152.4 | pkg | 113.5/118.3/121.0 | 5 |
| aider | aider 0.86.2 | 442.6/466.9/475.4 | 68.4 | 643.7 | pkg | 570.5/627.4/631.0 | 5 |
| amp | 0.0.1798632045-gdea413 (released 2026-12-30T12:00:45.000Z, 4 | 175.0/182.9/192.4 | 154.1 | 158.8 | bin | 179.9/191.3/191.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 325.9/505.4/516.2 | 0.0 | 528.6 | pkg | 343.5/358.2/358.7 | 5 |
| qwen code | 0.35.0 | 349.9/372.0/558.8 | 254.9 | 286.4 | pkg | 28.5/29.0/29.4 | 5 |
| codebuff | 1.0.689 | 189.1/198.8/211.2 | 139.0 | 139.4 | bin | 207.5/211.7/214.4 | 5 |
| kilo code | 7.11.3 | 1803.5/1961.5/2149.3 | 999.1 | 757.8 | pkg | 564.6/575.5/634.6 | 5 |
| droid | 1.42.0 | 165.0/170.5/174.9 | 237.7 | 183.8 | bin | 174.7/179.0/189.4 | 5 |
| kimi code | 2.12.0 | 65.2/68.8/95.0 | 323.6 | 207.0 | bin | 202.2/238.1/246.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 27.3/50.0/53.7 | 80.8 | 281.1 | bin | 5.5/6.5/7.3 | 5 |
| cline | 3.0.77 | 533.3/549.0/583.0 | 223.4 | 344.4 | pkg | 696.5/727.6/974.6 | 5 |
| continue | 1.5.47 | 940.4/958.4/1037.0 | 311.5 | 82.7 | pkg | 750.6/763.6/770.2 | 5 |
| iflow cli | 0.5.19 | 850.6/858.6/910.5 | 346.9 | 181.0 | pkg | 803.3/822.3/835.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 97.2/106.0/115.1 | 97.7 | 207.4 | bin | 59.4/60.8/61.7 | 5 |

</details>

_Generated 2026-12-30T12:45:11Z on Linux x86_64 (7.0.0-1024-azure), load 1.39 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
