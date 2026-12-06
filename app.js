// AisleGuide page: drawing, clicks and speech. The planning itself is in planner.js.

const $ = id => document.getElementById(id);
const canvas = $('map'), g = canvas.getContext('2d');
const ROWS = MAP.length, COLS = MAP[0].length, S = canvas.width / COLS; // cell size in pixels
const blocked = new Set();
let plan = null, steps = [], current = -1;

// ---------- pick list ----------
$('items').innerHTML = ITEMS.map((it, i) =>
  `<label><input type="checkbox" value="${it.name}" ${i < 3 ? 'checked' : ''}> ${it.name}</label>`).join('');
const picked = () => [...document.querySelectorAll('#items input:checked')].map(i => i.value);

// ---------- drawing ----------
function cell(r, c, color, inset = 0) { g.fillStyle = color; g.fillRect(c * S + inset, r * S + inset, S - 2 * inset, S - 2 * inset); }

function draw() {
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    cell(r, c, MAP[r][c] === '#' ? '#CBD5E1' : '#FFFFFF');
    g.strokeStyle = '#EEF1F6'; g.strokeRect(c * S, r * S, S, S);
  }
  for (const k of blocked) cell(Math.floor(k / 100), k % 100, '#B42318', 4);
  if (plan) {
    g.strokeStyle = '#3B82F6'; g.lineWidth = 5; g.lineJoin = 'round';
    g.beginPath();
    plan.legs.forEach(l => l.path.forEach(([r, c], i) => {
      const x = c * S + S / 2, y = r * S + S / 2;
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }));
    g.stroke();
  }
  g.font = `${Math.round(S * 0.32)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const it of ITEMS) {
    const on = picked().includes(it.name);
    cell(it.cell[0], it.cell[1], on ? '#B8860B' : '#F3E3B5', 6);
    g.fillStyle = on ? '#FFFFFF' : '#8A6508';
    g.fillText(it.name[0], it.cell[1] * S + S / 2, it.cell[0] * S + S / 2);
  }
  cell(DOCK[0], DOCK[1], '#1B2A4A', 4);
  g.fillStyle = '#fff'; g.fillText('D', DOCK[1] * S + S / 2, DOCK[0] * S + S / 2);
  const me = current >= 0 ? steps[current].at : DOCK;
  g.fillStyle = '#16A34A'; g.beginPath(); g.arc(me[1] * S + S / 2, me[0] * S + S / 2, S * 0.22, 0, Math.PI * 2); g.fill();
}

// ---------- planning ----------
function replan() {
  const names = picked();
  if (!names.length) { plan = null; steps = []; renderSteps(); $('stats').textContent = 'Choose at least one item.'; draw(); return; }
  plan = planRoute(names, blocked);
  steps = toInstructions(plan.legs);
  current = -1;
  renderSteps();
  const saved = plan.expandedB ? Math.round(100 * (1 - plan.expandedA / plan.expandedB)) : 0;
  $('stats').innerHTML =
    `Route: <b>${plan.steps} steps</b>, order ${plan.legs.map(l => l.to).join(' → ')}.<br>` +
    `Cells examined: <b>A* ${plan.expandedA}</b> vs BFS ${plan.expandedB} (${saved}% fewer).` +
    (plan.unreachable.length ? `<br><b>Can't reach:</b> ${plan.unreachable.join(', ')}. A pallet blocks every way there.` : '');
  draw();
}

function renderSteps() {
  $('steps').innerHTML = steps.map((s, i) => `<li class="${i < current ? 'done' : i === current ? 'now' : ''}">${s.text}</li>`).join('');
  ['nextBtn', 'allBtn', 'resetBtn'].forEach(id => { $(id).disabled = !steps.length; });
  $('nextBtn').textContent = current >= steps.length - 1 && steps.length ? 'Done' : 'Speak next step';
}

// ---------- speech ----------
function say(text) {
  if (!$('voiceChk').checked || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

// ---------- controls ----------
canvas.addEventListener('click', e => {
  const rect = canvas.getBoundingClientRect();
  const c = Math.floor((e.clientX - rect.left) / rect.width * COLS);
  const r = Math.floor((e.clientY - rect.top) / rect.height * ROWS);
  if (MAP[r]?.[c] !== '.') return;
  if (r === DOCK[0] && c === DOCK[1]) return;
  if (ITEMS.some(it => it.cell[0] === r && it.cell[1] === c)) return;
  const k = key(r, c);
  blocked.has(k) ? blocked.delete(k) : blocked.add(k);
  if (plan) replan(); else draw();
});
$('items').addEventListener('change', () => (plan ? replan() : draw()));
$('planBtn').addEventListener('click', replan);
$('clearBtn').addEventListener('click', () => { blocked.clear(); plan ? replan() : draw(); });
$('nextBtn').addEventListener('click', () => {
  if (current >= steps.length - 1) return;
  current++;
  say(steps[current].text);
  renderSteps(); draw();
});
$('allBtn').addEventListener('click', () => say(steps.map(s => s.text).join(' ')));
$('resetBtn').addEventListener('click', () => { current = -1; renderSteps(); draw(); });

draw();
