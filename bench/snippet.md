![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **46 ms**, peak RSS **72 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 20.4/22.1/27.9 | 59.4 | 117.3 | bin | 6.8/7.6/10.5 | 5 |
| claude code | 2.1.337 (Claude Code) | 176.0/182.9/313.2 | 188.2 | 428.3 | bin | 9.4/9.7/9.8 | 5 |
| codex | codex-cli 0.174.0 | 36.8/36.9/37.2 | 113.2 | 409.6 | pkg | 34.4/35.6/36.2 | 5 |
| jcode | jcode v1.4.0 (bd3c2a497) | 14.3/15.7/79.1 | 40.5 | 155.4 | bin | 12.4/13.7/14.3 | 5 |
| pi | 1.8.0 | 240.7/243.5/246.1 | 121.9 | 125.5 | pkg | 183.2/185.5/186.6 | 5 |
| pi-bolt | 1.7.0 (Pi-Bolt 1.4.0, linux-x64, JIT off) | 23.4/23.9/27.8 | 71.8 | 246.1 | bin | 8.3/9.7/10.6 | 5 |
| gemini cli | 0.72.1 | 1287.8/1299.9/1337.8 | 154.4 | 126.1 | pkg | 1213.2/1214.5/1218.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.122. | 455.6/466.3/644.4 | 372.3 | 245.1 | pkg | 89.0/90.2/90.2 | 5 |
| crush | crush version v0.105.0 | 157.0/159.8/694.5 | 158.9 | 145.2 | pkg | 114.9/116.8/118.2 | 5 |
| aider | aider 0.86.2 | 540.9/548.4/557.8 | 68.5 | 643.7 | pkg | 602.7/604.1/632.3 | 5 |
| amp | 0.0.1796659234-g42aed8 (released 2026-12-07T16:00:34.000Z, 3 | 194.9/199.6/212.7 | 150.5 | 158.0 | bin | 191.5/204.0/207.6 | 5 |
| cursor-agent | 2026.12.04-3564be9 | 414.4/581.1/619.6 | 3.3 | 566.1 | pkg | 443.8/445.0/445.4 | 5 |
| qwen code | 0.29.6 | 389.6/397.2/594.0 | 262.7 | 285.2 | pkg | 35.0/36.3/39.8 | 5 |
| codebuff | 1.0.689 | 218.2/221.9/232.9 | 136.3 | 139.4 | bin | 228.5/236.2/238.4 | 5 |
| kilo code | 7.8.40 | 1735.3/1761.6/1831.9 | 896.6 | 733.3 | pkg | 642.6/643.5/650.7 | 5 |
| droid | 1.28.0 | 108.1/117.8/121.7 | 267.4 | 360.1 | bin | 107.2/114.7/118.6 | 5 |
| kimi code | 2.9.0 | 1224.1/1262.0/1341.3 | 409.1 | 196.0 | bin | 521.0/528.4/528.9 | 5 |
| devin | devin 3000.16.16 (37875ab7ce1e) | 34.5/48.6/54.1 | 79.2 | 269.2 | bin | 6.1/7.7/8.7 | 5 |
| cline | 3.0.76 | 957.4/992.5/1033.5 | 254.4 | 344.3 | pkg | 735.2/756.2/763.4 | 5 |
| continue | 1.5.47 | 1235.0/1254.0/1316.0 | 313.6 | 82.7 | pkg | 906.7/942.5/947.8 | 5 |
| iflow cli | 0.5.19 | 1037.9/1053.9/1061.1 | 339.3 | 180.4 | pkg | 970.1/979.7/991.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 105.3/120.0/121.9 | 97.7 | 207.4 | bin | 63.3/69.1/69.7 | 5 |

</details>

_Generated 2026-12-07T19:05:19Z on Linux x86_64 (7.0.0-1020-azure), load 0.92 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
