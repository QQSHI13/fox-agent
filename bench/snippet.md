![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **58 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 17.1/20.4/23.6 | 48.3 | 98.2 | bin | 4.9/5.7/6.1 | 5 |
| claude code | 2.1.358 (Claude Code) | 55.8/57.3/62.4 | 119.9 | 326.5 | bin | 5.1/5.9/6.8 | 5 |
| codex | codex-cli 0.180.0 | 30.7/33.8/36.7 | 134.5 | 436.4 | pkg | 27.6/30.0/30.2 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 10.4/11.1/22.1 | 40.9 | 159.8 | bin | 8.6/9.8/10.1 | 5 |
| pi | 1.12.0 | 220.5/221.9/227.0 | 124.6 | 125.4 | pkg | 167.9/172.7/173.2 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 13.9/15.9/17.0 | 50.1 | 162.5 | bin | 4.5/5.7/6.4 | 5 |
| gemini cli | 0.74.1 | 1133.7/1142.3/1148.0 | 154.5 | 126.1 | pkg | 1064.2/1068.4/1070.7 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 392.4/400.4/547.8 | 381.8 | 258.3 | pkg | 92.6/95.4/96.3 | 5 |
| crush | crush version v1.2.1 | 134.7/139.1/326.9 | 158.1 | 152.4 | pkg | 95.0/100.2/100.8 | 5 |
| aider | aider 0.86.2 | 459.1/461.2/463.8 | 68.6 | 643.7 | pkg | 513.5/522.0/522.4 | 5 |
| amp | 0.0.1798617651-g9ff967 (released 2026-12-30T08:00:51.000Z, 3 | 175.0/186.9/205.0 | 153.6 | 158.8 | bin | 170.1/177.8/184.9 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 339.5/531.8/534.7 | 3.6 | 528.6 | pkg | 361.7/363.9/373.2 | 5 |
| qwen code | 0.35.0 | 371.8/378.8/616.7 | 257.9 | 286.4 | pkg | 26.2/27.6/31.2 | 5 |
| codebuff | 1.0.689 | 208.4/214.6/225.6 | 138.7 | 139.4 | bin | 216.1/224.9/228.3 | 5 |
| kilo code | 7.11.3 | 2146.5/2191.9/2265.2 | 1009.1 | 757.8 | pkg | 649.5/656.0/659.0 | 5 |
| droid | 1.42.0 | 186.6/195.4/206.9 | 239.0 | 183.8 | bin | 193.0/199.3/199.7 | 5 |
| kimi code | 2.12.0 | 69.1/74.5/76.0 | 323.5 | 207.0 | bin | 223.5/225.1/225.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 25.5/47.5/53.8 | 80.2 | 281.1 | bin | 4.8/5.2/5.2 | 5 |
| cline | 3.0.77 | 589.5/593.8/607.2 | 220.5 | 344.4 | pkg | 691.5/695.9/697.8 | 5 |
| continue | 1.5.47 | 1081.5/1103.2/1105.4 | 311.3 | 82.7 | pkg | 795.0/797.1/805.4 | 5 |
| iflow cli | 0.5.19 | 913.8/918.6/935.9 | 345.9 | 181.0 | pkg | 849.7/861.7/869.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 101.0/121.0/132.5 | 97.5 | 207.4 | bin | 57.6/58.8/60.8 | 5 |

</details>

_Generated 2026-12-30T11:45:04Z on Linux x86_64 (7.0.0-1021-aws), load 1.09 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
