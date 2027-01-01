![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **64 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 17.1/19.1/26.4 | 48.4 | 98.5 | bin | 5.8/7.6/7.7 | 5 |
| claude code | 2.1.358 (Claude Code) | 56.9/60.8/68.9 | 120.0 | 326.5 | bin | 9.5/10.3/11.0 | 5 |
| codex | codex-cli 0.180.0 | 33.5/34.5/35.8 | 120.5 | 436.4 | pkg | 32.2/33.8/35.3 | 5 |
| jcode | jcode v1.12.1 (dd8b1f5cb) | 12.0/12.3/18.5 | 41.0 | 163.4 | bin | 11.0/11.7/11.7 | 5 |
| pi | 1.12.0 | 204.6/211.5/219.2 | 126.6 | 125.5 | pkg | 163.4/166.9/167.4 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 17.1/18.4/20.9 | 50.2 | 162.5 | bin | 6.8/7.8/8.2 | 5 |
| gemini cli | 0.74.1 | 1058.9/1072.0/1154.7 | 155.1 | 126.1 | pkg | 1013.3/1015.0/1029.9 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 379.3/385.0/540.1 | 383.3 | 258.3 | pkg | 90.0/91.2/91.3 | 5 |
| crush | crush version v1.2.1 | 131.7/136.2/438.5 | 157.1 | 152.4 | pkg | 95.6/100.2/104.0 | 5 |
| aider | aider 0.86.2 | 427.3/438.8/450.1 | 68.6 | 643.7 | pkg | 495.1/500.8/503.2 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 7 | 178.8/183.6/192.6 | 154.0 | 158.9 | bin | 183.7/191.0/191.1 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 316.1/452.9/486.1 | 3.1 | 528.6 | pkg | 328.1/346.0/349.4 | 5 |
| qwen code | 0.36.0 | 308.1/323.3/502.3 | 246.5 | 287.9 | pkg | 26.3/28.4/31.9 | 5 |
| codebuff | 1.0.689 | 180.9/188.0/198.6 | 139.2 | 139.4 | bin | 191.2/196.3/234.7 | 5 |
| kilo code | 7.11.3 | 1806.3/1881.5/1956.4 | 984.7 | 757.8 | pkg | 540.4/558.6/561.0 | 5 |
| droid | 1.44.1 | 174.1/179.7/226.6 | 239.4 | 183.7 | bin | 169.8/187.0/204.8 | 5 |
| kimi code | 2.12.0 | 65.0/67.4/70.4 | 322.4 | 207.0 | bin | 209.4/220.2/222.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 26.5/45.7/52.9 | 80.8 | 281.1 | bin | 5.5/6.3/9.2 | 5 |
| cline | 3.0.77 | 532.0/553.2/590.9 | 222.8 | 344.5 | pkg | 682.2/719.7/1002.3 | 5 |
| continue | 1.5.47 | 1008.0/1026.4/1067.4 | 311.8 | 82.7 | pkg | 785.0/813.0/827.8 | 5 |
| iflow cli | 0.5.19 | 868.5/884.1/907.4 | 348.2 | 181.0 | pkg | 831.0/851.2/856.5 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 98.7/111.9/117.3 | 97.8 | 207.4 | bin | 60.4/62.6/63.9 | 5 |

</details>

_Generated 2027-01-01T07:38:50Z on Linux x86_64 (7.0.0-1024-azure), load 0.56 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
