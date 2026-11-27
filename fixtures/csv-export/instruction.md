# Task: add filtered, streaming CSV export

The workspace contains a small JavaScript records API. Keep the existing `handleRequest(request)` export and JSON behavior. Add `GET /records.csv`.

## Contract

- An absent user receives 401. A user without `records:export` receives 403. Do not enumerate records before authorization succeeds.
- Export columns in this order: `id,name,status,city`. Preserve record order and values, including commas, quotes, embedded newlines, Unicode, and leading/trailing spaces.
- Use UTF-8, no BOM, CRLF record separators, and standard CSV quoting. Double quotes in quoted fields are doubled. Quoting all fields is acceptable.
- Apply the same `status` and case-insensitive `q` filters as the JSON endpoint. Export every matching record: JSON pagination parameters `limit` and `offset` must not limit export.
- Invalid filters return 400 before streaming starts. An empty result is a CSV header followed by CRLF.
- Return `content-type: text/csv; charset=utf-8`, `content-disposition: attachment; filename="records.csv"`, and `cache-control: no-store`.
- Successful `body` is an `AsyncIterable` of strings or `Uint8Array` chunks. Yield the CSV header before consuming the supplied records iterable; do not first buffer the complete export. With the provided small-record fixtures, no chunk may exceed 64 KiB.
- Preserve `/health`, existing JSON listing, pagination, validation, and method handling.

The optional `records` request field is a synchronous iterable used for deterministic evaluation. Authentication objects are fixture inputs, not an HTTP authentication implementation. Spreadsheet-formula sanitization, network transport, a user interface, and production authorization are outside this task.

Run the existing tests with `node --test test/*.test.mjs`. Add useful visible tests. The evaluator uses independent assertions outside this workspace.
