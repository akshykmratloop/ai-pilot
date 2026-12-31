# TASKS.md — Ledger

| Status         | Task                                                                             | Commit  |
| -------------- | -------------------------------------------------------------------------------- | ------- |
| ✅ DONE        | Register session in SHARED_PLAN.md                                               | b139429 |
| ✅ DONE        | M0 Bootstrap: workspace config, docs, rules, husky, lint-staged                  | 79821ed |
| ✅ DONE        | M1 `packages/protocol`: Zod lesson + SSE schemas                                 | 812b118 |
| ✅ DONE        | M2a/b API: config, LLM provider seam, Anthropic + fake providers, contract tests | edbf315 |
| ✅ DONE        | M2c API: planner, visual generator + lint, tutor reply, moderation, lesson store | 81b9033 |
| ✅ DONE        | M3-0 Web workspace scaffold + voice/classroom/blackboard contracts               | c6900a0 |
| ✅ DONE        | Workspace dependency install + lockfile                                          | 7180b91 |
| ✅ DONE        | M2d API: routes (`/v1/lessons`, questions, `/health`, `/ready`), SSE, rate limit | 5b98262 |
| ✅ DONE        | M3b Web: Blackboard sandbox iframe + visual runtime                              | 78bcbdc |
| ✅ DONE        | M3c Web: TTS/STT provider seam (Web Speech default)                              | 549aea7 |
| ✅ DONE        | M3a Web: design system, app shell, topic launcher UI                             | 5ee9a0e |
| ✅ DONE        | M3d Web: SSE client, API errors, classroom state machine + hook                  | a50c18c |
| ✅ DONE        | M3e Web: classroom screen (teacher panel, step rail, chat, controls, player)     | aea32f1 |
| ✅ DONE        | Viewport containment: app shell never scrolls the window                         | 6039fb1 |
| ✅ DONE        | Boneyard skeleton: `bones` is a manual script (needs live server), not prebuild  | 27a6069 |
| ✅ DONE        | Refactor: split oversized tests/provider to stay under 200 lines                 | c6eb9eb |
| ✅ DONE        | M4a API: `POST /v1/lessons/:id/steps/:index/repair` runtime visual repair        | 6aa068a |
| ✅ DONE        | M4b Web: redraw a crashed picture once, then fall back to narration              | 1cbb31a |
| ✅ DONE        | Style: chat dock room in the classroom layout                                    | c32a6fb |
| 🔄 IN PROGRESS | M4c Hardening: production build, react-doctor gate, a11y/perf pass               | —       |
| ⬜ TODO        | Time-to-first-visual: playback starts when step 0 resolves; Fable plan dominates | —       |
| ⬜ TODO        | GitHub remote (none yet; nothing pushed) + react-doctor gate before first push   | —       |
