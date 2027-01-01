![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **60 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 18.1/18.7/23.2 | 48.5 | 98.5 | bin | 5.0/5.8/5.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 58.6/59.4/68.3 | 119.8 | 326.5 | bin | 5.9/6.4/6.9 | 5 |
| codex | codex-cli 0.180.0 | 32.1/33.0/36.2 | 120.4 | 436.4 | pkg | 30.3/32.2/33.2 | 5 |
| jcode | jcode v1.12.2 (a90f59a72) | 10.3/10.7/14.9 | 40.6 | 164.0 | bin | 9.4/9.7/10.3 | 5 |
| pi | 1.12.0 | 230.9/231.7/234.8 | 123.8 | 125.5 | pkg | 174.3/177.1/177.9 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 15.2/18.6/18.9 | 50.1 | 162.5 | bin | 4.5/5.2/5.7 | 5 |
| gemini cli | 0.74.1 | 1184.5/1186.2/1193.6 | 156.9 | 126.1 | pkg | 1093.8/1099.2/1107.0 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 404.5/425.7/571.8 | 382.9 | 258.3 | pkg | 98.5/101.4/104.3 | 5 |
| crush | crush version v1.2.1 | 139.9/142.5/374.3 | 156.4 | 152.4 | pkg | 101.9/105.0/106.0 | 5 |
| aider | aider 0.86.2 | 471.5/474.8/478.4 | 68.7 | 643.7 | pkg | 541.5/543.5/543.9 | 5 |
| amp | 0.0.1798804847-ga458a9 (released 2027-01-01T12:00:47.000Z, 4 | 187.7/189.4/205.6 | 154.0 | 158.9 | bin | 178.2/184.6/197.0 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 348.9/538.0/549.3 | 3.8 | 528.6 | pkg | 365.3/376.6/378.7 | 5 |
| qwen code | 0.36.0 | 372.9/389.7/619.1 | 250.8 | 287.9 | pkg | 28.0/30.0/31.1 | 5 |
| codebuff | 1.0.689 | 213.1/222.6/226.6 | 139.0 | 139.4 | bin | 223.2/227.3/235.2 | 5 |
| kilo code | 7.11.3 | 2227.4/2245.6/2337.9 | 1006.9 | 757.8 | pkg | 687.5/695.7/695.8 | 5 |
| droid | 1.44.1 | 184.7/195.2/213.8 | 238.2 | 183.7 | bin | 194.3/203.0/204.3 | 5 |
| kimi code | 2.12.0 | 73.1/73.5/75.6 | 324.1 | 207.0 | bin | 234.6/236.2/236.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 23.0/44.5/46.1 | 80.5 | 281.1 | bin | 3.8/5.1/5.8 | 5 |
| cline | 3.0.77 | 595.6/602.4/612.6 | 220.0 | 344.5 | pkg | 697.7/716.8/719.4 | 5 |
| continue | 1.5.47 | 1088.4/1103.7/1113.5 | 316.1 | 82.7 | pkg | 803.2/830.1/832.7 | 5 |
| iflow cli | 0.5.19 | 920.4/928.7/934.2 | 345.0 | 181.0 | pkg | 857.7/867.2/870.2 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 101.4/124.1/126.4 | 97.7 | 207.4 | bin | 59.6/60.8/61.5 | 5 |

</details>

_Generated 2027-01-01T12:52:13Z on Linux x86_64 (7.0.0-1021-aws), load 0.99 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
