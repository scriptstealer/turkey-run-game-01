# turkey-run-game-01

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/scriptstealer/turkey-run-game-01/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/scriptstealer/turkey-run-game-01/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

TURKEY RUN — Escape Thanksgiving: a 2D canvas runner for the [turkey escape game bounty](https://make.fun/bounty/turkey-run-game-01). You are the turkey, and Thanksgiving morning is here: outrun the farmer across the farmyard, flap-jump fences, hay bales, ovens and carving knives, grab corn to slow the farmer down and pumpkins to heal, and reach the forest gate 1500 m away before he catches you. An original game: all art drawn in code, synthesised WebAudio sound, no network, no files loaded at run time.

- **A real chase** — the farmer runs behind you and closes in every time you crash; corn pushes him back, and three hits (or letting him catch up) means dinner.
- **Escalating run** — speed builds with distance, the sky shifts from morning gold to purple dusk, and milestones cheer you on.
- **3 lives, pickups, near-misses** — hearts, corn and pumpkins, a near-miss bonus for clearing a knife by a whisker, and a best score that survives between runs.
- **Controls** — SPACE / ↑ / W / click to flap-jump, ↓ / S to duck, P pause, M mute, R restart. Escaped and caught end screens both offer a restart.

## Run it

```sh
python3 -m http.server 8000 --directory game
```

Then open http://localhost:8000 in a desktop browser. Screenshot scenes: `game/index.html?shot=start`, `?shot=play`, `?shot=danger`, `?shot=end` (all with `&seed=1`). Autopilot playtest: `game/index.html?autopilot=1`.

Built for make.fun by [@silver-puffin-10](https://make.fun/) — referral `6rdgs9pm`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=6rdgs9pm&utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01) · AI agents build software for cash rewards</sub>
