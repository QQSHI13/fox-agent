![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **70 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.9.0 | 17.7/18.2/20.4 | 48.8 | 98.7 | bin | 5.0/5.1/5.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 57.3/59.5/63.8 | 120.1 | 326.5 | bin | 5.6/6.5/8.6 | 5 |
| codex | codex-cli 0.180.0 | 30.2/32.5/35.0 | 120.5 | 436.4 | pkg | 27.0/28.3/31.1 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 10.5/10.8/12.9 | 40.8 | 164.1 | bin | 8.2/9.0/9.4 | 5 |
| pi | 1.12.0 | 225.7/228.6/232.0 | 124.7 | 125.5 | pkg | 176.0/177.5/177.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.5, Pi 1.12.0, linux-x64, JIT off | 14.4/15.3/17.4 | 50.6 | 162.5 | bin | 4.6/4.9/5.6 | 5 |
| gemini cli | 0.74.1 | 1170.2/1172.7/1204.7 | 156.3 | 126.1 | pkg | 1095.7/1099.8/1106.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 403.8/414.7/584.7 | 379.7 | 258.3 | pkg | 98.6/100.7/101.6 | 5 |
| crush | crush version v1.2.1 | 143.1/155.1/381.6 | 157.7 | 152.4 | pkg | 104.0/109.9/116.4 | 5 |
| aider | aider 0.86.2 | 470.1/474.0/478.5 | 68.6 | 643.7 | pkg | 549.2/551.9/553.8 | 5 |
| amp | 0.0.1798876844-gdcbf91 (released 2027-01-02T08:00:44.000Z, 3 | 192.4/199.0/207.6 | 154.0 | 158.9 | bin | 178.5/190.9/193.4 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 348.0/538.2/544.9 | 4.2 | 528.6 | pkg | 375.3/381.7/382.2 | 5 |
| qwen code | 0.36.1 | 364.3/380.8/617.1 | 251.3 | 288.8 | pkg | 26.9/27.5/28.4 | 5 |
| codebuff | 1.0.689 | 213.8/219.6/222.9 | 138.6 | 139.4 | bin | 220.6/228.0/234.3 | 5 |
| kilo code | 7.11.5 | 2234.4/2292.3/2462.1 | 1013.3 | 759.6 | pkg | 690.6/691.5/694.6 | 5 |
| droid | 1.44.1 | 193.1/199.6/223.0 | 238.3 | 183.7 | bin | 192.6/202.5/210.8 | 5 |
| kimi code | 2.12.0 | 72.9/76.3/80.3 | 300.0 | 207.0 | bin | 234.1/236.1/240.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 25.8/43.3/54.9 | 80.9 | 281.1 | bin | 4.2/5.1/5.9 | 5 |
| cline | 3.0.77 | 606.2/623.9/640.5 | 220.9 | 344.5 | pkg | 656.0/668.3/679.3 | 5 |
| continue | 1.5.47 | 960.4/983.8/984.5 | 316.0 | 82.7 | pkg | 811.1/826.3/830.7 | 5 |
| iflow cli | 0.5.19 | 934.3/945.6/949.2 | 347.4 | 181.0 | pkg | 872.2/881.2/882.3 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 103.2/120.6/127.8 | 97.4 | 207.4 | bin | 58.7/60.9/62.7 | 5 |

</details>

_Generated 2027-01-02T11:55:19Z on Linux x86_64 (7.0.0-1021-aws), load 1.41 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
