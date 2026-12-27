![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **61 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 17.6/17.8/552.1 | 48.7 | 98.2 | bin | 6.5/7.2/7.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 54.2/58.1/65.9 | 120.2 | 326.5 | bin | 8.3/9.0/9.3 | 5 |
| codex | codex-cli 0.180.0 | 31.6/33.8/35.1 | 120.5 | 436.4 | pkg | 30.3/34.1/35.1 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 11.3/11.5/13.8 | 39.8 | 159.8 | bin | 10.1/10.4/10.8 | 5 |
| pi | 1.12.0 | 191.7/195.4/202.3 | 123.9 | 125.1 | pkg | 146.4/153.4/155.6 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 15.5/16.7/20.5 | 50.8 | 162.4 | bin | 5.2/6.2/7.1 | 5 |
| gemini cli | 0.74.1 | 1087.1/1114.6/1128.8 | 154.5 | 126.1 | pkg | 954.6/1000.7/1009.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 396.8/434.7/557.4 | 381.5 | 258.3 | pkg | 94.4/96.2/96.8 | 5 |
| crush | crush version v1.2.1 | 133.4/141.3/443.9 | 157.0 | 152.4 | pkg | 108.1/110.2/111.0 | 5 |
| aider | aider 0.86.2 | 412.3/443.5/459.4 | 68.4 | 643.7 | pkg | 522.5/536.5/558.1 | 5 |
| amp | 0.0.1798358444-gba1ebc (released 2026-12-27T08:00:44.000Z, 5 | 173.5/180.6/189.4 | 154.7 | 158.8 | bin | 171.1/181.9/187.6 | 5 |
| cursor-agent | 2026.12.23-045d656 | 324.0/476.8/489.8 | 3.3 | 527.8 | pkg | 355.2/369.8/371.1 | 5 |
| qwen code | 0.32.0 | 315.7/327.1/544.9 | 266.3 | 318.2 | pkg | 27.9/30.0/31.4 | 5 |
| codebuff | 1.0.689 | 176.3/186.1/200.2 | 139.5 | 139.4 | bin | 189.9/199.5/202.5 | 5 |
| kilo code | 7.11.3 | 1816.7/1848.6/1880.4 | 1010.7 | 757.8 | pkg | 538.0/553.1/558.1 | 5 |
| droid | 1.42.0 | 155.6/165.3/172.9 | 238.2 | 183.8 | bin | 163.5/170.7/173.6 | 5 |
| kimi code | 2.11.1 | 1116.5/1143.7/1271.2 | 393.4 | 192.6 | bin | 407.4/420.4/434.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 29.5/42.8/43.7 | 80.9 | 281.1 | bin | 5.2/7.0/7.2 | 5 |
| cline | 3.0.77 | 514.8/536.8/582.3 | 222.4 | 344.1 | pkg | 664.5/711.4/719.8 | 5 |
| continue | 1.5.47 | 912.5/965.7/1015.2 | 311.5 | 82.7 | pkg | 719.9/737.6/753.1 | 5 |
| iflow cli | 0.5.19 | 828.2/834.7/870.5 | 345.3 | 181.0 | pkg | 772.1/779.4/797.8 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 91.4/111.2/119.3 | 97.5 | 207.4 | bin | 57.6/60.4/62.9 | 5 |

</details>

_Generated 2026-12-27T13:06:18Z on Linux x86_64 (7.0.0-1024-azure), load 0.88 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
