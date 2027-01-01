![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **65 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 17.3/17.6/20.8 | 48.4 | 98.5 | bin | 4.9/5.8/6.5 | 5 |
| claude code | 2.1.358 (Claude Code) | 57.3/58.1/66.1 | 119.7 | 326.5 | bin | 6.0/6.5/8.3 | 5 |
| codex | codex-cli 0.180.0 | 31.7/32.4/35.5 | 133.9 | 436.4 | pkg | 28.9/31.1/31.9 | 5 |
| jcode | jcode v1.12.2 (a90f59a72) | 9.9/10.2/25.0 | 39.5 | 164.0 | bin | 8.5/9.1/9.5 | 5 |
| pi | 1.12.0 | 223.3/226.2/229.8 | 125.4 | 125.5 | pkg | 172.7/180.9/181.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.7/16.0/17.8 | 50.2 | 162.5 | bin | 4.6/5.7/6.2 | 5 |
| gemini cli | 0.74.1 | 1180.3/1186.3/1192.4 | 155.4 | 126.1 | pkg | 1087.3/1102.5/1108.6 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 420.9/457.6/613.0 | 380.4 | 258.3 | pkg | 100.6/104.0/105.9 | 5 |
| crush | crush version v1.2.1 | 141.4/143.4/351.8 | 157.4 | 152.4 | pkg | 102.2/103.9/104.1 | 5 |
| aider | aider 0.86.2 | 474.9/475.9/476.0 | 68.7 | 643.7 | pkg | 547.8/549.3/553.0 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 1 | 187.0/194.4/202.9 | 152.6 | 158.9 | bin | 175.9/192.7/193.3 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 350.5/536.8/544.0 | 3.4 | 528.6 | pkg | 368.6/378.8/384.1 | 5 |
| qwen code | 0.36.0 | 368.0/379.6/616.1 | 250.0 | 287.9 | pkg | 28.1/29.8/29.9 | 5 |
| codebuff | 1.0.689 | 213.7/215.3/218.4 | 138.8 | 139.4 | bin | 221.3/222.3/224.2 | 5 |
| kilo code | 7.11.3 | 2204.4/2234.3/2248.5 | 1011.7 | 757.8 | pkg | 671.9/685.8/686.3 | 5 |
| droid | 1.44.1 | 191.3/193.4/213.9 | 239.9 | 183.7 | bin | 190.7/201.7/211.1 | 5 |
| kimi code | 2.12.0 | 75.1/75.5/77.9 | 300.1 | 207.0 | bin | 231.8/232.3/232.4 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 22.7/42.4/53.2 | 80.8 | 281.1 | bin | 4.5/5.4/6.3 | 5 |
| cline | 3.0.77 | 603.9/609.2/610.5 | 220.2 | 344.5 | pkg | 698.6/722.7/726.3 | 5 |
| continue | 1.5.47 | 1110.2/1122.6/1127.2 | 310.8 | 82.7 | pkg | 819.8/838.9/839.7 | 5 |
| iflow cli | 0.5.19 | 937.6/944.8/962.1 | 344.9 | 181.0 | pkg | 862.0/872.3/891.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 105.5/116.8/128.2 | 97.6 | 207.4 | bin | 59.5/60.5/61.7 | 5 |

</details>

_Generated 2027-01-01T12:03:46Z on Linux x86_64 (7.0.0-1021-aws), load 1.01 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
