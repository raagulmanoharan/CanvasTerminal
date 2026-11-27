// Server-selected, local proof-only broken implementations. Never a user preference.
export const SOURCE_PROOF_VARIANTS = Object.freeze([
  'none', 'native-immediate', 'plugin-per-file', 'saved-clean',
  'whole-file-overwrite', 'partial-bulk', 'wrong-crlf-offset',
  'global-undo', 'premature-save',
]);
