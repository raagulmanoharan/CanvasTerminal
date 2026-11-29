# Builder observations

`builder-checks.json` identifies the baseline, exact checked source hashes, commands, environment and generated artifact hashes. Raw, untruncated stdout/stderr are adjacent. These are 14 pure prototype checks and a static build, not independent verification or live-system acceptance.

`failure-history.json` preserves two observed failures: a read-only default npm cache and the published compiler-runtime shim's missing license copy. It distinguishes observed tool output from separately captured files and records the bounded repairs. Neither failure was silently converted into a passing original run.

The final frozen commit is handed to the lead, V and Q separately. The lead owns remote saving and managed preview hosting. V source review, Q mounted-browser verification and actual intended-user value observations remain independent and unperformed by this builder. No server or browser was started to produce these records.
