![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **71 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 17.6/19.3/22.5 | 47.9 | 97.8 | bin | 5.2/6.5/6.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 56.9/58.4/63.3 | 120.1 | 326.5 | bin | 5.7/6.2/8.4 | 5 |
| codex | codex-cli 0.180.0 | 30.8/32.3/34.4 | 120.0 | 436.4 | pkg | 28.1/28.2/33.2 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 9.4/10.4/10.8 | 40.9 | 159.8 | bin | 8.7/9.2/9.8 | 5 |
| pi | 1.12.0 | 223.9/226.1/226.6 | 123.9 | 125.1 | pkg | 169.0/171.3/171.6 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 14.2/16.3/19.7 | 50.8 | 162.4 | bin | 3.9/4.9/5.1 | 5 |
| gemini cli | 0.74.1 | 1152.8/1170.6/1179.7 | 156.8 | 126.1 | pkg | 1075.2/1089.4/1098.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 403.2/413.0/569.2 | 383.8 | 258.3 | pkg | 94.7/97.0/98.7 | 5 |
| crush | crush version v1.2.1 | 141.4/149.0/257.9 | 157.8 | 152.4 | pkg | 104.0/108.4/111.6 | 5 |
| aider | aider 0.86.2 | 473.1/473.9/475.9 | 68.6 | 643.7 | pkg | 542.8/546.2/551.0 | 5 |
| amp | 0.0.1798329666-g0c7ead (released 2026-12-27T00:01:06.000Z, 3 | 182.0/186.2/199.4 | 153.6 | 158.8 | bin | 172.2/186.3/196.3 | 5 |
| cursor-agent | 2026.12.23-045d656 | 402.8/536.6/556.4 | 3.5 | 527.8 | pkg | 410.4/415.9/423.7 | 5 |
| qwen code | 0.32.0 | 362.8/370.0/607.3 | 266.0 | 318.2 | pkg | 25.5/28.2/28.2 | 5 |
| codebuff | 1.0.689 | 213.4/217.9/221.7 | 139.1 | 139.4 | bin | 221.0/221.6/222.5 | 5 |
| kilo code | 7.11.3 | 2224.1/2250.0/2271.2 | 1020.3 | 757.8 | pkg | 670.8/675.4/681.6 | 5 |
| droid | 1.42.0 | 190.8/196.9/199.7 | 237.0 | 183.8 | bin | 193.7/199.1/201.4 | 5 |
| kimi code | 2.11.0 | 1174.8/1270.4/1480.3 | 391.0 | 192.5 | bin | 478.4/483.0/483.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 31.0/47.9/53.2 | 81.4 | 281.1 | bin | 4.8/6.0/6.2 | 5 |
| cline | 3.0.77 | 603.0/605.6/614.8 | 220.7 | 344.1 | pkg | 665.9/674.3/687.7 | 5 |
| continue | 1.5.47 | 962.8/967.4/1003.1 | 316.7 | 82.7 | pkg | 799.8/831.3/841.4 | 5 |
| iflow cli | 0.5.19 | 926.1/939.5/939.8 | 344.7 | 181.2 | pkg | 872.7/875.7/878.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 101.9/123.9/134.1 | 97.7 | 207.4 | bin | 59.2/59.8/61.7 | 5 |

</details>

_Generated 2026-12-27T03:30:07Z on Linux x86_64 (7.0.0-1021-aws), load 0.7 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
