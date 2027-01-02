![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **86 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 24.5/25.3/577.6 | 49.1 | 98.6 | bin | 7.9/8.9/11.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 85.6/87.0/98.5 | 120.0 | 326.5 | bin | 11.7/13.5/14.0 | 5 |
| codex | codex-cli 0.180.0 | 41.7/44.0/44.6 | 119.7 | 436.4 | pkg | 42.7/43.8/44.5 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 16.3/16.7/251.4 | 41.5 | 164.1 | bin | 14.9/15.4/15.6 | 5 |
| pi | 1.12.0 | 295.5/311.9/326.4 | 126.3 | 125.5 | pkg | 231.8/234.4/238.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 21.8/22.7/27.8 | 50.7 | 162.5 | bin | 7.7/8.7/9.9 | 5 |
| gemini cli | 0.74.1 | 1593.2/1618.9/1672.8 | 157.1 | 126.1 | pkg | 1519.5/1583.5/1600.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 535.8/629.0/753.7 | 384.2 | 258.3 | pkg | 130.4/134.7/136.7 | 5 |
| crush | crush version v1.2.1 | 186.9/193.1/493.1 | 160.6 | 152.4 | pkg | 144.3/145.4/148.8 | 5 |
| aider | aider 0.86.2 | 657.0/709.8/724.6 | 68.4 | 643.7 | pkg | 738.5/745.5/754.8 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 3 | 265.3/269.2/290.2 | 153.9 | 158.9 | bin | 253.7/255.7/255.8 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 509.8/759.6/777.7 | 3.1 | 528.6 | pkg | 529.8/551.9/556.6 | 5 |
| qwen code | 0.36.0 | 472.2/493.7/758.4 | 247.3 | 287.9 | pkg | 36.7/39.0/40.5 | 5 |
| codebuff | 1.0.689 | 282.6/284.4/302.7 | 139.7 | 139.4 | bin | 292.2/301.1/303.2 | 5 |
| kilo code | 7.11.5 | 2813.4/2913.5/3116.3 | 995.1 | 759.6 | pkg | 844.3/851.5/884.1 | 5 |
| droid | 1.44.1 | 235.9/241.8/254.7 | 239.6 | 183.7 | bin | 243.5/252.1/257.9 | 5 |
| kimi code | 2.12.0 | 97.2/102.5/103.6 | 309.4 | 207.0 | bin | 298.3/308.2/311.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 42.6/62.0/70.4 | 80.5 | 281.1 | bin | 8.5/8.9/10.4 | 5 |
| cline | 3.0.77 | 751.6/816.5/906.0 | 222.4 | 344.5 | pkg | 921.9/954.9/974.1 | 5 |
| continue | 1.5.47 | 1293.6/1450.9/1512.1 | 314.8 | 82.7 | pkg | 1028.3/1069.7/1071.2 | 5 |
| iflow cli | 0.5.19 | 1293.9/1331.2/1338.4 | 346.1 | 181.0 | pkg | 1210.7/1237.4/1249.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 143.6/166.8/168.9 | 97.8 | 207.4 | bin | 84.8/87.0/90.6 | 5 |

</details>

_Generated 2027-01-02T03:11:39Z on Linux x86_64 (7.0.0-1024-azure), load 1.13 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
