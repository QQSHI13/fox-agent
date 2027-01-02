![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **87 ms**, peak RSS **49 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 26.0/27.6/30.2 | 49.3 | 98.6 | bin | 7.6/9.3/10.2 | 5 |
| claude code | 2.1.358 (Claude Code) | 80.2/81.5/93.8 | 120.0 | 326.5 | bin | 10.5/10.9/11.1 | 5 |
| codex | codex-cli 0.180.0 | 43.9/45.6/46.5 | 119.4 | 436.4 | pkg | 41.2/42.4/42.7 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 15.1/15.2/17.0 | 41.1 | 164.1 | bin | 14.1/14.3/14.8 | 5 |
| pi | 1.12.0 | 321.8/323.6/326.3 | 125.7 | 125.5 | pkg | 245.4/249.3/256.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 20.1/20.8/23.7 | 50.4 | 162.5 | bin | 7.9/9.4/9.5 | 5 |
| gemini cli | 0.74.1 | 1700.9/1703.7/1726.8 | 156.8 | 126.1 | pkg | 1616.8/1642.3/1645.2 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 547.7/612.7/834.8 | 383.4 | 258.3 | pkg | 130.4/132.2/133.0 | 5 |
| crush | crush version v1.2.1 | 194.4/196.4/622.8 | 162.6 | 152.4 | pkg | 153.0/154.5/159.8 | 5 |
| aider | aider 0.86.2 | 716.7/724.1/731.4 | 68.4 | 643.7 | pkg | 786.5/805.2/805.6 | 5 |
| amp | 0.0.1798862442-gad6b5a (released 2027-01-02T04:00:42.000Z, 3 | 267.8/272.7/299.8 | 153.7 | 158.9 | bin | 261.7/272.4/272.6 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 502.8/777.9/789.6 | 3.2 | 528.6 | pkg | 539.3/543.5/560.4 | 5 |
| qwen code | 0.36.1 | 552.3/567.8/852.5 | 247.1 | 288.8 | pkg | 38.2/39.1/40.1 | 5 |
| codebuff | 1.0.689 | 287.5/296.8/309.0 | 139.7 | 139.4 | bin | 294.5/304.9/308.3 | 5 |
| kilo code | 7.11.5 | 2958.4/2994.4/3087.8 | 1006.5 | 759.6 | pkg | 861.3/863.7/876.0 | 5 |
| droid | 1.44.1 | 237.9/258.5/269.4 | 238.0 | 183.7 | bin | 247.5/260.6/270.6 | 5 |
| kimi code | 2.12.0 | 95.6/103.8/108.7 | 322.6 | 207.0 | bin | 312.0/319.0/319.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 42.4/67.1/72.1 | 80.1 | 281.1 | bin | 6.0/6.8/7.9 | 5 |
| cline | 3.0.77 | 814.1/828.2/842.9 | 221.1 | 344.5 | pkg | 939.5/947.9/950.2 | 5 |
| continue | 1.5.47 | 1409.5/1444.4/1511.7 | 313.4 | 82.7 | pkg | 1147.9/1167.2/1181.6 | 5 |
| iflow cli | 0.5.19 | 1339.1/1350.3/1355.9 | 347.6 | 181.0 | pkg | 1262.0/1269.3/1345.0 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 146.2/173.2/180.7 | 97.7 | 207.4 | bin | 82.8/89.4/89.8 | 5 |

</details>

_Generated 2027-01-02T08:03:36Z on Linux x86_64 (7.0.0-1024-azure), load 1.04 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
