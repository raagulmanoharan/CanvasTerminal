const find = selector => document.querySelector(selector);
const canvas = find('#canvas');
const world = find('#world');
const dialog = find('#create-dialog');
const storageKey = 'canvas-terminal.workspaces.v1';
const nodeWidth = 320;
const nodeHeight = 180;

let workspaces = [];
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) workspaces = saved;
} catch {
  // A fresh canvas still works when browser storage is unavailable.
}
let camera = { x: 0, y: 0, scale: 1 };
let overviewCamera;
let active = null;
let drag;

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(workspaces));
  } catch {
    // The current session can continue without persistent storage.
  }
}

function paintCamera() {
  world.style.transform = `translate(${camera.x}px,${camera.y}px) scale(${camera.scale})`;
  const grid = 22 * camera.scale;
  const spacing = grid < 14 ? grid * Math.ceil(14 / grid) : grid;
  canvas.style.backgroundSize = `${spacing}px ${spacing}px`;
  canvas.style.backgroundPosition = `${camera.x % spacing}px ${camera.y % spacing}px`;
  find('#zoom').textContent = Math.round(camera.scale * 100) + '%';
}

function fitAll() {
  if (!workspaces.length) {
    camera = { x: 0, y: 0, scale: 1 };
  } else {
    const left = Math.min(...workspaces.map(workspace => workspace.x));
    const top = Math.min(...workspaces.map(workspace => workspace.y));
    const right = Math.max(...workspaces.map(workspace => workspace.x)) + nodeWidth;
    const bottom = Math.max(...workspaces.map(workspace => workspace.y)) + nodeHeight;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const scale = Math.max(.01, Math.min(1, (width - 28) / (right - left), (height - 28) / (bottom - top)));
    camera = { x: width / 2 - (left + right) * scale / 2, y: height / 2 - (top + bottom) * scale / 2, scale };
  }
  paintCamera();
}

function render() {
  const sidebar = find('#workspace-list');
  sidebar.replaceChildren();
  world.replaceChildren();
  for (const workspace of workspaces) {
    const item = document.createElement('button');
    item.className = 'workspace-item';
    item.innerHTML = '<span class="workspace-dot" aria-hidden="true"></span><span></span>';
    item.lastElementChild.textContent = workspace.name;
    item.title = workspace.name;
    if (active === workspace) item.setAttribute('aria-current', 'page');
    item.onclick = () => focusWorkspace(workspace);
    sidebar.append(item);

    const node = document.createElement('button');
    node.className = 'node';
    node.dataset.workspace = workspace.id;
    node.style.left = workspace.x + 'px';
    node.style.top = workspace.y + 'px';
    node.setAttribute('aria-label', 'Zoom into ' + workspace.name);
    node.innerHTML = '<span class="node-title"><i class="workspace-dot" aria-hidden="true"></i><span></span></span><span class="node-panes" aria-hidden="true"><span>Conversation</span><span>Preview</span></span>';
    node.querySelector('.node-title span').textContent = workspace.name;
    node.onclick = () => focusWorkspace(workspace);
    world.append(node);
  }

  find('#sidebar-empty').hidden = Boolean(workspaces.length);
  find('#empty').hidden = Boolean(workspaces.length);
  world.hidden = Boolean(active);
  canvas.classList.toggle("focused", Boolean(active));
  find('#detail').hidden = !active;
  if (active) find('#overview').removeAttribute('aria-current');
  else find('#overview').setAttribute('aria-current', 'page');
  find('#active-name').hidden = !active;
  find('#active-name').textContent = active?.name || '';
  find('#hint').textContent = active ? 'Esc to return to canvas' : 'Drag to pan · Scroll to zoom';
  find('#plus').disabled = Boolean(active);
  if (active) renderMessages();
  paintCamera();
}

function renderMessages() {
  const list = find('#messages');
  if (!active.messages.length) {
    list.innerHTML = '<p>No messages yet</p>';
    return;
  }
  list.replaceChildren(...active.messages.map(text => {
    const item = document.createElement('div');
    item.className = 'message-item';
    item.textContent = text;
    return item;
  }));
  list.scrollTop = list.scrollHeight;
}

function focusWorkspace(workspace) {
  if (active === workspace) return;
  if (!active) overviewCamera = { ...camera };
  active = workspace;
  const scale = Math.max(.2, Math.min((canvas.clientWidth - 24) / nodeWidth, (canvas.clientHeight - 24) / nodeHeight));
  camera = { x: (canvas.clientWidth - nodeWidth * scale) / 2 - workspace.x * scale, y: (canvas.clientHeight - nodeHeight * scale) / 2 - workspace.y * scale, scale };
  find('#message').value = '';
  render();
  canvas.focus({ preventScroll: true });
}

function overview() {
  if (active) {
    active = null;
    camera = overviewCamera;
  }
  render();
  canvas.focus({ preventScroll: true });
}

function zoomBy(factor, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
  if (active) {
    if (factor < 1) overview();
    return;
  }
  const scale = Math.max(.05, Math.min(5, camera.scale * factor));
  const worldX = (x - camera.x) / camera.scale;
  const worldY = (y - camera.y) / camera.scale;
  camera = { x: x - worldX * scale, y: y - worldY * scale, scale };
  if (factor > 1 && scale >= 2.25) {
    const target = workspaces.find(workspace => worldX >= workspace.x && worldX <= workspace.x + nodeWidth && worldY >= workspace.y && worldY <= workspace.y + nodeHeight);
    if (target) {
      focusWorkspace(target);
      return;
    }
  }
  paintCamera();
}

canvas.addEventListener('wheel', event => {
  if (event.target.closest('textarea, .messages')) return;
  event.preventDefault();
  const { left, top } = canvas.getBoundingClientRect();
  const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
  zoomBy(Math.exp(Math.max(-.45, Math.min(.45, -delta * .002))), event.clientX - left, event.clientY - top);
}, { passive: false });

canvas.addEventListener('pointerdown', event => {
  if (active || event.button !== 0 || event.target.closest('button, .empty')) return;
  drag = { id: event.pointerId, x: event.clientX - camera.x, y: event.clientY - camera.y };
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  camera.x = event.clientX - drag.x;
  camera.y = event.clientY - drag.y;
  paintCamera();
});
canvas.addEventListener('lostpointercapture', () => {
  drag = null;
  canvas.classList.remove('dragging');
});
canvas.addEventListener('keydown', event => {
  if (event.target !== canvas || active) return;
  const directions = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] };
  if (!directions[event.key]) return;
  event.preventDefault();
  const [x, y] = directions[event.key];
  camera.x += x;
  camera.y += y;
  paintCamera();
});

for (const button of document.querySelectorAll('[data-create]')) {
  button.onclick = () => {
    find('#create-form').reset();
    dialog.showModal();
  };
}
find('#cancel').onclick = () => dialog.close();
find('#create-form').onsubmit = event => {
  event.preventDefault();
  const name = find('#workspace-name').value.trim();
  if (!name) return;
  const index = workspaces.length;
  const workspace = { id: String(index), name, x: index % 3 * 370, y: Math.floor(index / 3) * 225, messages: [] };
  workspaces.push(workspace);
  save();
  dialog.close();
  overview();
  fitAll();
};
find('#message-form').onsubmit = event => {
  event.preventDefault();
  const field = find('#message');
  const text = field.value.trim();
  if (!active || !text) return;
  active.messages.push(text);
  field.value = '';
  save();
  renderMessages();
  field.focus();
};

find('#overview').onclick = overview;
find('#breadcrumb').onclick = overview;
find('#minus').onclick = () => zoomBy(1 / 1.25);
find('#plus').onclick = () => zoomBy(1.25);
find('#fit').onclick = () => {
  overview();
  fitAll();
};
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && active && !dialog.open) overview();
});
new ResizeObserver(() => {
  if (active) return;
  if (workspaces.length && world.childElementCount === 0) fitAll();
  else paintCamera();
}).observe(canvas);

render();
fitAll();
