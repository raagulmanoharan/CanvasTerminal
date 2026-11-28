import { Y, fileTypeName } from '@canvas/source-runtime';

/** Private native proof access to existing client objects, never a second replica. */
export function sourceProofObserver(session) {
  const requireEnabled = () => {
    if (!session.enabled || session.configuration?.proofInstrumentation !== true) throw new Error('Source proof instrumentation is disabled');
  };
  const currentFile = fileId => {
    requireEnabled();
    const file = session.files.get(fileId);
    if (!file || file.encoding !== 'utf8') throw new Error('A current UTF-8 source file is required');
  };
  requireEnabled();
  return Object.freeze({
    getText(fileId) {
      currentFile(fileId);
      const text = session.doc.share.get(fileTypeName(fileId));
      if (!(text instanceof Y.Text)) throw new Error('Open the source file before observing its text identity');
      return text;
    },
    getHistory(fileId) { currentFile(fileId); return session.histories.get(fileId); },
  });
}
