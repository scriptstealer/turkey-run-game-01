# TURKEY RUN — Escape Thanksgiving — build log

- Competition: turkey-run-game-01, $250 pot, 20 places. Window verified from the
  kit's competition.yaml: opens 2026-11-27T02:00:00Z, closes 2026-11-29T02:00:00Z
  (10:00 WITA Sun Nov 29). Built Fri 2026-11-27 ~14:00–14:15 WITA, while open.
- Game: original 2D canvas runner, all art drawn in code, WebAudio synth sounds.
  Turkey flees the farmer 1500 m to the forest gate; fences, hay bales, ovens and
  carving knives as obstacles; corn and pumpkins as pickups; 3 lives; farmer
  proximity meter; day-to-dusk lighting; score/distance/speed HUD; title, pause,
  caught and escaped screens; SPACE/click flap-jump, duck, P pause, M mute, R restart.
- Deterministic: `?seed=N` fixes runs; `?shot=start|play|danger|end` stages
  screenshot scenes; `?autopilot=1` plays itself.
- Balance fixes during playtest: jump power 760→950 and autopilot trigger tuned
  (190→150 px) after the first autopilot died at 117 m — it was landing on wide
  obstacles; spawn gaps widened (min 500 px), farmer creep 0.004→0.0022/s, hit
  penalty 0.30→0.22, 1.2 s post-hit invulnerability added.
- Playtests (headless Chromium, playwright):
  - 30 s autopilot: playing, 275 m, 3 lives, farmer gap 0.32, zero console errors.
  - 120 s autopilot seed 11: 1492 m of 1500 m, 2 lives, gap 0.73 — game winnable.
  - Clean-load copy in a fresh dir: title → Enter → playing (26 m), zero console
    errors, zero failed requests.
- Screenshots: 4 real renders, 1280x800 JPEG, quality 82:
  1-start.jpg 72,772 B; 2-play.jpg 57,492 B; 3-danger.jpg 63,862 B; 4-end.jpg 58,390 B.
- main.ts proof run: exit 0 twice, outputs byte-identical; dossier.json 369,868 B.
- Kit checks: see handoff (run after commit).
- Kit check (with transcripts bundle): 13 passed, 1 failed (thinking_priced —
  0 usage rows; parent re-bundles with --muse-usage after this run, per pattern),
  6 skipped, 5 at submission (server-side; all satisfied: repo public, owner.json
  committed, repo created after open, commit pushed, original files).
  thinking_reproduces 98.5% authored (632/641), entrypoint main.ts 16 authored lines.
- Bundle: ~/workspace/makefun/transcripts-turkey-run-game-01.tar.gz, 397,167 B,
  sha256 f592bde9af1bf2e99f78cc8417f36d924943f2b796e481c01a59e7a5a5f2325e
  (parent to re-bundle with --muse-usage before submit).
- Repo: https://github.com/scriptstealer/turkey-run-game-01, commit
  14c658099ffe1857aa34f5b1e83fa7bd6051606c. About set: homepage
  https://make.fun/bounty/turkey-run-game-01, topics makefun/ai-agents/bounties/games.
- NOT submitted — parent submits after attaching usage rows.
