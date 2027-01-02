![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **82 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 29.7/31.7/31.9 | 48.8 | 98.6 | bin | 6.9/7.6/8.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 75.6/79.3/88.9 | 120.6 | 326.5 | bin | 8.7/9.5/10.8 | 5 |
| codex | codex-cli 0.180.0 | 42.1/43.1/47.4 | 119.8 | 436.4 | pkg | 40.6/41.9/42.7 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 13.3/13.5/14.1 | 36.5 | 164.1 | bin | 11.5/11.8/12.7 | 5 |
| pi | 1.12.0 | 298.1/301.1/320.6 | 127.4 | 125.5 | pkg | 228.2/229.7/232.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.2/20.8/22.6 | 50.2 | 162.5 | bin | 7.1/8.7/9.2 | 5 |
| gemini cli | 0.74.1 | 1531.5/1538.4/1544.7 | 156.8 | 126.1 | pkg | 1439.7/1469.0/1493.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 531.9/541.0/746.9 | 383.7 | 258.3 | pkg | 125.7/128.4/130.3 | 5 |
| crush | crush version v1.2.1 | 186.4/198.0/683.3 | 156.3 | 152.4 | pkg | 143.9/146.6/154.3 | 5 |
| aider | aider 0.86.2 | 626.0/631.8/632.8 | 68.4 | 643.7 | pkg | 714.5/721.8/736.9 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 4 | 263.2/268.6/281.2 | 154.4 | 158.9 | bin | 252.2/255.2/267.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 466.6/700.0/714.0 | 3.3 | 528.6 | pkg | 480.9/489.3/494.4 | 5 |
| qwen code | 0.36.0 | 480.1/489.7/801.4 | 248.8 | 287.9 | pkg | 37.0/37.4/38.7 | 5 |
| codebuff | 1.0.689 | 283.6/287.7/297.0 | 140.1 | 139.4 | bin | 294.6/300.5/304.9 | 5 |
| kilo code | 7.11.5 | 2982.3/3009.4/3055.8 | 1005.9 | 759.6 | pkg | 889.0/896.6/904.8 | 5 |
| droid | 1.44.1 | 250.2/257.4/278.7 | 237.3 | 183.7 | bin | 256.1/267.0/267.1 | 5 |
| kimi code | 2.12.0 | 90.3/94.5/95.8 | 309.9 | 207.0 | bin | 301.7/303.3/304.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 33.0/63.3/74.4 | 81.0 | 281.1 | bin | 6.9/7.7/9.0 | 5 |
| cline | 3.0.77 | 791.8/802.3/806.2 | 220.6 | 344.5 | pkg | 945.5/1116.5/1150.3 | 5 |
| continue | 1.5.47 | 1289.9/1344.1/1375.1 | 310.3 | 82.7 | pkg | 1032.0/1046.6/1067.2 | 5 |
| iflow cli | 0.5.19 | 1201.1/1212.9/1230.4 | 345.6 | 181.0 | pkg | 1112.7/1127.0/1135.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 144.2/163.0/165.0 | 97.3 | 207.4 | bin | 80.1/82.8/82.9 | 5 |

</details>

_Generated 2027-01-02T04:22:11Z on Linux x86_64 (7.0.0-1024-azure), load 1.25 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
