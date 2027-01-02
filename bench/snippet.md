![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **64 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 17.8/22.4/190.3 | 48.6 | 98.6 | bin | 5.5/5.6/6.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 55.9/57.6/67.3 | 119.8 | 326.5 | bin | 6.0/8.1/8.2 | 5 |
| codex | codex-cli 0.180.0 | 32.3/33.3/37.3 | 120.8 | 436.4 | pkg | 27.2/30.2/30.9 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 10.4/10.7/12.4 | 40.6 | 164.1 | bin | 8.8/9.4/9.9 | 5 |
| pi | 1.12.0 | 223.9/225.2/226.8 | 124.9 | 125.5 | pkg | 174.7/177.2/179.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.3/16.3/21.5 | 50.3 | 162.5 | bin | 4.4/5.4/5.9 | 5 |
| gemini cli | 0.74.1 | 1170.1/1181.1/1188.6 | 154.9 | 126.1 | pkg | 1087.4/1098.4/1104.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 400.6/404.9/595.2 | 381.5 | 258.3 | pkg | 95.9/103.3/105.5 | 5 |
| crush | crush version v1.2.1 | 139.4/147.0/381.4 | 157.1 | 152.4 | pkg | 111.3/118.7/119.7 | 5 |
| aider | aider 0.86.2 | 473.7/474.0/476.9 | 68.8 | 643.7 | pkg | 536.5/542.1/561.1 | 5 |
| amp | 0.0.1798862442-gad6b5a (released 2027-01-02T04:00:42.000Z, 3 | 186.5/196.9/203.7 | 154.0 | 158.9 | bin | 174.8/181.7/183.2 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 347.5/525.4/541.9 | 3.7 | 528.6 | pkg | 365.0/380.1/381.5 | 5 |
| qwen code | 0.36.1 | 357.5/370.8/595.7 | 249.3 | 288.8 | pkg | 26.2/29.2/29.7 | 5 |
| codebuff | 1.0.689 | 213.3/218.7/221.7 | 139.1 | 139.4 | bin | 220.6/227.8/235.4 | 5 |
| kilo code | 7.11.5 | 2168.3/2251.1/2290.8 | 1016.7 | 759.6 | pkg | 677.4/681.7/688.8 | 5 |
| droid | 1.44.1 | 193.2/197.1/210.4 | 238.7 | 183.7 | bin | 190.7/201.6/205.0 | 5 |
| kimi code | 2.12.0 | 72.8/75.0/76.9 | 300.2 | 207.0 | bin | 230.2/230.6/235.2 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 23.9/44.4/46.8 | 80.7 | 281.1 | bin | 4.0/4.8/5.5 | 5 |
| cline | 3.0.77 | 603.1/610.9/617.6 | 221.1 | 344.5 | pkg | 697.2/711.1/722.9 | 5 |
| continue | 1.5.47 | 1096.5/1102.7/1122.1 | 314.3 | 82.7 | pkg | 820.6/826.0/835.5 | 5 |
| iflow cli | 0.5.19 | 908.9/938.7/947.2 | 347.9 | 181.0 | pkg | 861.8/867.7/870.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 99.1/118.3/135.2 | 97.5 | 207.4 | bin | 57.2/58.3/58.5 | 5 |

</details>

_Generated 2027-01-02T07:10:17Z on Linux x86_64 (7.0.0-1021-aws), load 0.62 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
