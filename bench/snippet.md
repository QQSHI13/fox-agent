![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **61 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.7.0 | 16.4/18.4/21.3 | 48.6 | 98.2 | bin | 5.0/5.9/6.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 55.9/59.7/187.6 | 120.6 | 326.5 | bin | 9.2/9.8/10.6 | 5 |
| codex | codex-cli 0.180.0 | 32.6/33.0/34.9 | 119.7 | 436.4 | pkg | 30.0/31.2/32.2 | 5 |
| jcode | jcode v1.12.0 (770a7a7be) | 11.7/11.7/12.9 | 40.7 | 159.8 | bin | 10.5/10.8/11.1 | 5 |
| pi | 1.12.0 | 198.3/204.4/213.9 | 124.0 | 125.1 | pkg | 149.0/155.8/157.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.3, Pi 1.11.0, linux-x64, JIT off | 15.5/17.6/17.7 | 50.7 | 162.4 | bin | 6.6/7.1/7.3 | 5 |
| gemini cli | 0.74.1 | 1044.3/1049.5/1093.3 | 154.7 | 126.1 | pkg | 966.4/986.6/1033.5 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 376.1/419.0/558.1 | 383.0 | 258.3 | pkg | 91.5/92.9/94.6 | 5 |
| crush | crush version v1.2.1 | 134.2/137.7/589.1 | 157.2 | 152.4 | pkg | 96.7/99.5/103.1 | 5 |
| aider | aider 0.86.2 | 413.7/428.1/464.6 | 68.5 | 643.7 | pkg | 474.9/488.4/506.1 | 5 |
| amp | 0.0.1798344042-g4c85a9 (released 2026-12-27T04:00:42.000Z, 2 | 172.5/176.5/189.3 | 153.3 | 158.8 | bin | 168.0/180.8/181.2 | 5 |
| cursor-agent | 2026.12.23-045d656 | 348.0/481.3/521.4 | 3.4 | 527.8 | pkg | 375.7/383.4/396.8 | 5 |
| qwen code | 0.32.0 | 333.5/369.6/547.6 | 266.3 | 318.2 | pkg | 28.1/28.8/29.2 | 5 |
| codebuff | 1.0.689 | 192.9/194.6/199.4 | 141.7 | 139.4 | bin | 206.6/209.4/212.4 | 5 |
| kilo code | 7.11.3 | 1887.5/1943.5/1999.1 | 1012.6 | 757.8 | pkg | 565.2/569.8/621.9 | 5 |
| droid | 1.42.0 | 163.0/165.9/184.5 | 237.2 | 183.8 | bin | 170.6/175.1/182.4 | 5 |
| kimi code | 2.11.0 | 1150.5/1250.7/1875.6 | 412.5 | 192.5 | bin | 429.9/438.3/441.9 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 27.3/40.9/46.0 | 80.5 | 281.1 | bin | 5.6/7.2/7.5 | 5 |
| cline | 3.0.77 | 526.8/532.4/582.5 | 223.0 | 344.1 | pkg | 664.4/720.7/1004.3 | 5 |
| continue | 1.5.47 | 940.8/958.8/1052.1 | 315.6 | 82.7 | pkg | 721.5/746.0/760.7 | 5 |
| iflow cli | 0.5.19 | 865.4/874.4/874.6 | 344.4 | 181.0 | pkg | 786.8/808.8/818.9 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 95.2/108.4/116.7 | 97.5 | 207.4 | bin | 57.9/60.3/61.4 | 5 |

</details>

_Generated 2026-12-27T04:29:41Z on Linux x86_64 (7.0.0-1024-azure), load 1.25 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
