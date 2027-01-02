![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **60 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 18.6/19.2/23.3 | 48.4 | 98.6 | bin | 4.9/5.5/6.8 | 5 |
| claude code | 2.1.358 (Claude Code) | 54.8/58.2/63.4 | 119.9 | 326.5 | bin | 5.4/6.0/6.7 | 5 |
| codex | codex-cli 0.180.0 | 31.4/32.4/36.1 | 120.3 | 436.4 | pkg | 26.2/30.1/30.4 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 10.0/10.4/12.5 | 40.8 | 164.1 | bin | 8.1/8.5/9.1 | 5 |
| pi | 1.12.0 | 215.5/222.5/225.4 | 125.5 | 125.5 | pkg | 165.3/167.9/168.3 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.2/15.4/19.1 | 50.2 | 162.5 | bin | 4.0/4.8/6.0 | 5 |
| gemini cli | 0.74.1 | 1139.4/1149.0/1157.8 | 154.7 | 126.1 | pkg | 1070.9/1077.6/1080.4 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 389.1/433.1/587.7 | 379.2 | 258.3 | pkg | 91.0/96.9/98.7 | 5 |
| crush | crush version v1.2.1 | 140.1/142.7/238.9 | 163.0 | 152.4 | pkg | 97.5/101.0/101.9 | 5 |
| aider | aider 0.86.2 | 464.5/465.2/470.6 | 68.6 | 643.7 | pkg | 530.0/537.7/541.3 | 5 |
| amp | 0.0.1798848059-g649233 (released 2027-01-02T00:00:59.000Z, 1 | 183.3/189.1/200.4 | 153.7 | 158.9 | bin | 167.5/178.7/183.2 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 338.0/523.0/542.8 | 3.7 | 528.6 | pkg | 364.2/368.3/368.4 | 5 |
| qwen code | 0.36.0 | 366.9/376.2/602.2 | 250.8 | 287.9 | pkg | 25.1/28.9/31.4 | 5 |
| codebuff | 1.0.689 | 211.6/215.4/219.7 | 139.1 | 139.4 | bin | 217.7/220.0/231.1 | 5 |
| kilo code | 7.11.5 | 2194.5/2207.2/2230.6 | 1015.4 | 759.6 | pkg | 659.9/667.1/671.0 | 5 |
| droid | 1.44.1 | 182.9/191.2/195.0 | 239.5 | 183.7 | bin | 190.8/195.8/201.7 | 5 |
| kimi code | 2.12.0 | 69.9/71.6/75.5 | 300.4 | 207.0 | bin | 226.2/228.7/230.3 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 22.6/45.8/47.4 | 81.1 | 281.1 | bin | 3.5/5.0/5.3 | 5 |
| cline | 3.0.77 | 594.7/601.4/627.8 | 220.3 | 344.5 | pkg | 656.8/666.9/692.5 | 5 |
| continue | 1.5.47 | 956.7/965.0/973.0 | 315.8 | 82.7 | pkg | 811.5/820.0/821.4 | 5 |
| iflow cli | 0.5.19 | 923.1/929.4/947.6 | 346.4 | 181.0 | pkg | 855.7/858.9/873.1 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 102.4/122.1/130.7 | 97.7 | 207.4 | bin | 59.6/59.9/60.3 | 5 |

</details>

_Generated 2027-01-02T01:32:59Z on Linux x86_64 (7.0.0-1021-aws), load 1.33 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
