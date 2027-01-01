![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **76 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 20.0/20.8/179.3 | 48.8 | 98.3 | bin | 6.4/6.7/8.4 | 5 |
| claude code | 2.1.358 (Claude Code) | 67.3/69.5/79.5 | 120.1 | 326.5 | bin | 10.6/11.1/11.3 | 5 |
| codex | codex-cli 0.180.0 | 37.7/38.7/38.9 | 119.5 | 436.4 | pkg | 34.8/36.3/36.4 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 12.8/13.1/13.8 | 35.8 | 159.8 | bin | 12.5/12.6/12.6 | 5 |
| pi | 1.12.0 | 247.9/251.9/251.9 | 127.1 | 125.5 | pkg | 192.8/197.9/200.7 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 17.5/19.1/21.3 | 50.2 | 162.5 | bin | 8.0/8.2/8.4 | 5 |
| gemini cli | 0.74.1 | 1314.1/1323.2/1370.1 | 154.5 | 126.1 | pkg | 1232.1/1233.7/1262.1 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 434.1/449.5/642.2 | 380.5 | 258.3 | pkg | 107.6/108.5/109.9 | 5 |
| crush | crush version v1.2.1 | 161.7/166.0/519.2 | 161.9 | 152.4 | pkg | 120.1/121.7/121.8 | 5 |
| aider | aider 0.86.2 | 549.7/553.3/564.7 | 68.4 | 643.7 | pkg | 624.1/632.9/649.6 | 5 |
| amp | 0.0.1798761652-g8d5bf2 (released 2027-01-01T00:00:52.000Z, 3 | 209.6/217.0/226.0 | 152.9 | 158.9 | bin | 204.7/208.3/213.5 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 386.1/593.6/611.8 | 3.2 | 528.6 | pkg | 406.5/426.8/427.8 | 5 |
| qwen code | 0.35.1 | 445.7/450.0/708.6 | 254.9 | 287.0 | pkg | 32.7/33.2/33.6 | 5 |
| codebuff | 1.0.689 | 222.7/229.9/230.7 | 139.7 | 139.4 | bin | 235.1/244.9/251.7 | 5 |
| kilo code | 7.11.3 | 2223.7/2345.9/2584.7 | 1003.9 | 757.8 | pkg | 676.7/701.4/707.0 | 5 |
| droid | 1.44.1 | 185.7/200.4/209.1 | 238.7 | 183.7 | bin | 200.4/207.2/214.2 | 5 |
| kimi code | 2.12.0 | 78.5/80.5/85.3 | 323.3 | 207.0 | bin | 245.0/250.8/253.8 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 30.2/50.9/54.9 | 80.6 | 281.1 | bin | 6.4/6.6/7.9 | 5 |
| cline | 3.0.77 | 623.5/649.7/666.7 | 222.3 | 344.5 | pkg | 724.2/749.3/776.1 | 5 |
| continue | 1.5.47 | 1089.4/1105.7/1123.0 | 315.0 | 82.7 | pkg | 881.4/916.5/923.6 | 5 |
| iflow cli | 0.5.19 | 1029.2/1035.6/1060.7 | 347.4 | 181.0 | pkg | 968.5/974.3/976.4 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 108.3/131.5/135.2 | 97.8 | 207.4 | bin | 68.0/69.0/71.3 | 5 |

</details>

_Generated 2027-01-01T03:35:09Z on Linux x86_64 (7.0.0-1024-azure), load 0.83 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
