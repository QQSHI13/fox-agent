![fox-agent bench](bench/fox.svg)

fox-agent headless vs scripted local provider: time to first token **59 ms**, peak RSS **48 MB**.

<details><summary>the full field · every tool, every metric</summary>

![harness bench dashboard](bench/bench.svg)

</details>

<details><summary>full precision · min/p50/p95 per metric</summary>

| agent | version | 1st byte min/p50/p95 (ms) | idle PSS (MB) | bundle (MB) | kind | `--version` min/p50/p95 (ms) | n |
|---|---|---|---|---|---|---|---|
| **fox-agent** | 0.8.0 | 17.8/18.0/194.4 | 48.5 | 98.6 | bin | 5.3/5.6/7.0 | 5 |
| claude code | 2.1.358 (Claude Code) | 57.7/58.6/66.8 | 119.9 | 326.5 | bin | 5.9/6.6/8.6 | 5 |
| codex | codex-cli 0.180.0 | 32.5/33.2/34.8 | 120.6 | 436.4 | pkg | 29.4/31.6/32.0 | 5 |
| jcode | jcode v1.12.3 (b27264fa8) | 10.0/10.2/11.2 | 40.8 | 164.1 | bin | 8.3/8.9/9.6 | 5 |
| pi | 1.12.0 | 228.2/231.1/232.6 | 124.2 | 125.5 | pkg | 170.5/173.6/175.8 | 5 |
| pi-bolt | Pi-Bolt 1.7.4, Pi 1.12.0, linux-x64, JIT off | 14.6/17.4/19.9 | 50.3 | 162.5 | bin | 4.6/5.1/6.1 | 5 |
| gemini cli | 0.74.1 | 1180.9/1190.0/1208.5 | 155.5 | 126.1 | pkg | 1111.3/1112.6/1116.3 | 5 |
| copilot cli | GitHub Copilot CLI 1.0.129. | 414.5/419.8/590.9 | 382.3 | 258.3 | pkg | 98.4/100.4/103.9 | 5 |
| crush | crush version v1.2.1 | 143.2/144.7/375.4 | 156.8 | 152.4 | pkg | 101.8/103.4/104.6 | 5 |
| aider | aider 0.86.2 | 475.1/476.8/480.1 | 68.6 | 643.7 | pkg | 544.9/549.3/549.3 | 5 |
| amp | 0.0.1798862442-gad6b5a (released 2027-01-02T04:00:42.000Z, 2 | 185.7/191.4/201.8 | 156.2 | 158.9 | bin | 181.4/188.5/190.3 | 5 |
| cursor-agent | 2026.12.29-c9d2c23 | 335.3/524.4/537.5 | 3.6 | 528.6 | pkg | 364.0/369.6/371.2 | 5 |
| qwen code | 0.36.1 | 349.4/361.3/580.1 | 250.6 | 288.8 | pkg | 25.3/26.7/26.7 | 5 |
| codebuff | 1.0.689 | 210.8/217.9/219.4 | 138.8 | 139.4 | bin | 214.2/221.9/226.7 | 5 |
| kilo code | 7.11.5 | 2074.2/2249.8/2292.7 | 1019.3 | 759.6 | pkg | 649.8/654.4/658.6 | 5 |
| droid | 1.44.1 | 193.8/194.3/201.4 | 238.7 | 183.7 | bin | 191.7/199.4/203.6 | 5 |
| kimi code | 2.12.0 | 68.8/73.6/76.6 | 323.2 | 207.0 | bin | 222.2/226.6/227.5 | 5 |
| devin | devin 3000.18.13 (ff4183aacc5a) | 19.4/48.1/50.8 | 80.7 | 281.1 | bin | 4.4/4.8/5.5 | 5 |
| cline | 3.0.77 | 589.5/590.0/602.3 | 219.0 | 344.5 | pkg | 682.5/690.6/696.4 | 5 |
| continue | 1.5.47 | 1048.2/1051.8/1066.1 | 314.5 | 82.7 | pkg | 761.5/791.4/808.3 | 5 |
| iflow cli | 0.5.19 | 894.1/906.2/918.1 | 344.6 | 181.0 | pkg | 841.2/844.0/851.6 | 5 |
| opencode v2 | opencode2 v0.0.0-beta-19271 | 98.2/119.3/123.6 | 97.7 | 207.4 | bin | 57.0/58.0/58.1 | 5 |

</details>

_Generated 2027-01-02T06:48:00Z on Linux x86_64 (7.0.0-1021-aws), load 1.01 on 4 cpu. [Method and caveats](#benchmarks) · [raw JSON](bench/results.json)_
