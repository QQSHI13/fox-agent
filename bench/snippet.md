![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **62 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 18.7/19.2/388.8 | 48.7 | 98.5 | bin | 5.7/6.6/8.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 63.7/64.8/106.1 | 120.0 | 326.5 | bin | 8.5/9.6/10.8 | 5 |
| codex | codex-cli 0.180.0 | 36.8/37.3/39.5 | 134.5 | 436.4 | pkg | 33.6/35.2/36.4 | 5 |
| jcode | jcode v1.12.1 (dd8b1f5cb) | 12.5/13.0/13.3 | 40.9 | 163.4 | bin | 11.5/11.8/12.4 | 5 |
| pi | 1.12.0 | 242.8/246.2/249.4 | 127.0 | 125.5 | pkg | 188.5/190.9/191.0 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 16.9/17.5/19.6 | 50.3 | 162.5 | bin | 6.4/8.0/9.1 | 5 |
| gemini cli | 0.74.1 | 1279.4/1280.4/1291.7 | 157.8 | 126.1 | pkg | 1192.5/1202.7/1206.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 442.0/443.2/610.2 | 380.3 | 258.3 | pkg | 105.0/107.7/108.1 | 5 |
| crush | crush version v1.2.1 | 156.2/159.3/645.0 | 163.1 | 152.4 | pkg | 114.1/115.6/116.1 | 5 |
| aider | aider 0.86.2 | 535.7/539.5/543.8 | 68.4 | 643.7 | pkg | 594.8/595.8/598.5 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 7 | 199.9/206.6/223.4 | 155.3 | 158.9 | bin | 194.3/202.7/208.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 375.3/579.3/595.3 | 3.2 | 528.6 | pkg | 406.0/408.7/422.6 | 5 |
| qwen code | n/a (not installed) | — | — | — | — | — | — |
| codebuff | 1.0.689 | 219.7/221.6/223.4 | 139.7 | 139.4 | bin | 230.8/233.8/236.7 | 5 |
| kilo code | 7.11.3 | 2201.4/2251.0/2317.8 | 1016.2 | 757.8 | pkg | 664.2/668.5/672.7 | 5 |
| droid | 1.44.1 | 185.1/192.9/203.2 | 237.6 | 183.7 | bin | 195.2/197.6/228.2 | 5 |
| kimi code | 2.12.0 | 77.5/80.7/83.1 | 323.4 | 207.0 | bin | 242.1/247.4/248.7 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.5/47.7/49.7 | 80.9 | 281.1 | bin | 5.2/5.9/6.3 | 5 |
| cline | 3.0.77 | 618.1/628.4/631.1 | 221.0 | 344.5 | pkg | 728.5/767.6/780.2 | 5 |
| continue | 1.5.47 | 1195.6/1204.8/1235.8 | 311.1 | 82.7 | pkg | 902.4/912.8/919.4 | 5 |
| iflow cli | 0.5.19 | 1016.6/1025.4/1031.6 | 346.3 | 181.0 | pkg | 960.0/964.2/967.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 111.2/118.9/130.3 | 97.6 | 207.4 | bin | 67.8/75.5/83.7 | 5 |

</details>

_Generated 2027-01-01T07:26:27Z on Linux x86_64 (7.0.0-1024-azure), load 0.83 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
