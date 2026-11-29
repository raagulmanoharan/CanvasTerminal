# Canvas Terminal interaction prototype

A bounded S0 interaction artifact for the north star, **FigJam for code**. It reuses React Flow for spatial interaction and React for lightweight card views. It does not connect Theia, a terminal/PTY, source authority, a runtime, a model or a real collaboration service.

Every screen retains the fixture/no-execution notice. Alice and Bob are fictional perspectives, not authenticated users. Claude and Codex are simulated labels, not running harnesses. Terminal text, output artifacts, diffs, review decisions and previews are fixture data. The preview's filtering/export interaction is local presentation behavior, not evidence of a deployed web app or the CSV oracle.

## Run and check

Use Node 24 and install only this application's exact locked dependencies:

```sh
npm --prefix apps/interaction-prototype ci --cache /tmp/canvas-prototype-npm-cache --no-audit --no-fund
npm run test:prototype
npm run prototype:build
```

`npm run prototype:dev` provides a fixed-allowlist GET/HEAD static development server, loopback-only by default. It must be started only in an environment where preview guidance permits it. Managed Sites QA uses the root-owned `sites-preview` workflow and its returned URL; this packet does not launch an alternate server or browser.

The build emits `apps/interaction-prototype/dist/index.html`, the bundled application/CSS, bundled license comments and third-party notices. It contains no server/API or credentials. The lead owns Site identity, source synchronization, publishing and any copies of these build outputs.

The published `react-compiler-runtime@1.0.0` shim omits a standalone license file. Its package metadata declares MIT and its source header points to the root license in `facebook/react`. The build includes the installed React package's Meta MIT text with that explicit provenance; it fails closed if the shim version or those metadata/header checks change. Other runtime packages include their published license text.

Exact application pins: React and React DOM **19.3.0**, `@xyflow/react` **13.0.3**, esbuild **0.28.2**. React Flow's registry peer declaration accepts React/DOM >=18. Installation and static build succeeded; mounted-browser compatibility remains for independent QA. No root dependency or installed Theia package was changed.

## Walk the scenario

1. In Alice's demo perspective, start **Export API**. Its fixture simulation finishes, then explicitly publish its fixture output.
2. Switch to Bob's perspective. Open **Export experience → Manage inputs**. Select the producing card and **Connect as context**. No attempt starts.
3. Inspect the selected artifact. **Accept input** alone records the selection without a run. **Accept input & Run** explicitly starts Bob's simulation. Already accepted inputs use ordinary Run.
4. Inspect Terminal, Preview and Changes. Expanded preview displays the same `data-preview-resource`, workspace and generation as the embedded view.
5. Rerun/publish Alice's card. Bob's previous attempt and input remain pinned. Use **Update input** explicitly to select the new artifact for a later turn.
6. Review local fixture changes, add a demo comment, transfer controller ownership explicitly and try the list/keyboard route. Details exposes workspace, preview, attempt, context and pinned input identities.

Canvas handles move cards; terminal text can be selected/scrolled. Global graph Delete/Backspace, selection-modifier and space-pan shortcuts are disabled; child key events stay inside card content. A focused canvas node retains React Flow's own arrow-key movement, with position recorded on key release. There is no Run chain, output-to-shell paste, automatic downstream launch or patch application.

## State, recovery and limitations

The local state key is `canvas-terminal-interaction-v1`. Only this browser's demo is stored. Reset returns to the starter scenario and does not clear other applications' storage. Invalid/corrupt records fall back to the starter scenario; unavailable storage leaves the current view temporary. It is not a durable shared save.

Removing a canvas view retains its resource/attempt state in List. The model preserves selected inputs in existing attempts and retains unknown outcomes until an explicit fixture inspection. None of these simulations proves real process survival, source durability, authorization or provider reconciliation.

Work cards are bounded to 30 and each card to 100 fixture attempts. This artifact has not passed the real 100-card performance envelope. A single focused read-only fixture viewer illustrates where the production Theia bridge will open; it is not a replacement editor.

## Acceptance handoff

Pure checks cover manual-run idempotency, blocked unpublished inputs, accept-only behavior, pinned context through producer reruns and draft updates, cycle rejection, distinct workspace/preview identities, controller/approval restrictions, retained unknown state, removed views, stale review and local record recovery. These are prototype state checks, not human UX observations or product conformance.

Independent Q must use the exact frozen source/build and root-authorized managed preview. Capture initial desktop/mobile screens; exercise creation, dragging, text selection/scroll, list/keyboard alternatives, input attachment, output connection, explicit Run, accept-only, upstream completion/rerun, expanded preview identity, demo roles, comments, stale review, reload/reset and corrupted record recovery. Check global/per-terminal/per-preview fixture labels and that no execution/source/approval request is sent. Inspect published attempt/context IDs through Details. Preserve any failure before a repair.

Actual intended-user/collaborator walkthroughs remain unperformed. Scripted browser checks cannot answer the sprint's collaboration value, comparative ease or adoption questions. S0 production/value gates stay unpassed.
