const find = selector => document.querySelector(selector);
const artboards = find('#artboards');
const decision = find('#decision');
const modal = find('#modal');
const content = find('#modal-content');
const prompt = find('#prompt');
const history = find('#history');
const scenes = [
  ['Shared intent', 'Maya brings the dinner receipt and the rule for a fair split.', 'Maya added the itemized receipt brief.'],
  ['Parallel edits', 'Leo works on the receipt header while Maya updates the split logic.', 'Pixel refined the receipt. Atlas added proportional tax.'],
  ['Review variants', 'Compare two ways to fit the new tax and tip controls.', 'Atlas and Pixel flagged a layout conflict.'],
  ['QA replay', 'Chaos found a duplicate confirmation on a slow connection.', 'Chaos filed a duplicate confirmation with a scripted replay.'],
  ['Handoff', 'Review the selected design and the simulated delivery options.', 'The room prepared the selected variant for handoff.'],
];
const variants = {
  base: { name: 'Receipt draft', label: 'Working draft' },
  accordion: { name: 'Variant A · Accordion', label: 'Tax and tip inline' },
  drawer: { name: 'Variant B · Drawer', label: 'Compact layout' },
  synthesis: { name: 'Variant C · Summary + drawer', label: 'Synthesis' },
};
const items = [['Margherita pizza', 18], ['Burrata salad', 12], ['House red', 16], ['Mushroom pasta', 16]];
const boards = new Map();
const notes = new Map();

let scene = 2;
let mode = 'Interact';
let selected = 'drawer';
let synthesisProposed = false;
let pin = null;
let fixed = false;
let zoom = 100;
let replayTimer;
let toastTimer;
let forkCount = 0;
const forks = [];

function boardState(id) {
  if (!boards.has(id)) boards.set(id, { claimed: new Set([0]), tip: 18, confirmations: 0 });
  return boards.get(id);
}

function amount(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
}

function totals(state, id) {
  const subtotal = items.reduce((sum, [, price], index) => sum + (state.claimed.has(index) ? price : 0), 0);
  const tax = id === 'base' && scene === 0 && subtotal ? 4.96 / 4 : subtotal * .08;
  const tip = subtotal * state.tip / 100;
  return { subtotal, tax, tip, total: subtotal + tax + tip };
}

function log(message) {
  const item = document.createElement('li');
  item.textContent = message;
  find('#activity').prepend(item);
  while (find('#activity').children.length > 15) find('#activity').lastElementChild.remove();
}

function notify(message) {
  clearTimeout(toastTimer);
  find('#toast').textContent = message;
  toastTimer = setTimeout(() => { find('#toast').textContent = ''; }, 3600);
}

function money(label, key, value) {
  return `<div class="money"><span>${label}</span><strong data-money="${key}">${amount(value)}</strong></div>`;
}

function detailFields(state, id) {
  const { tax, tip } = totals(state, id);
  return `${money('Your tax', 'tax', tax)}
    ${money('Your tip', 'tip', tip)}
    <label class="tip">Custom tip % <input data-tip type="number" min="0" max="100" value="${state.tip}"></label>`;
}

function makeBoard(id) {
  const fork = forks.find(candidate => candidate.id === id);
  const source = fork?.source || id;
  const variant = variants[source];
  const state = boardState(id);
  const { subtotal, total } = totals(state, source);
  const board = document.createElement('article');
  board.className = 'board';
  board.dataset.board = id;
  board.innerHTML = `
    <div class="board-label"><strong></strong><span class="tag ${source === selected ? 'preferred' : ''}"></span></div>
    ${(scene === 1 || scene === 2) && !fork ? `<span class="cursor ${id === 'accordion' ? 'maya' : ''}">${id === 'accordion' ? 'Maya' : 'Leo'}</span>` : ''}
    <div class="phone"><div class="phone-top"><span>9:41</span><span>●●● ▰</span></div>
      <div class="receipt">
        <header tabindex="0" class="target ${scene === 1 ? 'halo' : ''}" data-target="Receipt header"><small>DINNER CLUB</small><h2>Friday dinner</h2><p>4 guests · $62.00 before tax &amp; tip</p></header>
        <p class="claim-hint">Tap the items you ordered</p>
        <div>${items.map(([name, price], index) => `<button class="item target" data-target="${name}" data-item="${index}" aria-pressed="${state.claimed.has(index)}"><span>${name}</span><span>${amount(price)}</span></button>`).join('')}</div>
        <div class="totals target" tabindex="0" data-target="Tax and tip">
          ${money('Your subtotal', 'subtotal', subtotal)}
          ${source === 'accordion' || source === 'base' ? `<details ${source === 'accordion' ? 'open' : ''}><summary>Tax &amp; tip breakdown</summary>${detailFields(state, source)}</details>` : '<button class="open-sheet" data-action="sheet">Tax &amp; tip breakdown ↑</button>'}
          ${source === 'synthesis' ? '<p class="claim-hint">Tax and tip follow your subtotal.</p>' : ''}
          ${money('Your share', 'total', total)}
        </div>
        <button class="confirm target" data-target="Confirm split" data-action="confirm">Confirm my split</button>
        <p class="reconnect" aria-live="polite">${state.confirmations ? 'Split confirmed.' : ''}</p>
      </div>
    </div>`;
  board.querySelector('.board-label strong').textContent = fork ? 'Fork · ' + variant.name : variant.name;
  board.querySelector('.tag').textContent = variant.label;
  for (const target of board.querySelectorAll('[data-target]')) {
    const entries = notes.get(id + ':' + target.dataset.target);
    if (!entries?.length) continue;
    target.classList.add('halo');
    const note = document.createElement('div');
    note.className = 'note';
    note.textContent = entries.at(-1);
    target.after(note);
  }
  return board;
}

function updateTotals(board, id) {
  const source = forks.find(fork => fork.id === id)?.source || id;
  const values = totals(boardState(id), source);
  for (const field of board.querySelectorAll('[data-money]')) field.textContent = amount(values[field.dataset.money]);
}

function render() {
  history.value = scene;
  history.setAttribute('aria-valuetext', scenes[scene][0]);
  find('#back').disabled = scene === 0;
  find('#next').disabled = scene === scenes.length - 1;
  find('#chapter-description').textContent = scenes[scene][1];
  const ids = scene <= 1 ? ['base'] : scene === 2 ? ['accordion', 'drawer', ...(synthesisProposed ? ['synthesis'] : [])] : [selected];
  artboards.replaceChildren(...[...ids, ...forks.map(fork => fork.id)].map(makeBoard));
  artboards.style.zoom = zoom / 100;
  find('#zoom-level').textContent = zoom + '%';
  for (const button of document.querySelectorAll('[data-agent]')) {
    button.classList.toggle('active', scene === 3 ? button.dataset.agent === 'Chaos' : scene === 1 || scene === 2 ? button.dataset.agent !== 'Chaos' : false);
  }
  const cards = [
    '<h3>Receipt brief</h3><p>Claim individual items and split the tax fairly.</p><button data-action="advance">Start parallel edits</button>',
    '<h3>Atlas and Pixel are editing</h3><p>Atlas is updating tax and tip. Pixel is refining the receipt layout.</p><button data-action="advance">Review layout conflict</button>',
    `<span class="tag">Needs decision</span><h3>New controls crowd the receipt</h3><p>The tax breakdown and custom tip add 120px. Try each layout before choosing.</p>
      <button data-merge="accordion">Merge A · Accordion</button><button class="primary" data-merge="drawer">Merge B · Drawer</button>
      ${synthesisProposed ? '<button data-merge="synthesis">Merge C · Synthesis</button>' : '<button data-action="synthesize">Synthesize</button>'}`,
    `<span class="tag">${fixed ? 'Fix reviewed' : 'QA finding'}</span><h3>Duplicate confirmation</h3><p>A second tap can confirm the same split again while the receipt is waiting for a response.</p><button data-action="replay">Play scripted replay</button><button class="primary" data-action="${fixed ? 'advance' : 'fix'}">${fixed ? 'Continue to handoff' : 'Apply scripted fix'}</button>`,
    '<h3>Ready for handoff</h3><p>Review the decision, QA outcome, and engineering handoff.</p><button data-action="diff">View change summary</button><button class="primary" data-action="ship">Open handoff</button>',
  ];
  decision.innerHTML = `<div class="decision-card">${cards[scene]}</div>`;
}

function go(next, record = true) {
  scene = Math.max(0, Math.min(scenes.length - 1, next));
  pin = null;
  render();
  if (record) log(scenes[scene][2]);
}

function openModal(html) {
  content.innerHTML = html;
  if (!modal.open) modal.showModal();
}

function addNote(target, text) {
  const key = target.board + ':' + target.name;
  notes.set(key, [...(notes.get(key) || []), text]);
  log(target.name + ' · ' + text);
  render();
}

function setMode(next) {
  mode = next;
  pin = null;
  prompt.placeholder = 'Message an agent… try @Pixel';
  artboards.classList.toggle('pin-mode', mode === 'Pin');
  artboards.classList.toggle('annotate-mode', mode === 'Annotate');
  for (const button of document.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed', button.dataset.mode === mode);
}

function chooseTarget(event) {
  const target = event.target.closest('[data-target]');
  if (!target || mode === 'Interact') return false;
  pin = { board: target.closest('[data-board]').dataset.board, name: target.dataset.target };
  if (mode === 'Pin') {
    prompt.placeholder = 'Prompt for ' + pin.name;
    prompt.focus();
  } else {
    openModal('<h3>Add a room comment</h3><p id="comment-target"></p><textarea id="comment" aria-label="Comment"></textarea><div class="modal-actions"><button data-action="comment">Post comment</button></div>');
    find('#comment-target').textContent = pin.name;
    find('#comment').focus();
  }
  return true;
}

artboards.addEventListener('click', event => {
  if (chooseTarget(event)) return;
  const board = event.target.closest('[data-board]');
  if (!board) return;
  const id = board.dataset.board;
  const state = boardState(id);
  const item = event.target.closest('[data-item]');
  if (item) {
    const index = Number(item.dataset.item);
    if (state.claimed.has(index)) state.claimed.delete(index);
    else state.claimed.add(index);
    state.confirmations = 0;
    board.querySelector('.reconnect').textContent = '';
    item.setAttribute('aria-pressed', state.claimed.has(index));
    updateTotals(board, id);
  }
  if (event.target.dataset.action === 'sheet') {
    openModal(`<h3>Tax &amp; tip breakdown</h3><p>Based on the items you claimed.</p><div data-sheet="${id}">${detailFields(state, id)}</div>`);
  }
  if (event.target.dataset.action === 'confirm') {
    if (!state.claimed.size) return notify('Choose at least one item.');
    if (fixed && state.confirmations) return notify('This split is already confirmed.');
    state.confirmations++;
    board.querySelector('.reconnect').textContent = state.confirmations > 1 ? 'Duplicate confirmation recorded.' : 'Split confirmed.';
  }
});

artboards.addEventListener('keydown', event => {
  if (event.target.matches('[tabindex="0"][data-target]') && ['Enter', ' '].includes(event.key) && chooseTarget(event)) event.preventDefault();
});

function changeTip(event) {
  if (!event.target.matches('[data-tip]') || event.target.value === '') return;
  const id = event.target.closest('[data-board]')?.dataset.board || event.target.closest('[data-sheet]').dataset.sheet;
  const state = boardState(id);
  state.tip = Math.max(0, Math.min(100, Number(event.target.value)));
  event.target.value = state.tip;
  state.confirmations = 0;
  const board = artboards.querySelector(`[data-board="${id}"]`);
  board.querySelector('.reconnect').textContent = '';
  updateTotals(board, id);
  if (event.target.closest('[data-sheet]')) updateTotals(content, id);
}
artboards.addEventListener('change', changeTip);
content.addEventListener('change', changeTip);

find('#modes').addEventListener('click', event => {
  if (event.target.dataset.mode) setMode(event.target.dataset.mode);
});
find('#prompt-form').addEventListener('submit', event => {
  event.preventDefault();
  const text = prompt.value.trim();
  if (!text) return;
  if (pin) addNote(pin, text);
  else log('Room prompt · ' + text);
  const agent = text.match(/@(Atlas|Pixel|Chaos)\b/i)?.[1] || 'Atlas';
  notify(agent + ' acknowledged the scripted prompt.');
  prompt.value = '';
  pin = null;
  prompt.placeholder = 'Message an agent… try @Pixel';
});
for (const button of document.querySelectorAll('[data-agent]')) {
  button.onclick = () => {
    prompt.value = '@' + button.dataset.agent + ' ';
    prompt.focus();
  };
}
find('#attach').onclick = () => find('#attachment').click();
find('#attachment').onchange = event => {
  const file = event.target.files[0];
  if (file) {
    log('Screenshot reference · ' + file.name);
    notify('Screenshot reference added to the room.');
  }
  event.target.value = '';
};

for (const rule of document.querySelectorAll('.rule')) {
  rule.addEventListener('dragstart', event => {
    event.dataTransfer.setData('application/x-canvas-rule', rule.textContent);
  });
}
artboards.addEventListener('dragover', event => {
  if (event.target.closest('[data-target]') && event.dataTransfer.types.includes('application/x-canvas-rule')) event.preventDefault();
});
artboards.addEventListener('drop', event => {
  const target = event.target.closest('[data-target]');
  const rule = event.dataTransfer.getData('application/x-canvas-rule');
  if (!target || !rule) return;
  event.preventDefault();
  addNote({ board: target.closest('[data-board]').dataset.board, name: target.dataset.target }, rule);
});

function stopReplay() {
  clearInterval(replayTimer);
  replayTimer = undefined;
  find('#play').textContent = '▷ Replay session';
}

find('#play').onclick = () => {
  if (replayTimer) return stopReplay();
  setMode('Interact');
  fixed = false;
  selected = 'drawer';
  synthesisProposed = false;
  boards.clear();
  notes.clear();
  forks.length = 0;
  find('#activity').replaceChildren();
  go(0);
  find('#play').textContent = 'Ⅱ Pause replay';
  replayTimer = setInterval(() => {
    if (scene === 2) log('Maya and Leo chose Variant B.');
    if (scene === 3) {
      fixed = true;
      log('Chaos verified one confirmation per split.');
    }
    go(scene + 1);
    if (scene === scenes.length - 1) stopReplay();
  }, 4200);
};
history.oninput = () => { stopReplay(); go(Number(history.value), false); };
find('#back').onclick = () => { stopReplay(); go(scene - 1); };
find('#next').onclick = () => { stopReplay(); go(scene + 1); };
find('#restore').onclick = () => {
  stopReplay();
  boards.clear();
  notes.clear();
  selected = 'drawer';
  synthesisProposed = false;
  fixed = scene === 4;
  forks.length = 0;
  render();
  log('Restored scripted milestone · ' + scenes[scene][0]);
  notify('Restored ' + scenes[scene][0] + '.');
};
find('#fork').onclick = () => {
  const source = scene <= 1 ? 'base' : selected;
  const state = boardState(source);
  const id = 'fork-' + ++forkCount;
  boards.set(id, { ...state, claimed: new Set(state.claimed) });
  forks.push({ id, source });
  render();
  artboards.lastElementChild.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  log('Forked ' + scenes[scene][0] + '.');
};
find('#zoom-out').onclick = () => { zoom = Math.max(65, zoom - 10); render(); };
find('#zoom-in').onclick = () => { zoom = Math.min(155, zoom + 10); render(); };

function openHandoff() {
  openModal('<h3>Scripted handoff</h3><p id="handoff-summary"></p><div class="modal-actions"><button data-action="staging">Share staging link</button><button data-action="pr">Open engineering PR</button></div>');
  find('#handoff-summary').textContent = variants[selected].name + (fixed ? ' · QA fix applied.' : ' · QA fix pending.');
}
find('#ship').onclick = openHandoff;
find('#environment').onclick = () => openModal('<h3>Environment</h3><p>The receipt runs on mock data. Staging is represented in the scripted handoff.</p>');
find('#huddle').onclick = () => openModal('<h3>Scripted huddle</h3><p>Maya: “Let’s cap the group size at 20 people.”</p><p>Scribe suggests adding this rule to the room context.</p><button data-action="scribe">Add “Max 20 people”</button>');
for (const button of document.querySelectorAll('[data-follow]')) {
  button.onclick = () => {
    const name = button.dataset.follow;
    const index = name === 'Maya' ? 0 : artboards.children.length - 1;
    artboards.children[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    notify('Following ' + name + ' in the replay.');
  };
}

decision.addEventListener('click', event => {
  const { merge, action } = event.target.dataset;
  if (!merge && !action) return;
  stopReplay();
  if (merge) {
    selected = merge;
    log('Maya and Leo merged ' + variants[merge].name + '.');
    go(3);
  }
  if (action === 'advance') go(scene + 1);
  if (action === 'synthesize') {
    synthesisProposed = true;
    log('Atlas and Pixel proposed a compact summary with a drawer.');
    render();
  }
  if (action === 'fix') {
    fixed = true;
    for (const state of boards.values()) state.confirmations = Math.min(state.confirmations, 1);
    log('Chaos verified one confirmation per split.');
    render();
  }
  if (action === 'replay') {
    openModal('<h3>QA replay · Duplicate confirmation</h3><div class="replay"><strong>Friday dinner</strong><p id="replay-caption" role="status">0.0s · Confirm tapped</p><div class="replay-confirm">Confirm my split</div><ul id="replay-receipts"></ul></div>');
    const caption = find('#replay-caption');
    const receipts = find('#replay-receipts');
    setTimeout(() => { caption.textContent = '2.0s · Waiting for the receipt. Confirm tapped again.'; }, 2000);
    setTimeout(() => {
      caption.textContent = '5.0s · Two confirmations appear for the same split.';
      receipts.innerHTML = '<li>Split confirmed</li><li>Split confirmed · duplicate</li>';
    }, 5000);
  }
  if (action === 'diff') {
    openModal('<h3>Change summary</h3><p>Tax and tip follow the claimed subtotal.</p><p id="selected-change"></p><p id="qa-change"></p>');
    const changes = {
      accordion: 'The accordion reveals tax and tip controls inline.',
      drawer: 'The compact drawer keeps optional controls out of the main receipt.',
      synthesis: 'The receipt explains the split rule and puts controls in a drawer.',
    };
    find('#selected-change').textContent = changes[selected];
    find('#qa-change').textContent = fixed ? 'Repeat confirmations are ignored.' : 'The repeat confirmation fix is pending.';
  }
  if (action === 'ship') openHandoff();
});

content.addEventListener('click', event => {
  const { action } = event.target.dataset;
  if (action === 'comment') {
    const comment = find('#comment').value.trim();
    if (!comment || !pin) return;
    addNote(pin, 'Comment · ' + comment);
    pin = null;
    modal.close();
  }
  if (action === 'scribe') {
    if (!find('#scribe-rule')) {
      const rule = document.createElement('p');
      rule.id = 'scribe-rule';
      rule.className = 'context-card';
      rule.textContent = 'Max 20 people';
      document.querySelector('.context details:last-of-type').append(rule);
      log('Maya accepted the Scribe suggestion · Max 20 people.');
    }
    modal.close();
    notify('Added to Guardrails.');
  }
  if (action === 'staging' || action === 'pr') {
    log(action === 'staging' ? 'Simulated sharing a staging link.' : 'Simulated opening an engineering PR.');
    modal.close();
    notify('Recorded in the scripted handoff.');
  }
});

log(scenes[0][2]);
log(scenes[1][2]);
go(2);
