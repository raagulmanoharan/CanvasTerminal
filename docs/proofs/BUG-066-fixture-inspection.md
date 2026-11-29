# BUG-066: read-only fixture metadata inspection

`source-fixture-inspect.mjs` replaces the ad-hoc Docker Go-template preflight that
assumed every mount had `Name`. Docker bind mounts legitimately omit that key.
Named volumes still require their exact name; the repair does not make volume
identity optional.

From a checkout containing the helper:

```sh
node scripts/proofs/source-fixture-inspect.mjs --state /absolute/owned/state.json --build /absolute/frozen-build/result.json --variant none
```

The state must be a fresh `ready` ARCH-02 fixture, with all four containers and
three owned volumes present. The build must be a completed, clean, exact-revision
three-image result. The helper uses immutable image IDs and the fixture's pinned
PostgreSQL image reference. It checks role/run/name/ID/provenance, image user,
exact mounts and access, networks, published ports and selected fixture flags.
Only the gateway's `4312/tcp` may bind to the exact state port on `127.0.0.1`.

BUG-067 exposed a distinct metadata shape: the exact pinned PostgreSQL image
omits `Config.User`, while the created container explicitly reports `""`. Only
for that pinned PostgreSQL role, an absent image field is normalized to Docker's
empty configured-user default and reported as `userDefaulted: true`. Explicit
empty image metadata is retained without that marker. Null, malformed and
nondefault PostgreSQL configurations/overrides are rejected; application images
still require explicit string user metadata. These are **configured Docker User**
checks, not observations of effective process UID: the PostgreSQL entrypoint may
change process identity, and this helper executes no UID query.

The caller's expected variant is independently checked against the state. It
defaults to `none`, with the canonical Theia mount read-only. A deliberate
`writable-mount` negative fixture requires explicit `--variant writable-mount`;
only that case expects a writable canonical mount and native instrumentation
variant `none`, matching the frozen fixture launcher. Other declared negative
variants also require explicit selection and retain a read-only mount.

The helper only reads the state/build JSON and invokes Docker **image/container
inspect**. It does not read the private configuration/password files, execute SQL,
open a browser, start or stop a fixture, or mutate its state. Raw Docker responses
remain in process memory. Output contains a fixed metadata allowlist: bind-mount
`Name` is `null`, host sources and unselected labels/environment values are
omitted, and failures do not echo raw metadata or Docker stderr.

The pure tests use synthetic inspect objects, including missing bind-mount names
and real-boundary counterexamples. Their success is component evidence only.
Independent review and the authorized verifier must still observe the original
query failure and the new helper's success on the same fresh owned fixture before
BUG-066 closes. A successful preflight does not run or pass R01, repair BUG-061,
qualify the writer matrix, or pass a product/sprint/live-provider gate. Existing
frozen acceptance runners and assertions are not changed by this helper.
