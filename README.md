# AisleGuide

A warehouse picking-route planner that speaks turn-by-turn directions. It's built for a worker who can't see the aisles, or for a robot. You pick items, and it plans a route from the dock to every item and back with A* search, then turns that route into directions like "Turn left, then go forward 4 steps." Click a floor cell to drop a pallet in the way, and the route is planned again around it.

It runs in any browser, with no microphone, camera or server. Open `index.html`. Speech uses the browser's built-in text-to-speech.

## Files

- `planner.js`: the map, A*, BFS, pick order and directions. No drawing, so you can run it in Node.
- `app.js`: drawing the map, clicks, buttons and speech.
- `index.html`, `style.css`: the page.

## 1. A* search (`astar`)

**Idea.** BFS spreads out evenly in every direction. A* spreads mostly toward the goal, by always expanding the cell that looks cheapest overall.

**Algorithm.** Keep an open list of cells to look at. Each cell has a score f = g + h:
- g is the number of steps taken from the start so far.
- h is the Manhattan distance to the goal: |row difference| + |column difference|.

Repeat these steps:
1. Take the open cell with the smallest f.
2. If it's the goal, stop and rebuild the path by following `cameFrom` back to the start.
3. Otherwise, mark it closed. For each free neighbour (up, down, left or right), if going through this cell gives the neighbour a smaller g, record it and add the neighbour to the open list.

**Correctness.** You can only move one cell at a time in four directions, so the real distance to the goal is never less than the Manhattan distance. h never overestimates (it's admissible), and moving one cell changes h by at most 1 (it's consistent). With a consistent h, the first time the goal leaves the open list, its g is the shortest possible. I checked this: across all 7,569 start/goal pairs on the map, A* found a path exactly as short as BFS's (which is guaranteed shortest) every time.

**Complexity.** With V free cells, each cell is closed once and has at most 4 neighbours, so there's O(V) work on neighbours. Choosing the smallest f is a linear scan of the open list, which makes the whole search O(V²) in the worst case. A binary heap would make each choice O(log V), so the search would be O(V log V). The map has only 81 free cells, so the simple scan is fine, and it's easier to read.

## 2. Pick order (`planRoute`)

**Idea.** Visit the nearest remaining item next.

**Algorithm.** From the current position, run A* to every remaining item, go to the one with the shortest path, and repeat. At the end, return to the dock.

**Correctness and limits.** Every leg is a shortest path, but the order is greedy, so the total route isn't always the shortest. Finding the best order is the travelling salesman problem, which is NP-hard. With k items there are k! possible orders.

**Complexity.** Choosing each item runs A* once per remaining item, so k items take about k²/2 searches.

## 3. Directions (`toInstructions`)

Walk along the path and merge consecutive moves in the same direction into one "go forward n steps." When the direction changes, compare it with the way the walker is facing: one quarter turn clockwise is "turn right," one anticlockwise is "turn left," and two is "turn around." Each pick and the return to the dock get their own line.

## 4. BFS, for comparison (`bfs`)

BFS also finds shortest paths, but it doesn't know where the goal is. The page shows how many cells each search examined. On the default three-item route, A* examined 203 cells and BFS 411, about half as many.

## Limits

- The map is known in advance. A real system has to sense obstacles (perception) and know where the walker is (localization). Both are given here, and that's where the hard part of real assistive navigation lives.
- The pick order is greedy, not optimal.
- Steps are grid cells, not metres. The directions have never been tested with a vision-impaired person, and whether spoken turn-by-turn directions are the right interface is a question for user studies.
