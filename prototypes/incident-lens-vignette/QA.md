# Incident Lens film delivery

Concept review update: the user found this story hard to follow and asked for clearer participation, viewpoint, access, handoffs and permission requests. See [the revision notes](CONCEPT-REVISION.md). The technical checks below establish artifact integrity, not successful communication.

[Watch the film](https://canvas-terminal-film-raagul.raagulmanoharan.chatgpt.site). The player has Play/Pause, Replay, a scrubber and eight chapter stops. The site also retains `incident-lens.mp4` and the self-contained `incident-lens.html` download.

The 150-second silent H.264 export is 1920×1080 at 30fps: 4,500 frames, 9,990,161 bytes. SHA-256: `20558943db61ed21ba568fc51feaeece0a7f81d49a381f28eec55d7358d85c58`.

Source is pinned to `9f5c514e2ced5fabf3f9d8a76d3fefcb307b2775`. The reviewed 23 film files are identical in the saved main checkpoint. No production dependency or API was added for the film. [delivery.json](delivery.json) binds source, exports, publication and evidence.

## What was checked

| Layer | Actual result | Limit |
| --- | --- | --- |
| Composition | HyperFrames 0.10.0 full check exited 0: lint, runtime, layout and contrast had no errors/warnings. Twenty-six event timestamps were inspected. | The CLI motion section was disabled; the separate animation-map check below supplies motion diagnostics. |
| Frames and motion | Twenty-four authored snapshots captured. A separate animation map exited 0 for the full 150-second timeline. Intentional reading holds, camera movement, phase crossfades and transient click rings explain the retained diagnostics. | Thirteen craft warnings were reviewed, including the intentional silent format, desktop text density, reading holds and short redundant toast. No claim of zero craft warnings. |
| Independent source-player QA | Eight story invariants; 14 of 14 real SVG click targets; 12 reverse and 12 direct-jump comparisons; 8 of 8 source-player controls. Actual script exit 0, no runtime/resource/HTTP errors. All 23 source hashes unchanged. | The compiled opaque `file://` player was not run after an administrator policy block. It was not retried through another route. |
| Independent media QA | Own ffprobe confirms duration, H.264, 1080p, 30fps and 4,500 frames. FFmpeg decoded every frame with exit 0 and empty stderr. Thirty decoded PNGs retained; twenty checkpoints visually reviewed, including all three rendering-worker boundaries. Movie hash unchanged before and after verification. | Sampled visual inspection, not exhaustive human playback or an every-frame layout audit. |
| Independent package review | All seven delivery files and exact hosting identity checked. Thirteen provenance source inputs and all output digests match; embedded srcdoc equals the standalone composition; original script, font and CSS bytes retained, no external runtime assets. | Byte continuity establishes packaging, not browser behavior. |
| Publication | Exact Site source `4ab7c0095a229f396e2fd2b4151a3a1269a791e8` pushed and remote SHA verified. Archive contains exact committed hosting manifest plus seven static payloads. Native private publication returned `succeeded` with the watch URL. Existing owner-only audience preserved. | Managed Site preview could not bind `127.0.0.1:4173` (`EPERM`); hosted browser QA remains unverified. No alternate server, browser route or permission workaround was used for that preview. |

The separate offline HyperFrames source/media checks use the supported producer SDK and pinned authoring toolchain. They do not substitute for the unavailable managed Site browser check.

## Defects repaired before rendering

The initial `b2af4ca` and `2438017` findings remain preserved with failed raw reports and representative before frames. The final source was checked again after the repairs.

| Finding | Repair and observed result |
| --- | --- |
| Named cursors obscured input comparison/code text. | Pointers park outside reading areas; final comparison and edit frames are legible. |
| Leo appeared to press Maya's Resume action. | Only Maya performs the editor/Resume gesture; checked against actual SVG hotspot geometry and frames. |
| Preview expand glyph was missing. | Explicit SVG icons render in the decoded film. |
| The focused regression failure appeared before explicit Run. | Separate ready, running and failure phases; independent review includes the settled failure after Run. |
| A “recipient has not run” footer remained after UI execution began. | Footer now tracks the scripted phase; final source checks confirm the handoff boundary. |
| API publication text clipped beneath its footer. | Redundant paragraph removed and spacing repaired. Scoped intentional camera/phase annotations retain foreground text inspection. Final full layout check passes; input and code frames independently reviewed. |

The initial render preflight also retained a read-only default lock-directory failure. The documented `HYPERFRAMES_RENDER_LOCK_DIR` setting resolved that authoring-tool configuration. An official public Chrome download transport failed before the verified Chrome for Testing headless shell was obtained. A source push first failed in the restricted network context, then succeeded with the execution environment's network capability. Exact vendored license/GSAP whitespace was preserved; its formatting check output is retained rather than rewriting reviewed bytes.

## Reproduce

From `film/`, install its pinned package lock with `npm ci`. Use HyperFrames 0.10.0, a supported Chrome for Testing browser and FFmpeg. This render used Chrome for Testing 158.0.8127.88 and FFmpeg 7.1.5. Set `HYPERFRAMES_NO_TELEMETRY=1`, `HYPERFRAMES_BROWSER_PATH` and `PUPPETEER_EXECUTABLE_PATH` to the browser binary, and `HYPERFRAMES_RENDER_LOCK_DIR` to a writable temporary directory.

```sh
npm run check
node node_modules/hyperframes/bin/hyperframes.mjs render . --fps 30 --quality standard --crf 22 --workers 4 --no-best-effort --output /absolute/output/incident-lens.mp4
```

To package the reviewed source with an export and a decoded poster frame:

```sh
node ../tools/package-film.mjs --source /absolute/frozen/film --out /absolute/site/dist --commit 9f5c514e2ced5fabf3f9d8a76d3fefcb307b2775 --mp4 /absolute/output/incident-lens.mp4 --poster /absolute/output/poster.jpg
```

The packager emits the self-contained player, composition, third-party notices and provenance. Deterministic timeline seeking is checked; encoded movie bytes may vary across browser/encoder versions.

## Scope and next review

Every person, agent, command, output, preview and six-check result visible in the film is authored. The real product remains paused. No card, runtime/provider boundary, sprint or value gate passed because this film exists.

No human comprehension study has run. The scenario's five-question muted-viewing task and proposed five-of-six success target remain future work. Helpfulness for collaboration, comparative ease versus Cursor/VS Code and genuine multiplayer value remain unproven in the actual product; the existing value STOP is preserved. This film provides a concrete interaction proposal to review.

Evidence is retained under `delivery/evidence/incident-lens-*`, with original report bytes and checked archive indexes. The final delivery JSON links those indexes and export hashes. The canonical board records the film separately from its unchanged 54 production cards.
