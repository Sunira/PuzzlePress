export type Direction = "horizontal" | "vertical" | "diagonalDown" | "diagonalUp";
export type Point = { row: number; column: number };
export type WordPlacement = { word: string; start: Point; end: Point; cells: Point[] };
export type WordSearchOptions = {
  rows: number; columns: number; words: string[]; directions: Direction[];
  allowOverlap: boolean; allowReverse: boolean; seed: string;
};
export type WordSearchResult = { type: "wordSearch"; grid: string[][]; placements: WordPlacement[]; requestedWords: string[]; seed: string };
export type Walls = { top: boolean; right: boolean; bottom: boolean; left: boolean };
export type MazeCell = { row: number; column: number; walls: Walls };
export type MazeResult = { type: "maze"; rows: number; columns: number; cells: MazeCell[][]; start: Point; finish: Point; solution: Point[]; seed: string };
export type ValidationReport = { valid: boolean; items: { label: string; value: string; ok: boolean }[] };

export class SeededRandom {
  private state: number;
  constructor(seed: string) {
    let hash = 2166136261;
    for (const char of seed) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
    this.state = hash >>> 0 || 1;
  }
  next() { this.state += 0x6d2b79f5; let t = this.state; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  int(max: number) { return Math.floor(this.next() * max); }
  shuffle<T>(source: T[]) { const items = [...source]; for (let i = items.length - 1; i > 0; i--) { const j = this.int(i + 1); [items[i], items[j]] = [items[j], items[i]]; } return items; }
}

export function normalizeWords(words: string[]) {
  return [...new Set(words.map(w => w.trim().toUpperCase().replace(/\s+/g, "")).filter(Boolean))];
}

const vectors: Record<Direction, Point> = {
  horizontal: { row: 0, column: 1 }, vertical: { row: 1, column: 0 },
  diagonalDown: { row: 1, column: 1 }, diagonalUp: { row: -1, column: 1 }
};

export function generateWordSearch(options: WordSearchOptions): WordSearchResult {
  if (options.rows < 5 || options.columns < 5 || options.rows > 40 || options.columns > 40) throw new Error("Grid dimensions must be between 5 and 40.");
  const words = normalizeWords(options.words);
  if (!words.length) throw new Error("Add at least one word.");
  if (words.some(w => !/^[A-Z]+$/.test(w))) throw new Error("Words may contain letters only.");
  if (!options.directions.length) throw new Error("Select at least one direction.");
  const longest = Math.max(options.rows, options.columns);
  if (words.some(w => w.length > longest)) throw new Error(`Every word must fit within ${longest} cells.`);
  const rng = new SeededRandom(options.seed);
  const grid = Array.from({ length: options.rows }, () => Array(options.columns).fill(""));
  const ordered = [...words].sort((a, b) => b.length - a.length);
  const placed: WordPlacement[] = [];
  const candidates = (word: string) => {
    const list: { cells: Point[]; letters: string }[] = [];
    for (const direction of options.directions) for (const reversed of options.allowReverse ? [false, true] : [false]) {
      const letters = reversed ? [...word].reverse().join("") : word;
      const delta = vectors[direction];
      for (let row = 0; row < options.rows; row++) for (let column = 0; column < options.columns; column++) {
        const cells = [...letters].map((_, index) => ({ row: row + delta.row * index, column: column + delta.column * index }));
        if (cells.every((p, i) => p.row >= 0 && p.row < options.rows && p.column >= 0 && p.column < options.columns && (!grid[p.row][p.column] || (options.allowOverlap && grid[p.row][p.column] === letters[i])))) list.push({ cells, letters });
      }
    }
    return rng.shuffle(list);
  };
  const solve = (index: number): boolean => {
    if (index === ordered.length) return true;
    const word = ordered[index];
    for (const candidate of candidates(word)) {
      const changed: Point[] = [];
      candidate.cells.forEach((p, i) => { if (!grid[p.row][p.column]) { grid[p.row][p.column] = candidate.letters[i]; changed.push(p); } });
      const answerCells = candidate.letters === word ? candidate.cells : [...candidate.cells].reverse();
      placed.push({ word, start: answerCells[0], end: answerCells[answerCells.length - 1], cells: answerCells });
      if (solve(index + 1)) return true;
      placed.pop(); changed.forEach(p => { grid[p.row][p.column] = ""; });
    }
    return false;
  };
  if (!solve(0)) throw new Error("These words cannot fit with the selected settings. Try a larger grid or more directions.");
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  grid.forEach(row => row.forEach((value, i) => { if (!value) row[i] = alphabet[rng.int(alphabet.length)]; }));
  return { type: "wordSearch", grid, placements: placed, requestedWords: words, seed: options.seed };
}

export function validateWordSearch(puzzle: WordSearchResult): ValidationReport {
  const rows = puzzle.grid.length, columns = puzzle.grid[0]?.length ?? 0;
  const dimensions = rows > 0 && puzzle.grid.every(row => row.length === columns);
  const letters = puzzle.grid.flat().every(cell => /^[A-Z]$/.test(cell));
  const coordinates = puzzle.placements.every(p => p.cells.every((cell, i) => puzzle.grid[cell.row]?.[cell.column] === p.word[i]));
  const allPlaced = puzzle.requestedWords.every(word => puzzle.placements.some(p => p.word === word));
  const items = [
    { label: "Grid size", value: `${rows} × ${columns}`, ok: dimensions },
    { label: "Total cells", value: String(rows * columns), ok: dimensions },
    { label: "Words placed", value: `${puzzle.placements.length} of ${puzzle.requestedWords.length}`, ok: allPlaced },
    { label: "Blank cells", value: String(puzzle.grid.flat().filter(c => !c).length), ok: letters },
    { label: "Answer coordinates", value: coordinates ? "Verified" : "Mismatch", ok: coordinates }
  ];
  return { valid: items.every(i => i.ok), items };
}

export function generateMaze(rows: number, columns: number, seed: string): MazeResult {
  if (rows < 5 || columns < 5 || rows > 50 || columns > 50) throw new Error("Maze dimensions must be between 5 and 50.");
  const rng = new SeededRandom(seed);
  const cells: MazeCell[][] = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => ({ row, column, walls: { top: true, right: true, bottom: true, left: true } })));
  const visited = Array.from({ length: rows }, () => Array(columns).fill(false));
  const startCell = { row: rng.int(rows), column: rng.int(columns) };
  const stack = [startCell]; visited[startCell.row][startCell.column] = true;
  const dirs = [
    { dr: -1, dc: 0, wall: "top", opposite: "bottom" }, { dr: 0, dc: 1, wall: "right", opposite: "left" },
    { dr: 1, dc: 0, wall: "bottom", opposite: "top" }, { dr: 0, dc: -1, wall: "left", opposite: "right" }
  ] as const;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const choices = rng.shuffle(dirs.filter(d => { const r = current.row + d.dr, c = current.column + d.dc; return r >= 0 && r < rows && c >= 0 && c < columns && !visited[r][c]; }));
    if (!choices.length) { stack.pop(); continue; }
    const d = choices[0], next = { row: current.row + d.dr, column: current.column + d.dc };
    cells[current.row][current.column].walls[d.wall] = false; cells[next.row][next.column].walls[d.opposite] = false;
    visited[next.row][next.column] = true; stack.push(next);
  }
  const start = { row: 0, column: rng.int(columns) }, finish = { row: rows - 1, column: rng.int(columns) };
  cells[start.row][start.column].walls.top = false; cells[finish.row][finish.column].walls.bottom = false;
  const solution = solveMaze(cells, start, finish);
  return { type: "maze", rows, columns, cells, start, finish, solution, seed };
}

export function solveMaze(cells: MazeCell[][], start: Point, finish: Point) {
  const queue: Point[] = [start], seen = new Set([`${start.row},${start.column}`]), parent = new Map<string, Point>();
  const moves = [{ dr: -1, dc: 0, wall: "top" }, { dr: 0, dc: 1, wall: "right" }, { dr: 1, dc: 0, wall: "bottom" }, { dr: 0, dc: -1, wall: "left" }] as const;
  while (queue.length) { const p = queue.shift()!; if (p.row === finish.row && p.column === finish.column) break; for (const m of moves) { const n = { row: p.row + m.dr, column: p.column + m.dc }, key = `${n.row},${n.column}`; if (!cells[p.row][p.column].walls[m.wall] && cells[n.row]?.[n.column] && !seen.has(key)) { seen.add(key); parent.set(key, p); queue.push(n); } } }
  const path = [finish]; let cursor = finish; while (cursor.row !== start.row || cursor.column !== start.column) { const prev = parent.get(`${cursor.row},${cursor.column}`); if (!prev) return []; path.push(prev); cursor = prev; } return path.reverse();
}

export function validateMaze(maze: MazeResult): ValidationReport {
  const { rows, columns, cells } = maze; let openings = 0, consistent = true, passages = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const w = cells[r][c].walls;
    if (r === 0 && !w.top) openings++; if (r === rows - 1 && !w.bottom) openings++; if (c === 0 && !w.left) openings++; if (c === columns - 1 && !w.right) openings++;
    if (c + 1 < columns) { if (w.right !== cells[r][c + 1].walls.left) consistent = false; if (!w.right) passages++; }
    if (r + 1 < rows) { if (w.bottom !== cells[r + 1][c].walls.top) consistent = false; if (!w.bottom) passages++; }
  }
  const reached = new Set<string>(), queue: Point[] = [{ row: 0, column: 0 }];
  while (queue.length) { const p = queue.shift()!, key = `${p.row},${p.column}`; if (reached.has(key)) continue; reached.add(key); const w = cells[p.row][p.column].walls; [[-1,0,w.top],[0,1,w.right],[1,0,w.bottom],[0,-1,w.left]].forEach(([dr,dc,wall]) => { const n = { row: p.row + Number(dr), column: p.column + Number(dc) }; if (!wall && cells[n.row]?.[n.column] && !reached.has(`${n.row},${n.column}`)) queue.push(n); }); }
  const items = [
    { label: "Grid size", value: `${rows} × ${columns}`, ok: cells.length === rows && cells.every(r => r.length === columns) },
    { label: "Reachable cells", value: `${reached.size} of ${rows * columns}`, ok: reached.size === rows * columns },
    { label: "Exterior openings", value: String(openings), ok: openings === 2 },
    { label: "Wall consistency", value: consistent ? "Verified" : "Mismatch", ok: consistent },
    { label: "Unique solution", value: passages === rows * columns - 1 && maze.solution.length ? "Yes" : "No", ok: passages === rows * columns - 1 && maze.solution.length > 0 }
  ];
  return { valid: items.every(i => i.ok), items };
}
