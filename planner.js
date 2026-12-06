// AisleGuide planner: everything that is not drawing or buttons.
// Grid cells are [row, col]. '#' is a shelf (blocked), '.' is floor.

const MAP = [
  '...............',
  '.######.######.',
  '...............',
  '.######.######.',
  '...............',
  '.######.######.',
  '...............',
  '.######.######.',
  '...............',
];
const DOCK = [8, 0];
// each item is picked from the floor cell next to its shelf
const ITEMS = [
  { name: 'Batteries', cell: [2, 3] },
  { name: 'Tape', cell: [0, 10] },
  { name: 'Gloves', cell: [4, 12] },
  { name: 'Labels', cell: [6, 4] },
  { name: 'Water', cell: [2, 11] },
  { name: 'Cables', cell: [6, 9] },
  { name: 'Rope', cell: [4, 2] },
  { name: 'Flashlight', cell: [8, 13] },
];

// heading: 0 north (up), 1 east, 2 south, 3 west
const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1];
const key = (r, c) => r * 100 + c;

function isFree(r, c, blocked) {
  return r >= 0 && r < MAP.length && c >= 0 && c < MAP[0].length && MAP[r][c] === '.' && !blocked.has(key(r, c));
}

function rebuild(cameFrom, end) {
  const path = [end];
  let k = key(end[0], end[1]);
  while (cameFrom.has(k)) { const p = cameFrom.get(k); path.push(p); k = key(p[0], p[1]); }
  return path.reverse();
}

// ---------- A* ----------
// Always expands the open cell with the smallest f = g + h,
//   g = steps taken from the start, h = Manhattan distance to the goal.
// On a 4-way grid Manhattan distance never overestimates, so the first time
// the goal is taken off the open list its path is a shortest one.
function astar(start, goal, blocked) {
  const h = (r, c) => Math.abs(r - goal[0]) + Math.abs(c - goal[1]);
  const g = new Map([[key(...start), 0]]);
  const cameFrom = new Map();
  const open = [[start[0], start[1]]];
  const closed = new Set();
  let expanded = 0;
  while (open.length) {
    // pick the lowest f by a simple scan (the grid is small; a heap would make this O(log n))
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      const [r, c] = open[i], [br, bc] = open[bi];
      if (g.get(key(r, c)) + h(r, c) < g.get(key(br, bc)) + h(br, bc)) bi = i;
    }
    const [r, c] = open.splice(bi, 1)[0];
    if (closed.has(key(r, c))) continue;
    closed.add(key(r, c));
    expanded++;
    if (r === goal[0] && c === goal[1]) return { path: rebuild(cameFrom, [r, c]), expanded };
    for (let d = 0; d < 4; d++) {
      const nr = r + DR[d], nc = c + DC[d];
      if (!isFree(nr, nc, blocked) || closed.has(key(nr, nc))) continue;
      const ng = g.get(key(r, c)) + 1;
      if (ng < (g.get(key(nr, nc)) ?? Infinity)) {
        g.set(key(nr, nc), ng);
        cameFrom.set(key(nr, nc), [r, c]);
        open.push([nr, nc]);
      }
    }
  }
  return { path: null, expanded };
}

// ---------- BFS, only to compare how many cells each search looks at ----------
function bfs(start, goal, blocked) {
  const seen = new Set([key(...start)]);
  const cameFrom = new Map();
  const queue = [start];
  let expanded = 0;
  while (queue.length) {
    const [r, c] = queue.shift();
    expanded++;
    if (r === goal[0] && c === goal[1]) return { path: rebuild(cameFrom, [r, c]), expanded };
    for (let d = 0; d < 4; d++) {
      const nr = r + DR[d], nc = c + DC[d];
      if (isFree(nr, nc, blocked) && !seen.has(key(nr, nc))) {
        seen.add(key(nr, nc));
        cameFrom.set(key(nr, nc), [r, c]);
        queue.push([nr, nc]);
      }
    }
  }
  return { path: null, expanded };
}

// ---------- order of picks: greedy nearest next item ----------
// From where you stand, go to the item with the shortest A* path, repeat, then return to the dock.
// Fast and simple, but not always the shortest total route (that is the travelling salesman problem).
function planRoute(pickNames, blocked) {
  let here = DOCK;
  let remaining = ITEMS.filter(it => pickNames.includes(it.name));
  const legs = [];
  let expandedA = 0, expandedB = 0;
  const unreachable = [];
  while (remaining.length) {
    let best = null;
    for (const it of remaining) {
      const res = astar(here, it.cell, blocked);
      expandedA += res.expanded;
      expandedB += bfs(here, it.cell, blocked).expanded;
      if (res.path && (!best || res.path.length < best.path.length)) best = { item: it, path: res.path };
      if (!res.path) unreachable.push(it.name);
    }
    if (!best) break;
    legs.push({ to: best.item.name, path: best.path });
    here = best.item.cell;
    remaining = remaining.filter(it => it !== best.item && !unreachable.includes(it.name));
  }
  const back = astar(here, DOCK, blocked);
  expandedA += back.expanded;
  expandedB += bfs(here, DOCK, blocked).expanded;
  if (back.path) legs.push({ to: 'Dock', path: back.path });
  const steps = legs.reduce((s, l) => s + l.path.length - 1, 0);
  return { legs, steps, expandedA, expandedB, unreachable: [...new Set(unreachable)] };
}

// ---------- turn a path into spoken directions ----------
// Consecutive moves in the same direction become one "go forward n".
// A change of direction becomes a turn relative to where the walker is facing.
function toInstructions(legs, heading = 0) {
  const out = [];
  for (const leg of legs) {
    const p = leg.path;
    let i = 1;
    while (i < p.length) {
      const d = DR.findIndex((dr, k) => dr === p[i][0] - p[i - 1][0] && DC[k] === p[i][1] - p[i - 1][1]);
      let n = 0;
      while (i < p.length && p[i][0] - p[i - 1][0] === DR[d] && p[i][1] - p[i - 1][1] === DC[d]) { n++; i++; }
      const turn = (d - heading + 4) % 4;
      const turnText = ['', 'Turn right, then ', 'Turn around, then ', 'Turn left, then '][turn];
      const fwd = `go forward ${n} ${n === 1 ? 'step' : 'steps'}.`;
      out.push({ text: turn ? turnText + fwd : fwd[0].toUpperCase() + fwd.slice(1), at: p[i - 1] });
      heading = d;
    }
    out.push({ text: leg.to === 'Dock' ? 'You are back at the dock.' : `Pick up ${leg.to}.`, at: p[p.length - 1] });
  }
  return out;
}

if (typeof module !== 'undefined') module.exports = { MAP, DOCK, ITEMS, key, astar, bfs, planRoute, toInstructions };
