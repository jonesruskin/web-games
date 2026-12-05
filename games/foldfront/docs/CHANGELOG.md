# Foldfront.io changelog

Newest first.

## 2026-12-05: M1, full loop playable

- New game: an origami team arena. You mine crumples, haul a paper chain home, refold along a 16-form lattice and tear down enemy Forts. When a Fort falls, its crews defect.
- Authoritative Node + `ws` server, with a binary 15 Hz snapshot protocol and interest management. The same Room class runs in the tab as the local bot arena.
- Client prediction and reconciliation for your own craft, interpolation for everyone else, and chains rope-followed on the client.
- CrazyGames multiplayer support in `packages/platform`: instant multiplayer, invite parameters, `updateRoom`, `leftRoom` and the join-room listener, all with mock support and tests.
- Balance pass from headless bot matches:
  - Forts got weaker (HP 2400 + 1200/level, turret range 480, reload 1.0 s), and Fort regen stops at 10 min.
  - Refolds got cheaper, chain caps bigger and crumple yields higher.
  - Unfolding now refunds 60% of the lost tier's refold cost.
  - Bots rally in groups of 3 before pushing a Fort.
- Fix: crafts at 0 hull no longer regenerate before death is resolved.
- Fix: the controls hint now hides while the refold cards are open.
