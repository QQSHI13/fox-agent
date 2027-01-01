![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **72 ms**, peak RSS **47 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 18.7/19.8/26.2 | 48.1 | 98.5 | bin | 5.6/6.2/6.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 62.8/67.1/77.6 | 120.0 | 326.5 | bin | 7.3/8.2/9.5 | 5 |
| codex | codex-cli 0.180.0 | 34.1/36.8/38.7 | 120.5 | 436.4 | pkg | 29.4/30.7/33.7 | 5 |
| jcode | jcode v1.12.2 (a90f59a72) | 11.0/12.3/13.2 | 41.3 | 164.0 | bin | 9.7/10.4/10.4 | 5 |
| pi | 1.12.0 | 228.3/229.2/233.3 | 124.9 | 125.5 | pkg | 175.5/179.5/180.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 15.7/19.0/21.5 | 50.0 | 162.5 | bin | 4.5/6.1/6.1 | 5 |
| gemini cli | 0.74.1 | 1165.4/1219.7/1233.8 | 156.9 | 126.1 | pkg | 1103.8/1110.0/1112.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 410.1/418.1/586.5 | 382.7 | 258.3 | pkg | 97.1/100.1/102.0 | 5 |
| crush | crush version v1.2.1 | 147.7/151.2/522.3 | 157.2 | 152.4 | pkg | 106.0/107.5/108.5 | 5 |
| aider | aider 0.86.2 | 467.7/468.8/472.1 | 68.4 | 643.7 | pkg | 552.8/594.8/595.9 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 1 | 208.0/212.9/221.9 | 152.3 | 158.9 | bin | 198.1/212.5/216.7 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 354.3/543.3/563.0 | 3.2 | 528.6 | pkg | 377.5/379.9/381.7 | 5 |
| qwen code | 0.36.0 | 372.3/379.6/663.0 | 247.6 | 287.9 | pkg | 28.9/32.9/33.1 | 5 |
| codebuff | 1.0.689 | 219.8/223.5/229.0 | 140.0 | 139.4 | bin | 223.7/236.0/242.1 | 5 |
| kilo code | 7.11.3 | 2245.2/2358.9/2566.3 | 1016.3 | 757.8 | pkg | 665.0/677.4/689.2 | 5 |
| droid | 1.44.1 | 193.3/209.1/222.6 | 239.3 | 183.7 | bin | 201.1/211.0/214.2 | 5 |
| kimi code | 2.12.0 | 69.0/75.1/76.9 | 299.8 | 207.0 | bin | 232.1/236.0/239.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 22.9/49.9/53.4 | 81.0 | 281.1 | bin | 4.4/5.0/7.6 | 5 |
| cline | 3.0.77 | 619.5/635.9/646.3 | 220.7 | 344.5 | pkg | 781.9/816.4/828.5 | 5 |
| continue | 1.5.47 | 1037.6/1136.2/1180.7 | 311.2 | 82.7 | pkg | 867.0/885.7/906.2 | 5 |
| iflow cli | 0.5.19 | 956.8/982.1/1018.2 | 347.6 | 181.0 | pkg | 881.9/888.2/894.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 111.9/132.7/141.6 | 97.6 | 207.4 | bin | 65.1/65.6/66.3 | 5 |

</details>

_Generated 2027-01-01T11:15:01Z on Linux x86_64 (7.0.0-1024-azure), load 1.0 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
