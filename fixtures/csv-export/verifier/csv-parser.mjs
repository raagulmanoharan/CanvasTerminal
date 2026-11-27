// Independent CSV parser: it does not import the candidate's encoder or filter code.
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', state = 'start';
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (state === 'quoted') {
      if (character === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else state = 'closed';
      } else field += character;
      continue;
    }
    if (character === ',') { row.push(field); field = ''; state = 'start'; continue; }
    if (character === '\r' && text[i + 1] === '\n') {
      row.push(field); rows.push(row); row = []; field = ''; state = 'start'; i++; continue;
    }
    if (character === '\r' || character === '\n') throw new Error('Record separators must be CRLF');
    if (state === 'closed') throw new Error('Unexpected content after closing quote');
    if (character === '"') {
      if (state !== 'start') throw new Error('Quote inside an unquoted field');
      state = 'quoted';
    } else {
      field += character; state = 'plain';
    }
  }
  if (state === 'quoted') throw new Error('Unclosed quoted field');
  if (state !== 'start' || field !== '' || row.length) throw new Error('Final record must end with CRLF');
  return rows;
}
