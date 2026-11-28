import { createHash } from 'node:crypto';

// Public byte fixtures for the real source proof, never private project data.
export function sourceFixtures() {
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  const text = (path, content, eol = 'lf') => ({ path, bytes: Buffer.from(content), encoding: 'utf8', eol, executable: false });
  return [
    text('README.md', '# Collaborative source proof\n\nThis directory is the read-only projection of committed shared source.\n'),
    text('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'node', strict: true }, include: ['src/**/*.ts'] }, null, 2) + '\n'),
    text('src/identity.ts', 'export const greeting = { text: "hello", onlyAlpha: true };\n'),
    text('src/consumer.ts', 'import { greeting } from "./identity";\nexport const message = greeting.text;\n'),
    text('src/crlf.ts', 'export const unicode = "👩🏽‍💻 café";\r\nexport const count = 1;\r\n', 'crlf'),
    text('empty-crlf.txt', '', 'crlf'),
    text('no-newline-crlf.txt', 'first', 'crlf'),
    { ...text('bom-only.txt', '', 'crlf'), bytes: bom },
    { ...text('src/bom.ts', '', 'crlf'), bytes: Buffer.concat([bom, Buffer.from('export const bom = "yes";\r\n')]) },
    { path: 'mixed.txt', bytes: Buffer.from('one\r\ntwo\n'), encoding: 'binary', executable: false },
    { path: 'lone-cr.txt', bytes: Buffer.from('one\rtwo'), encoding: 'binary', executable: false },
    { path: 'repeated-bom.txt', bytes: Buffer.concat([bom, bom, Buffer.from('kept')]), encoding: 'binary', executable: false },
    { path: 'sample.bin', bytes: Buffer.from([0, 255, 0, 17]), encoding: 'binary', executable: false },
  ].map((file, index) => ({ ...file, fileId: `fixture-${index + 1}`, blob: createHash('sha256').update(file.bytes).digest('hex') }));
}
