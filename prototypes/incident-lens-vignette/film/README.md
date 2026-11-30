# Incident Lens scripted film

This is a 150-second, 1920×1080 interaction film, separate from the paused product. Every person, agent message, command, result and preview is authored. It proves no runtime, harness, multiplayer or usability gate.

`index.html` is the offline HyperFrames composition; `film.js` synchronously builds one paused GSAP timeline registered as `window.__timelines['incident-lens']`. All visible semantic states are static DOM layers animated by that timeline. There are no timeline callbacks, model calls, execution APIs, wall clocks or random values. Direct and reverse seeking use the same timeline. `window.__filmSpec` lists chapter stops, hero frames and click target IDs/times for independent inspection.

`player.html` is a responsive surrounding player with Play/Pause, Replay, scrub and eight chapter stops. Its persistent Scripted concept notice remains outside the recorded app. The player observes and controls the composition through a postMessage bridge; both sides verify the sending window. It works without direct cross-origin frame access, including opaque `file://` frames. It does not keep a separate film clock.

Serve/open the files together with the supplied local `assets/`. When packaging the player as a site's `index.html`, copy the composition's index to `composition.html` and change the player's one iframe source from `./index.html` to `./composition.html`. Relative CSS, JavaScript and asset paths remain unchanged. The lead owns hosting, rendering and publication.

## Review timestamps

| Time | Expected observation |
| --- | --- |
| 27.5 | Both independently started agents work in separate cards. |
| 43 | Input summary visible; no second UI turn until Maya's 45.45 click. |
| 58.8 | Leo's repeated-ID evidence and “286 events. Only 73 people.” |
| 61.1 / 61.6 / 62.5 | Regression ready / running / failed; explicit Run at 61.2. |
| 78.3 | API v2 published; UI retains v1 and the old 286 preview. |
| 86.5 | Semantic v1/v2 comparison; Maya's pointer leaves the reading area. |
| 93.5 | v2 deliberately selected; previous preview visibly updating. |
| 99.4 / 103.7 | Stopping, then acknowledged Maya control before editing. |
| 108.5 | Maya's edited lines visible; Leo has no editor/Resume gesture. |
| 118.2 / 122 | Resumed turn retains Maya's edit; then fresh 73/286 preview. |
| 128 / 133.5 / 138 | Checks not started / six pass / separate Leo acceptance. |
| 142.5 / 144.8 | Expanded same preview/resource/filter; Maya shares it in the room. |
| 149.9 | Back at the same five-card geography with the reviewed result. |

## Builder checks and preserved findings

Source syntax checks and application-local `npm run lint` pass. The initial lint returned zero errors and four initial-hide warnings; initial hidden states were moved into CSS, producing zero errors and zero warnings. Full runtime, layout, contrast, snapshots, direct/reverse seek and render checks belong to the lead/independent reviewers and remain necessary.

The first source checkpoint `b2af4ca` is retained. Its reviewed failures were: cursor labels obscuring selected-input/code text, Leo appearing on Maya's Resume control, a missing expand glyph, a premature focused regression failure, a stale “recipient has not run” footer and exposed internal candidate copy. The follow-up source adds reading-area pointer holds, correct actor gestures, SVG expand icons, ready/running/failed regression states and plain Current/Reviewed changes labels; internal inspection IDs remain attributes. Final frame verification is required before accepting those repairs. The intentional camera viewport is not blanket-exempted from layout inspection.

## Bounded 243 follow-up

The failed full check of `2438017` and its untruncated inspector remain at `/tmp/canvas-film-2438017-full-check/report.json` and `/tmp/canvas-film-2438017-inspect-full.json`. The latter contains 479 findings; no report was filtered or rewritten. Real repairs remove the redundant v1 output paragraph, keep the byline at23px with room above its footer, move reading-hold cursors into the blank strip, raise the expanded-view pointer above its panel, and keep edge badges within their gaps. The zoom dock moves into unused space above the cards.

The canvas uses a zero-size transform origin; individual panning cards carry documented overflow markers. Resource dialogs remain outside those card wrappers and retain their overflow audit. Intentional modal coverers and alternative phase layers have scoped occlusion/overlap notes; a coverer never excuses text inside itself, so a card's own-footer clipping stays an error. Cursor elements have no layout waiver. Foreground input summaries remain audited. The243 visual failures must be checked again on the new source.

The short regression status now says “Running…”. The camera reaches the final wide view at147.5s and holds through150s while the existing shared-activity highlight settles. The composition and player declare an empty data favicon; the previously observed404 is still unclassified until independent QA records its requested URL.
