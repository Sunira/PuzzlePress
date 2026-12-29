import * as QRCode from "qrcode";

export type Direction = "horizontal" | "vertical" | "diagonalDown" | "diagonalUp" | "left" | "up" | "nw" | "sw";
export type Point = { row: number; column: number };
export type WordPlacement = { word: string; start: Point; end: Point; cells: Point[] };
export type WordSearchOptions = {
  rows: number; columns: number; words: string[]; directions: Direction[];
  legacy?:boolean; blocked?: string[]; level?: 'easy'|'medium'|'hard'; allowOverlap: boolean; allowReverse: boolean; seed: string;
};
export type WordSearchResult = { type: "wordSearch"; extras:WordPlacement[]; originals:string[]; grid: string[][]; placements: WordPlacement[]; requestedWords: string[]; displayWords: string[]; seed: string };
export type Walls = { top: boolean; right: boolean; bottom: boolean; left: boolean };
export type MazeCell = { row: number; column: number; walls: Walls };
export type MazeResult = { startSide: keyof Walls; finishSide: keyof Walls; type: "maze"; rows: number; columns: number; cells: MazeCell[][]; start: Point; finish: Point; solution: Point[]; seed: string };
export type QRPayloadType = "url" | "vcard" | "sms" | "email";
export const QR_ICON_IDS = ["none","alarmSmoke","ambulance","anchor","arrowsUpFromLine","backpack","baggageClaim","bath","bike","binoculars","bookImage","briefcaseBusiness","briefcaseConveyorBelt","briefcaseMedical","briefcase","busFront","bus","cableCar","carFront","carTaxiFront","car","caravan","cigaretteOff","cigarette","circleGauge","circleParkingOff","circleParking","compass","conciergeBell","container","doorClosed","doorOpen","fireExtinguisher","forklift","fuel","gauge","heater","hospital","hotel","luggage","mapPinCheckInside","mapPinCheck","mapPinHouse","mapPinMinusInside","mapPinMinus","mapPinOff","mapPinPlusInside","mapPinPlus","mapPinXInside","mapPinX","mapPin","mapPinned","octagonMinus","parkingMeter","planeLanding","planeTakeoff","plane","pyramid","railSymbol","receiptCent","receiptEuro","receiptIndianRupee","receiptJapaneseYen","receiptPoundSterling","receiptRussianRuble","receiptSwissFranc","receiptText","receipt","sailboat","shell","shipWheel","ship","showerHead","squareM","squareParkingOff","squareParking","tentTree","tent","ticketCheck","ticketMinus","ticketPercent","ticketPlus","ticketSlash","ticketX","ticket","ticketsPlane","tickets","towerControl","tractor","trafficCone","trainFrontTunnel","trainFront","trainTrack","tramFront","truck","utensilsCrossed","utensils","vault","volleyball","washingMachine","link","globe","mail","phone","calendar","heart","star","camera","flame"] as const;
export type QRIcon = (typeof QR_ICON_IDS)[number];
export type QRCodeOptions = {
  payloadType: QRPayloadType; url: string; contactName: string; contactCompany: string; contactTitle: string; contactPhone: string; contactEmail: string; contactWebsite: string; contactAddress: string;
  smsPhone: string; smsMessage: string; emailTo: string; emailSubject: string; emailBody: string;
  foreground: string; background: string; errorCorrection: "M" | "Q" | "H"; icon: QRIcon; iconColor: string; iconSize: number;
};
export type QRCodeResult = { type: "qrCode"; payload: string; modules: boolean[][]; version: number; moduleCount: number; options: QRCodeOptions };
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

function wordLabels(words: string[]) {
  const labels = new Map<string, string>();
  for (const input of words) {
    const label = input.trim().toUpperCase().replace(/\s+/g, " ");
    const letters = label.replaceAll(" ", "");
    if (letters && !labels.has(letters)) labels.set(letters, label);
  }
  return labels;
}

export function normalizeWords(words: string[]) {
  return [...wordLabels(words).keys()];
}

export const vectors: Record<Direction, Point> = {
  left:{row:0,column:-1}, up:{row:-1,column:0}, nw:{row:-1,column:-1}, sw:{row:1,column:-1},
  horizontal: { row: 0, column: 1 }, vertical: { row: 1, column: 0 },
  diagonalDown: { row: 1, column: 1 }, diagonalUp: { row: -1, column: 1 }
};

function pathKey(p:WordPlacement) {
  const key=(c:Point)=>c.row*40+c.column;
  return p.word+":"+[key(p.start),key(p.end)].sort().join("/");
}

// Scan all eight readings, counting a palindrome on one path only once.
function scan(grid:string[][], words:string[], placements:WordPlacement[]) {
  const seen=new Set(placements.map(pathKey));
  const matches:WordPlacement[]=[];
  const byFirst=new Map<string,string[]>();
  for(const word of words) byFirst.set(word[0],[...(byFirst.get(word[0])??[]),word]);
  grid.forEach((line,r)=>line.forEach((letter,c)=>{
    for(const word of byFirst.get(letter)??[]) for(const d of Object.values(vectors)){
      let i=1;
      while(i<word.length && grid[r+i*d.row]?.[c+i*d.column]===word[i]) i++;
      if(i!==word.length) continue;
      const cells=Array.from(word,(_,j)=>({row:r+j*d.row,column:c+j*d.column}));
      const p={word,cells,start:cells[0],end:cells[cells.length-1]};
      const key=pathKey(p);
      if(!seen.has(key)){seen.add(key);matches.push(p);}
    }
  }));
  return matches;
}

export function generateWordSearch(options: WordSearchOptions): WordSearchResult {
  if (!options.seed.trim()) throw new Error("Enter a seed.");
  if (!Number.isInteger(options.rows)||!Number.isInteger(options.columns)||options.rows < 5 || options.columns < 5 || options.rows > 40 || options.columns > 40) throw new Error("Grid dimensions must be between 5 and 40.");
  const labels = wordLabels(options.words);
  const words = [...labels.keys()];
  if (!words.length) throw new Error("Add at least one word.");
  if (words.some(w => !/^[A-Z]+$/.test(w))) throw new Error("Words may contain letters only.");
  if (!options.directions.length) throw new Error("Select at least one direction.");
  const longest = Math.max(options.rows, options.columns);
  if (words.some(w => w.length > longest)) throw new Error(`Every word must fit within ${longest} cells.`);
  if(!options.allowOverlap && words.join("").length>options.rows*options.columns)
    throw new Error("Too many letters. Increase the grid or enable overlap.");
  const blocked=normalizeWords(options.blocked??[]);
  if(blocked.some(b=>words.some(w=>w.includes(b)||[...w].reverse().join("").includes(b))))
    throw new Error("A listed word contains a blocked term. Edit the list or filter.");
  const originals=new Map<string,string>();
  for(const raw of options.words){
    const label=raw.trim().replace(/\s+/g," ");
    const key=label.toUpperCase().replaceAll(" ","");
    if(!originals.has(key)) originals.set(key,label);
  }
  const rng = new SeededRandom(options.seed);
  const grid = Array.from({ length: options.rows }, () => Array(options.columns).fill(""));
  const ordered = [...words].sort((a, b) => b.length - a.length);
  const placed: WordPlacement[] = [];
  let budget=2_000_000;
  const candidates = (word: string) => {
    budget-=options.rows*options.columns*options.directions.length*(options.allowReverse?2:1);
    if(budget<0) throw new Error("Search limit reached. Try a larger grid or more directions.");
    const list: { cells: Point[]; letters: string }[] = [];
    for (const direction of options.directions) for (const reversed of options.allowReverse ? [false, true] : [false]) {
      const letters = reversed ? [...word].reverse().join("") : word;
      const delta = vectors[direction];
      for (let row = 0; row < options.rows; row++) for (let column = 0; column < options.columns; column++) {
        const last=word.length-1;
        if(!grid[row+last*delta.row] || column+last*delta.column<0 || column+last*delta.column>=options.columns) continue;
        const cells = [...letters].map((_, index) => ({ row: row + delta.row * index, column: column + delta.column * index }));
        if (cells.every((p, i) => p.row >= 0 && p.row < options.rows && p.column >= 0 && p.column < options.columns && (!grid[p.row][p.column] || (options.allowOverlap && grid[p.row][p.column] === letters[i])))) list.push({ cells, letters });
      }
    }
    const shuffled=rng.shuffle(list);
    if(!options.level || options.level==="easy") return shuffled;
    const rank=(p:typeof list[number])=>{
      const a=p.cells[0], b=p.cells[p.cells.length-1];
      const backwards=b.column<a.column || (b.column===a.column&&b.row<a.row);
      const diagonal=a.column!==b.column && a.row!==b.row;
      const overlap=p.cells.some(c=>grid[c.row][c.column]);
      return Number(diagonal && placed.length%3===0)+Number(options.level==="hard" && backwards && placed.length%2===0)+Number(overlap && placed.length% (options.level==="hard"?2:4)===1);
    };
    return shuffled.map(p=>({p,score:rank(p)})).sort((a,b)=>b.score-a.score).map(x=>x.p);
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
  const fixed=grid.map(row=>row.map(Boolean));
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  grid.forEach(row => row.forEach((value, i) => { if (!value) row[i] = alphabet[rng.int(alphabet.length)]; }));
  const terms=[...words,...blocked];
  let extras=scan(grid,terms,placed);
  for(let round=0;!options.legacy&&round<24;round++){
    let changed=false;
    for(const hit of extras){
      const cell=hit.cells.find(p=>!fixed[p.row][p.column]);
      if(!cell) continue;
      grid[cell.row][cell.column]=alphabet[rng.int(26)];
      changed=true;
    }
    if(!changed) break;
    extras=scan(grid,terms,placed);
  }
  if(extras.some(p=>blocked.includes(p.word))) throw new Error("Blocked term in grid. Try a new seed.");
  return { type: "wordSearch", extras, originals:words.map(w=>originals.get(w)!), grid, placements: placed, requestedWords: words, displayWords: [...labels.values()], seed: options.seed };
}

export function validateWordSearch(puzzle: WordSearchResult): ValidationReport {
  const rows = puzzle.grid.length, columns = puzzle.grid[0]?.length ?? 0;
  const dimensions = rows > 0 && puzzle.grid.every(row => row.length === columns);
  const letters = puzzle.grid.flat().every(cell => /^[A-Z]$/.test(cell));
  const hits=[...puzzle.placements,...puzzle.extras];
  const coordinates = hits.every(p=>{
    if(!p.cells.length || p.cells.length!==p.word.length) return false;
    const dr=Math.sign(p.end.row-p.start.row), dc=Math.sign(p.end.column-p.start.column);
    return Number.isInteger(p.start.row)&&Number.isInteger(p.start.column)&&(p.word.length===1 || dr!==0 || dc!==0) && p.cells.every(({row,column},i)=>
      row===p.start.row+i*dr && column===p.start.column+i*dc &&
      (i!==p.word.length-1 || row===p.end.row && column===p.end.column) &&
      puzzle.grid[row]?.[column]===p.word[i]);
  });
  const actual=scan(puzzle.grid,puzzle.requestedWords,[]);
  const keys=new Set(hits.map(pathKey));
  const allPlaced=actual.length===hits.length && keys.size===hits.length && actual.every(p=>keys.has(pathKey(p))) &&
    puzzle.requestedWords.length===puzzle.placements.length && puzzle.requestedWords.every(w=>puzzle.placements.some(p=>p.word===w));
  const used=new Set(hits.flatMap(p=>p.cells.map(c=>c.row*40+c.column))).size;
  const count=(test:(a:Point,b:Point)=>boolean)=>puzzle.placements.filter(p=>test(p.start,p.end)).length;
  const items = [
    { label: "Grid size", value: `${rows} × ${columns}`, ok: dimensions },
    { label: "Total cells", value: String(rows * columns), ok: dimensions },
    { label: "Words placed", value: `${puzzle.placements.length} of ${puzzle.requestedWords.length}`, ok: allPlaced },
    { label: "Blank cells", value: String(puzzle.grid.flat().filter(c => !c).length), ok: letters },
    {label:"Additional matches",value:puzzle.extras.length?Array.from(new Set(puzzle.extras.map(p=>p.word))).join(", "):"None",ok:allPlaced},
    {label:"Grid used",value:Math.round(100*used/(rows*columns))+"%",ok:true},
    {label:"Across / down / diagonal",value:[count((a,b)=>a.row===b.row),count((a,b)=>a.column===b.column&&a.row!==b.row),count((a,b)=>a.row!==b.row&&a.column!==b.column)].join(" / "),ok:true},
    {label:"Reversed",value:String(count((a,b)=>b.column<a.column||b.column===a.column&&b.row<a.row)),ok:true},
    {label:"Shared cells",value:String(puzzle.placements.flatMap(p=>p.cells).length-new Set(puzzle.placements.flatMap(p=>p.cells.map(c=>c.row*40+c.column))).size),ok:true},
    { label: "Answer coordinates", value: coordinates ? "Verified" : "Mismatch", ok: coordinates }
  ];
  return { valid: items.every(i => i.ok), items };
}

export type MazeOptions = {
  difficulty: "easy" | "medium" | "hard";
  style: "mixed" | "straight" | "winding" | "branching";
  entrance: "vertical" | "horizontal" | "corners" | "random";
};

export function mazeStats(maze: MazeResult) {
  const { solution, cells } = maze;
  const degree = (p: Point) => Object.values(cells[p.row][p.column].walls).filter(w => !w).length;
  const deadEnds = cells.flat().filter(p => degree(p) === 1).length;
  const decisions = solution.filter(p => degree(p) > 2).length;
  const turns = solution.filter((p,i) => {
    if (!i || i === solution.length-1) return false;
    const a = solution[i-1], b = solution[i+1];
    return a.row !== b.row && a.column !== b.column;
  }).length;
  const steps = solution.length - 1;
  // Each off-route branch in a perfect maze has one attachment to the answer.
  // Weight deep detours more heavily than a one-cell wrong turn.
  const seen = new Set(solution.map(p=>cells[p.row][p.column]));
  const queue = [...seen].map(cell=>({cell,depth:0}));
  let detours=0;
  for(const {cell,depth} of queue) {
    const {row,column,walls}=cell;
    if(depth && degree(cell)===1) detours+=Math.min(depth,20);
    const neighbors=[
      !walls.top && cells[row-1]?.[column], !walls.bottom && cells[row+1]?.[column],
      !walls.left && cells[row][column-1], !walls.right && cells[row][column+1]
    ];
    for(const next of neighbors) if(next && !seen.has(next)) {
      seen.add(next);
      queue.push({cell:next,depth:depth+1});
    }
  }
  return {steps, decisions, turns, deadEnds, score: steps + decisions*3 + turns + detours*.08};
}

// Rank the same candidate pool for every difficulty. Older projects used one DFS pass.
export function generateMaze(rows:number, columns:number, seed:string, options?:MazeOptions): MazeResult {
  if (![rows,columns].every(n => Number.isInteger(n) && n >= 5 && n <= 50))
    throw new Error("Use whole numbers from 5 to 50 for maze dimensions.");
  if (!seed.trim()) throw new Error("Enter a seed or choose New.");
  if (!options) return carve(rows, columns, seed, new SeededRandom(seed));
  const candidates = Array.from({length:9}, (_,i) => {
    const rng = new SeededRandom(seed + ":" + options.style + ":" + i);
    const maze = carve(rows,columns,seed,rng,options,i);
    return {maze, score:mazeStats(maze).score};
  }).sort((a,b)=>a.score-b.score);
  return candidates[{easy:0,medium:4,hard:8}[options.difficulty]].maze;
}

function carve(rows:number, columns:number, seed:string, rng:SeededRandom, options?:MazeOptions, index=0): MazeResult {
  const cells: MazeCell[][] = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => ({ row, column, walls: { top: true, right: true, bottom: true, left: true } })));
  const visited = Array.from({ length: rows }, () => Array(columns).fill(false));
  const startCell = { row: rng.int(rows), column: rng.int(columns) };
  const stack = [startCell]; visited[startCell.row][startCell.column] = true;
  const dirs = [
    { dr: -1, dc: 0, wall: "top", opposite: "bottom" }, { dr: 0, dc: 1, wall: "right", opposite: "left" },
    { dr: 1, dc: 0, wall: "bottom", opposite: "top" }, { dr: 0, dc: -1, wall: "left", opposite: "right" }
  ] as const;
  const branching = options ? ({mixed:.35, straight:.15, winding:.08, branching:.85}[options.style]) * (1-index/10) : 0;
  let lastDirection: typeof dirs[number] | undefined;
  while (stack.length) {
    const pos = branching && rng.next() < branching ? rng.int(stack.length) : stack.length-1;
    const current = stack[pos];
    const choices = rng.shuffle(dirs.filter(d => { const r = current.row + d.dr, c = current.column + d.dc; return r >= 0 && r < rows && c >= 0 && c < columns && !visited[r][c]; }));
    if (!choices.length) { stack.splice(pos,1); lastDirection = undefined; continue; }
    if (lastDirection && options?.style === "straight" && choices.includes(lastDirection) && rng.next()<.85)
      choices.unshift(lastDirection);
    if (options?.style === "winding" && choices.length>1 && choices[0] === lastDirection)
      choices.push(choices.shift()!);
    lastDirection = choices[0];
    const d = choices[0], next = { row: current.row + d.dr, column: current.column + d.dc };
    cells[current.row][current.column].walls[d.wall] = false; cells[next.row][next.column].walls[d.opposite] = false;
    visited[next.row][next.column] = true; stack.push(next);
  }
  const edges = ["top","right","bottom","left"] as const;
  const [startSide, finishSide] = options?.entrance === "random" ? rng.shuffle([...edges])
    : options?.entrance === "horizontal" ? ["left","right"] as const : ["top","bottom"] as const;
  function onEdge(side:keyof Walls) {
    if (side === "left" || side === "right") return {row:rng.int(rows),column:side==="left"?0:columns-1};
    return {row:side==="top"?0:rows-1,column:rng.int(columns)};
  }
  const corners = options?.entrance === "corners";
  const start = corners ? {row:0,column:0} : onEdge(startSide);
  const finish = corners ? {row:rows-1,column:columns-1} : onEdge(finishSide);
  if (start.row===finish.row && start.column===finish.column) {
    if (finishSide==="left" || finishSide==="right") finish.row=rows-1-finish.row;
    else finish.column=columns-1-finish.column;
  }
  cells[start.row][start.column].walls[startSide] = false;
  cells[finish.row][finish.column].walls[finishSide] = false;
  const solution = solveMaze(cells, start, finish);
  return { type: "maze", startSide, finishSide, rows, columns, cells, start, finish, solution, seed };
}

export function solveMaze(cells: MazeCell[][], start: Point, finish: Point) {
  const queue: Point[] = [start], seen = new Set([`${start.row},${start.column}`]), parent = new Map<string, Point>();
  const moves = [{ dr: -1, dc: 0, wall: "top" }, { dr: 0, dc: 1, wall: "right" }, { dr: 1, dc: 0, wall: "bottom" }, { dr: 0, dc: -1, wall: "left" }] as const;
  while (queue.length) { const p = queue.shift()!; if (p.row === finish.row && p.column === finish.column) break; for (const m of moves) { const n = { row: p.row + m.dr, column: p.column + m.dc }, key = `${n.row},${n.column}`; if (!cells[p.row][p.column].walls[m.wall] && cells[n.row]?.[n.column] && !seen.has(key)) { seen.add(key); parent.set(key, p); queue.push(n); } } }
  const path = [finish]; let cursor = finish; while (cursor.row !== start.row || cursor.column !== start.column) { const prev = parent.get(`${cursor.row},${cursor.column}`); if (!prev) return []; path.push(prev); cursor = prev; } return path.reverse();
}

export function validateMaze(maze: MazeResult): ValidationReport {
  const { rows, columns, cells, start, finish } = maze;
  if (cells.length!==rows || !cells.every(row=>row.length===columns)) {
    return {valid:false,items:[{label:"Grid size",value:"Mismatch",ok:false}]};
  }
  const opening = (p:Point,side:keyof Walls) =>
    cells[p.row]?.[p.column]?.walls[side] === false &&
    ({top:p.row===0,bottom:p.row===rows-1,left:p.column===0,right:p.column===columns-1})[side];
  const endpoints = opening(start,maze.startSide) && opening(finish,maze.finishSide) &&
    (start.row!==finish.row || start.column!==finish.column);
  const route = endpoints ? solveMaze(cells,start,finish) : [];
  const solved = route.length>0 && route.length===maze.solution.length &&
    route.every((p,i)=>p.row===maze.solution[i].row && p.column===maze.solution[i].column);
  let openings = 0, consistent = true, passages = 0;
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
    { label: "Exterior openings", value: String(openings), ok: endpoints && openings === 2 },
    { label: "Wall consistency", value: consistent ? "Verified" : "Mismatch", ok: consistent },
    { label: "Answer path", value: solved ? "Verified" : "Mismatch", ok: solved },
    { label: "Unique solution", value: passages===rows*columns-1 && solved ? "Yes":"No", ok: passages===rows*columns-1 && solved }
  ];
  return { valid: items.every(i => i.ok), items };
}

const isHexColor = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
const escapeVCard = (value: string) => value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const encodeMailtoValue = (value: string) => encodeURIComponent(value.replace(/\r\n?|\n/g, "\r\n"));

export function buildQRCodePayload(options: QRCodeOptions) {
  if (options.payloadType === "url") {
    try {
      const url = new URL(options.url.trim());
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
      return url.toString();
    } catch { throw new Error("Enter a complete website URL beginning with https:// or http://."); }
  }
  if (options.payloadType === "vcard") {
    if (!options.contactName.trim()) throw new Error("Add a contact name for the vCard.");
    if (![options.contactPhone, options.contactEmail, options.contactWebsite].some(value => value.trim())) throw new Error("Add a phone number, email address, or website for the vCard.");
    if (options.contactEmail.trim() && !isEmail(options.contactEmail.trim())) throw new Error("Enter a valid contact email address.");
    const contactName = escapeVCard(options.contactName.trim());
    const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${contactName}`, `N:;${contactName};;;`, options.contactCompany.trim() && `ORG:${escapeVCard(options.contactCompany)}`, options.contactTitle.trim() && `TITLE:${escapeVCard(options.contactTitle)}`, options.contactPhone.trim() && `TEL:${escapeVCard(options.contactPhone)}`, options.contactEmail.trim() && `EMAIL:${escapeVCard(options.contactEmail)}`, options.contactWebsite.trim() && `URL:${escapeVCard(options.contactWebsite)}`, options.contactAddress.trim() && `ADR:;;${escapeVCard(options.contactAddress)};;;;`, "END:VCARD"].filter(Boolean);
    return lines.join("\r\n");
  }
  if (options.payloadType === "sms") {
    if (!options.smsPhone.trim() || !options.smsMessage.trim()) throw new Error("Add a recipient phone number and message.");
    return `sms:${options.smsPhone.trim()}?body=${encodeURIComponent(options.smsMessage)}`;
  }
  if (!isEmail(options.emailTo.trim())) throw new Error("Enter a valid email recipient.");
  if (!options.emailSubject.trim() && !options.emailBody.trim()) throw new Error("Add an email subject or message.");
  const fields: string[] = [];
  if (options.emailSubject.trim()) fields.push(`subject=${encodeMailtoValue(options.emailSubject)}`);
  if (options.emailBody.trim()) fields.push(`body=${encodeMailtoValue(options.emailBody)}`);
  return `mailto:${options.emailTo.trim()}?${fields.join("&")}`;
}

export function generateQRCode(options: QRCodeOptions): QRCodeResult {
  if (!isHexColor(options.foreground) || !isHexColor(options.background) || !isHexColor(options.iconColor)) throw new Error("QR colors must use valid six-digit hex values.");
  if (options.foreground.toLowerCase() === options.background.toLowerCase()) throw new Error("Choose different foreground and background colors for a scannable QR code.");
  if (options.iconSize < 8 || options.iconSize > 18) throw new Error("Icon size must be between 8% and 18%.");
  if (options.icon !== "none" && options.errorCorrection !== "H") throw new Error("Central icons require high error correction.");
  const payload = buildQRCodePayload(options);
  const code = QRCode.create(payload, { errorCorrectionLevel: options.errorCorrection });
  const modules = Array.from({ length: code.modules.size }, (_, row) => Array.from({ length: code.modules.size }, (_, column) => Boolean(code.modules.get(row, column))));
  return { type: "qrCode", payload, modules, version: code.version, moduleCount: code.modules.size, options };
}

export function validateQRCode(qr: QRCodeResult): ValidationReport {
  const square = qr.modules.length > 0 && qr.modules.every(row => row.length === qr.modules.length);
  const contrast = qr.options.foreground.toLowerCase() !== qr.options.background.toLowerCase();
  const iconSafe = qr.options.icon === "none" || (qr.options.errorCorrection === "H" && qr.options.iconSize <= 18);
  const items = [
    { label: "QR format", value: qr.options.payloadType === "vcard" ? "vCard contact" : qr.options.payloadType === "sms" ? "Text message" : qr.options.payloadType === "email" ? "Email" : "Website URL", ok: qr.payload.length > 0 },
    { label: "QR version", value: `Version ${qr.version} (${qr.moduleCount} × ${qr.moduleCount})`, ok: square },
    { label: "Color contrast", value: contrast ? "Verified" : "Too similar", ok: contrast },
    { label: "Central icon", value: qr.options.icon === "none" ? "None" : `${qr.options.iconSize}% with high correction`, ok: iconSafe },
    { label: "Quiet zone", value: "4 modules reserved", ok: true }
  ];
  return { valid: items.every(item => item.ok), items };
}
