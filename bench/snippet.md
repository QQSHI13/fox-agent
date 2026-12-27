![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **83 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 25.5/31.2/37.4 | 48.8 | 98.2 | bin | 9.0/10.5/11.6 | 5 |
| claude code | 2.1.358 (Claude Code) | 87.8/98.4/106.6 | 120.2 | 326.5 | bin | 12.6/13.5/15.6 | 5 |
| codex | codex-cli 0.180.0 | 45.6/48.0/50.9 | 120.3 | 436.4 | pkg | 47.0/47.7/49.0 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 15.1/16.2/199.8 | 40.6 | 159.8 | bin | 14.9/15.4/16.2 | 5 |
| pi | 1.12.0 | 324.7/329.4/344.1 | 125.2 | 125.1 | pkg | 261.1/264.6/265.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 21.3/22.1/23.6 | 50.9 | 162.4 | bin | 7.3/9.0/9.9 | 5 |
| gemini cli | 0.74.1 | 1720.2/1736.9/1774.6 | 158.1 | 126.1 | pkg | 1616.7/1643.7/1668.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 570.8/583.1/793.7 | 380.9 | 258.3 | pkg | 131.0/136.9/139.4 | 5 |
| crush | crush version v1.2.1 | 192.8/201.6/719.8 | 162.5 | 152.4 | pkg | 158.2/160.0/162.0 | 5 |
| aider | aider 0.86.2 | 721.2/727.5/740.1 | 68.5 | 643.7 | pkg | 790.8/797.6/802.2 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 4 | 268.0/272.5/283.3 | 152.9 | 158.8 | bin | 264.3/273.5/296.2 | 5 |
| cursor-agent | 2026.12.23-045d656 | 576.8/767.4/797.6 | 3.4 | 527.8 | pkg | 586.0/612.4/618.6 | 5 |
| qwen code | 0.32.0 | 570.9/575.1/901.1 | 264.8 | 318.2 | pkg | 39.5/40.9/42.2 | 5 |
| codebuff | 1.0.689 | 284.2/292.6/297.6 | 138.9 | 139.4 | bin | 295.2/296.1/297.7 | 5 |
| kilo code | 7.11.3 | 2913.5/2958.8/3068.6 | 984.7 | 757.8 | pkg | 855.6/863.1/892.8 | 5 |
| droid | 1.42.0 | 250.2/253.0/255.1 | 238.1 | 183.8 | bin | 244.4/257.5/260.0 | 5 |
| kimi code | 2.11.1 | 1430.1/1595.5/1681.3 | 411.5 | 192.6 | bin | 676.8/693.9/732.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 36.2/63.9/69.5 | 80.2 | 281.1 | bin | 7.3/8.8/14.4 | 5 |
| cline | 3.0.77 | 800.2/818.5/832.6 | 221.7 | 344.1 | pkg | 927.7/950.5/964.3 | 5 |
| continue | 1.5.47 | 1458.4/1479.2/1503.3 | 311.5 | 82.7 | pkg | 1154.5/1224.9/1258.7 | 5 |
| iflow cli | 0.5.19 | 1392.1/1410.5/1421.8 | 345.2 | 181.0 | pkg | 1273.5/1297.9/1312.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 150.3/182.1/186.6 | 97.7 | 207.4 | bin | 90.5/92.8/93.2 | 5 |

</details>

_Generated 2026-12-27T12:58:16Z on Linux x86_64 (7.0.0-1024-azure), load 1.45 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
