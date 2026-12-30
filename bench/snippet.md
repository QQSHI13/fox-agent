![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **61 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 16.7/19.1/24.0 | 48.7 | 98.2 | bin | 5.8/7.3/8.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 58.0/63.0/72.5 | 119.8 | 326.5 | bin | 9.3/10.2/10.2 | 5 |
| codex | codex-cli 0.180.0 | 32.0/32.7/34.8 | 119.9 | 436.4 | pkg | 30.8/33.2/33.3 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 11.6/12.1/12.4 | 40.2 | 159.8 | bin | 11.1/11.2/11.6 | 5 |
| pi | 1.12.0 | 195.5/198.4/234.5 | 123.8 | 125.4 | pkg | 148.9/154.5/191.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 17.8/19.0/20.6 | 50.3 | 162.5 | bin | 5.4/6.9/7.1 | 5 |
| gemini cli | 0.74.1 | 1052.2/1087.3/1098.0 | 153.7 | 126.1 | pkg | 961.9/973.6/995.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 385.8/403.1/577.3 | 382.9 | 258.3 | pkg | 91.9/95.5/98.0 | 5 |
| crush | crush version v1.2.1 | 138.0/139.8/493.1 | 157.2 | 152.4 | pkg | 97.8/100.3/103.4 | 5 |
| aider | aider 0.86.2 | 418.0/428.9/439.3 | 68.5 | 643.7 | pkg | 508.4/527.1/529.9 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 3 | 175.3/180.4/218.2 | 154.3 | 158.8 | bin | 161.5/181.9/184.4 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 292.4/487.0/504.5 | 3.3 | 528.6 | pkg | 319.5/338.8/350.3 | 5 |
| qwen code | 0.35.0 | 348.9/355.3/534.6 | 256.2 | 286.4 | pkg | 28.2/29.9/31.2 | 5 |
| codebuff | 1.0.689 | 180.8/195.2/199.2 | 141.5 | 139.4 | bin | 199.0/200.4/211.3 | 5 |
| kilo code | 7.11.3 | 1803.1/1933.5/2104.7 | 1008.3 | 757.8 | pkg | 573.0/598.7/601.0 | 5 |
| droid | 1.42.0 | 159.1/168.9/170.4 | 239.5 | 183.8 | bin | 161.2/164.7/186.1 | 5 |
| kimi code | 2.12.0 | 65.6/67.7/71.0 | 311.2 | 207.0 | bin | 199.4/205.6/217.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 28.6/45.0/49.4 | 80.8 | 281.1 | bin | 6.3/7.7/9.8 | 5 |
| cline | 3.0.77 | 516.2/525.6/546.6 | 222.7 | 344.4 | pkg | 705.9/733.4/849.8 | 5 |
| continue | 1.5.47 | 927.6/987.1/1032.6 | 315.6 | 82.7 | pkg | 748.8/760.3/777.5 | 5 |
| iflow cli | 0.5.19 | 873.7/875.0/941.6 | 347.5 | 181.0 | pkg | 798.4/843.7/875.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 97.4/114.3/116.2 | 97.7 | 207.4 | bin | 58.8/61.4/62.3 | 5 |

</details>

_Generated 2026-12-30T11:50:34Z on Linux x86_64 (7.0.0-1024-azure), load 1.06 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
