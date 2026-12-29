import type { MazeResult, QRCodeResult, WordSearchResult, QRIcon } from "@puzzle-press/puzzle-engine";
import { renderQrIcon } from "./qr-icons";
export { QR_ICON_OPTIONS } from "./qr-icons";
import { SeededRandom } from "@puzzle-press/puzzle-engine";
export type WordDesign={
  bank:"list"|"count"|"hidden"; columns:number; order:"input"|"alphabetical"|"shuffle";
  boxes:boolean; bankSize:number; casing:"upper"|"lower"|"original"; lower:boolean;
  font:"Arial"|"Verdana"|"monospace"|"OpenDyslexic"; size:number; bold:boolean; spacing:number; margin:number;
  lines:boolean; stripes:boolean; answer:"highlight"|"outline"|"strike"|"multi"|"contrast";
};
export type WorksheetOptions = { focusWord?:number; design?:WordDesign; wallWidth?: number; routeWidth?: number; labels?: boolean; title: string; instructions: string; theme?: string; accentColor?: string; startIcon?: QRIcon; endIcon?: QRIcon; pageSize: "letter" | "a4"; answerKey: boolean; highContrast?: boolean; puzzleOnly?: boolean };
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]!));
const palettes: Record<string, { accent: string; pale: string; ink: string }> = {
  classroom: { accent: "#145c52", pale: "#e8f4ef", ink: "#17332f" }, ocean: { accent: "#146b8c", pale: "#e5f4f7", ink: "#17344a" },
  space: { accent: "#5946a8", pale: "#eeebff", ink: "#272348" }, garden: { accent: "#5f772b", pale: "#f1f4df", ink: "#33401b" }
};
function customPalette(accent: string) {
  const safeAccent = /^#[0-9a-f]{6}$/i.test(accent) ? accent : palettes.classroom.accent;
  const channels = safeAccent.slice(1).match(/.{2}/g)!.map(value => Number.parseInt(value, 16));
  const pale = `#${channels.map(value => Math.round(value + (255 - value) * 0.88).toString(16).padStart(2, "0")).join("")}`;
  return { accent: safeAccent, pale, ink: "#17332f" };
}
const longWordThreshold = 20;
const maxWordListRows = 10;


export function getWordListLayout(words: readonly string[]) {
  const longestWord = words.reduce((longest, word) => word.length > longest.length ? word : longest, "");
  const columns = longestWord.length > longWordThreshold ? 2 : 3;
  return {
    columns,
    longestWord,
    rowCount: Math.ceil(words.length / columns),
    maxWords: columns * maxWordListRows,
    longWordThreshold,
    longWordMaxWords: 2 * maxWordListRows,
  };
}

function mazeInk(hex:string) {
  if(hex==="#000") return hex;
  const [r,g,b]=hex.slice(1).match(/../g)!.map(pair=>{
    const v=parseInt(pair,16)/255;
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  });
  const brightness=.2126*r+.7152*g+.0722*b;
  return brightness > .18 || brightness < .055 ? "#a64028" : hex;
}

export function renderWorksheet(puzzle: WordSearchResult | MazeResult | QRCodeResult, options: WorksheetOptions) {
  const width = options.pageSize === "a4" ? 794 : 816, height = options.pageSize === "a4" ? 1123 : 1056;
  const color = options.highContrast ? { accent: "#000", pale: "#fff", ink: "#000" } : options.accentColor ? customPalette(options.accentColor) : palettes[options.theme || "classroom"] || palettes.classroom;
  const bodyTop = options.puzzleOnly ? 72 : 186, boxSize = Math.min(options.puzzleOnly ? 680 : 620, height - (options.puzzleOnly ? 220 : 340)), x = (width - boxSize) / 2;
  let puzzleSvg = "", footer = "";
  if (puzzle.type === "qrCode") {
    const quietZone = 4, qrSize = Math.min(560, height - 360), moduleSize = qrSize / (puzzle.moduleCount + quietZone * 2), qx = (width - qrSize) / 2, qy = bodyTop;
    const modules = puzzle.modules.flatMap((row, rowIndex) => row.map((dark, columnIndex) => dark ? `<rect x="${qx+(columnIndex+quietZone)*moduleSize}" y="${qy+(rowIndex+quietZone)*moduleSize}" width="${moduleSize+.15}" height="${moduleSize+.15}"/>` : "")).join("");
    const iconSize = qrSize * (puzzle.options.iconSize / 100), iconX = qx + (qrSize - iconSize) / 2, iconY = qy + (qrSize - iconSize) / 2;
    const icon = puzzle.options.icon === "none" ? "" : `<rect x="${iconX}" y="${iconY}" width="${iconSize}" height="${iconSize}" rx="${iconSize*.18}" fill="${puzzle.options.background}"/>${renderQrIcon(puzzle.options.icon, iconX+iconSize*.21, iconY+iconSize*.21, iconSize*.58, puzzle.options.iconColor)}`;
    puzzleSvg = `<rect x="${qx}" y="${qy}" width="${qrSize}" height="${qrSize}" fill="${puzzle.options.background}"/><g fill="${puzzle.options.foreground}" shape-rendering="crispEdges">${modules}</g>${icon}`;
    footer = `<text x="${width/2}" y="${qy+qrSize+35}" text-anchor="middle" font-size="13" fill="${color.ink}" letter-spacing="1">SCAN TO OPEN</text>`;
  } else if (puzzle.type === "wordSearch") {
    const d=options.design;
    const columns=d?.columns || getWordListLayout(puzzle.displayWords).columns;
    const bank=d?.bank??"list", fontSize=d?.bankSize??13;
    const rowHeight=fontSize+7;
    const rowCount=bank==="list"?Math.ceil(puzzle.displayWords.length/columns):bank==="count"?1:0;
    const margin=d?.margin??56;
    const side=Math.min(boxSize,width-2*margin,height-bodyTop-76-rowCount*rowHeight);
    const baseCell=side/Math.max(puzzle.grid.length,puzzle.grid[0].length);
    const cell=baseCell*Math.min(1,d?.spacing??1);
    const gridW=cell*puzzle.grid[0].length,gridH=cell*puzzle.grid.length,gx=(width-gridW)/2;
    const style=options.highContrast?"contrast":d?.answer??"highlight";
    const colors=["#275ec6","#ae4825","#0c7760","#8437ac","#a22b5c","#766101"];
    const highlights=[...puzzle.placements,...puzzle.extras].map(p=>{
      const i=puzzle.requestedWords.indexOf(p.word);
      const a=p.start,b=p.end,x=gx+(a.column+.5)*cell,y=bodyTop+(a.row+.5)*cell;
      const dx=b.column-a.column,dy=b.row-a.row;
      const stroke=style==="contrast"?"#000":style==="multi"?colors[i%colors.length]:mazeInk(color.accent);
      const outline=style==="outline"||style==="contrast";
      const h=cell*.84;
      const opacity = outline ? 1 : style === "strike" ? .9 : .32;
      return `<rect ${options.focusWord!==undefined&&i!==options.focusWord?'class="other-hit"':""} data-hit="${i}" transform="translate(${x} ${y}) rotate(${Math.atan2(dy,dx)*180/Math.PI})" x="${-h/2}" y="${style==="strike"?-cell*.05:-h/2}" width="${cell*Math.hypot(dx,dy)+h}" height="${style==="strike"?cell*.1:h}" rx="${h/2}" fill="${outline?"none":stroke}" stroke="${outline?stroke:"none"}" stroke-width="${cell*.06}" opacity="${opacity}"/>`;
    }).join("");
    const background=puzzle.grid.map((row,r)=>row.map((_,c)=>
      `<rect x="${gx+c*cell}" y="${bodyTop+r*cell}" width="${cell}" height="${cell}" fill="${d?.stripes&&r%2?"#f1f2f2":"none"}" stroke="${d?.lines?"#cdd2d1":"none"}" stroke-width=".65"/>`).join("")).join("");
    const letters=puzzle.grid.flatMap((row,r)=>row.map((letter,c)=>
      `<text x="${gx+(c+.5)*cell}" y="${bodyTop+(r+.5)*cell}" dy=".34em" text-anchor="middle" font-size="${baseCell*(d?.size??.5)/Math.max(1,d?.spacing??1)}" font-weight="${d?.bold===false?400:600}">${d?.lower?letter.toLowerCase():letter}</text>`)).join("");
    const visible=options.answerKey||options.focusWord!==undefined?highlights:"";
    puzzleSvg=(d?.lines||d?.stripes?background:"")+(style==="strike"?"":visible)+
      `<g fill="${color.ink}" font-family="${d?.font??"Arial"},Verdana,sans-serif">${letters}</g>`+(style==="strike"?visible:"");
    let ids=puzzle.displayWords.map((_,i)=>i);
    if(d?.order==="alphabetical") ids.sort((a,b)=>puzzle.displayWords[a].localeCompare(puzzle.displayWords[b]));
    if(d?.order==="shuffle") ids=new SeededRandom(puzzle.seed).shuffle(ids);
    const col=(width-2*margin)/columns;
    const labels=ids.map((id,i)=>{
      const label=d?.casing==="original"?puzzle.originals[id]:d?.casing==="lower"?puzzle.displayWords[id].toLowerCase():puzzle.displayWords[id];
      const w=Math.min(col-12-(d?.boxes?18:0),label.length*fontSize*.61);
      const x=margin+(i%columns+.5)*col+(d?.boxes?8:0);
      const y=bodyTop+gridH+28+Math.floor(i/columns)*rowHeight;
      const box=d?.boxes?`<rect x="${x-w/2-16}" y="${y-10}" width="10" height="10" fill="none" stroke="${color.ink}"/>`:"";
      return `${box}<text data-word="${id}" x="${x}" y="${y}" textLength="${w}" lengthAdjust="spacingAndGlyphs">${esc(label)}</text>`;
    }).join("");
    footer=`<g aria-label="Word list" text-anchor="middle" font-family="monospace" font-size="${fontSize}" fill="${color.ink}">${bank==="list"?labels:bank==="count"?`<text x="${width/2}" y="${bodyTop+gridH+28}">Find ${ids.length} ${ids.length===1?"word":"words"}</text>`:""}</g>`;
  } else {
    const size = Math.min(boxSize,width-192,options.labels?boxSize-68:boxSize);
    const cell = size / Math.max(puzzle.rows, puzzle.columns), gridW = cell*puzzle.columns, gridH=cell*puzzle.rows;
    const gx=(width-gridW)/2, gy=bodyTop+(boxSize-gridH)/2;
    const markerColor = options.highContrast ? "#000" : mazeInk(color.accent);
    const center = (p:MazeResult["start"]) => [gx+(p.column+.5)*cell,gy+(p.row+.5)*cell];
    function marker(p:MazeResult["start"], side:MazeResult["startSide"], icon:QRIcon, label:string) {
      const [dx,dy] = {left:[-1,0],right:[1,0],top:[0,-1],bottom:[0,1]}[side];
      const [x,y] = center(p), offset = cell/2+14;
      const cx=x+dx*(offset+(options.labels?10:0)), cy=y+dy*offset;
      const labelY = dy===-1 ? cy-17 : cy+26;
      const text = options.labels ? `<text x="${cx}" y="${labelY}" fill="${markerColor}" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="11">${label}</text>` : "";
      return renderQrIcon(icon,cx-12,cy-12,24,markerColor)+text;
    }
    const startMarker = marker(puzzle.start,puzzle.startSide,options.startIcon || "star","Start");
    const finishMarker = marker(puzzle.finish,puzzle.finishSide,options.endIcon || "mapPinCheck","Finish");
    const path = options.answerKey ? `<polyline points="${puzzle.solution.map(p=>center(p).join(",")).join(" ")}" fill="none" stroke="${markerColor}" ${options.highContrast ? 'stroke-dasharray="6 4"' : ""} stroke-width="${Math.min(16,Math.max(2,cell*.25))*(options.routeWidth??1)}" stroke-linecap="round" stroke-linejoin="round"/>` : "";
    const walls = puzzle.cells.flatMap(row=>row.flatMap(cellData=>{ const cx=gx+cellData.column*cell, cy=gy+cellData.row*cell, w=cellData.walls; return [w.top&&`<line x1="${cx}" y1="${cy}" x2="${cx+cell}" y2="${cy}"/>`,w.right&&`<line x1="${cx+cell}" y1="${cy}" x2="${cx+cell}" y2="${cy+cell}"/>`,w.bottom&&`<line x1="${cx}" y1="${cy+cell}" x2="${cx+cell}" y2="${cy+cell}"/>`,w.left&&`<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy+cell}"/>`].filter(Boolean); })).join("");
    puzzleSvg = `${path}<g stroke="${color.ink}" stroke-width="${Math.min(6,Math.max(1.5,cell*.1))*(options.wallWidth??1)}" stroke-linecap="square">${walls}</g><g aria-label="Start">${startMarker}</g><g aria-label="Finish">${finishMarker}</g>`;
  }
  const fallbackTitle = puzzle.type === "qrCode" ? "QR Code" : puzzle.type === "maze" ? "Maze" : "Word Search";
  const fit=(text:string,size:number)=>puzzle.type==="wordSearch"&&text.length*size*1.25>width-128?`textLength="${Math.min(width-128,text.length*size*.6)}" lengthAdjust="spacingAndGlyphs"`:"";
  const pageChrome = options.puzzleOnly ? "" : `<rect x="28" y="28" width="${width-56}" height="${height-56}" rx="18" fill="none" stroke="${color.accent}" stroke-width="3"/><rect x="48" y="46" width="${width-96}" height="112" rx="14" fill="${color.pale}"/><text x="${width/2}" y="91" text-anchor="middle" ${fit(options.title,30)} font-family="Georgia,serif" font-size="30" font-weight="700" fill="${color.ink}">${esc(options.title || fallbackTitle)}</text><text x="${width/2}" y="120" ${fit(options.instructions,14)} text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="${color.ink}">${esc(options.instructions)}</text>`;
  const branding = options.puzzleOnly ? "" : `<text x="${width/2}" y="${height-42}" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="${color.ink}" opacity=".65">${options.answerKey ? "ANSWER KEY • " : ""}Made with Puzzle Press</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${options.answerKey?"Answer key":"Student worksheet"}"><rect width="100%" height="100%" fill="white"/>${pageChrome}${puzzleSvg}${footer}${branding}</svg>`;
}
