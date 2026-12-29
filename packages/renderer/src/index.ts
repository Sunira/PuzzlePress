import type { MazeResult, QRCodeResult, WordSearchResult, QRIcon } from "@puzzle-press/puzzle-engine";
import { renderQrIcon } from "./qr-icons";
export { QR_ICON_OPTIONS } from "./qr-icons";
export type WorksheetOptions = { title: string; instructions: string; theme?: string; accentColor?: string; startIcon?: QRIcon; endIcon?: QRIcon; pageSize: "letter" | "a4"; answerKey: boolean; highContrast?: boolean; puzzleOnly?: boolean };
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
const wordListLineHeight = 20;
const wordListGap = 28;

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
    const wordList = getWordListLayout(puzzle.requestedWords);
    if (puzzle.requestedWords.length > wordList.maxWords) {
      throw new Error(`This worksheet fits up to ${wordList.maxWords} words.`);
    }
    const lastWordBaseline = height - (options.puzzleOnly ? 48 : 72);
    const wordListHeight = wordListGap + Math.max(0, wordList.rowCount - 1) * wordListLineHeight;
    const wordGridSize = Math.min(boxSize, lastWordBaseline - bodyTop - wordListHeight);
    const cell = wordGridSize / Math.max(puzzle.grid.length, puzzle.grid[0].length), gridW = cell * puzzle.grid[0].length, gridH = cell * puzzle.grid.length, gx = (width - gridW) / 2;
    const highlights = options.answerKey ? puzzle.placements.map(p => { const a = p.cells[0], b = p.cells[p.cells.length - 1]; return `<line x1="${gx+(a.column+.5)*cell}" y1="${bodyTop+(a.row+.5)*cell}" x2="${gx+(b.column+.5)*cell}" y2="${bodyTop+(b.row+.5)*cell}" stroke="${color.accent}" stroke-width="${cell*.55}" stroke-linecap="round" opacity=".25"/>`; }).join("") : "";
    const letters = puzzle.grid.flatMap((row,r)=>row.map((letter,c)=>`<text x="${gx+(c+.5)*cell}" y="${bodyTop+(r+.67)*cell}" text-anchor="middle" font-size="${cell*.5}" font-weight="600">${letter}</text>`)).join("");
    puzzleSvg = `${highlights}<g fill="${color.ink}" font-family="Arial,sans-serif">${letters}</g>`;
    const wordListMargin = 56;
    const columnWidth = (width - wordListMargin * 2) / wordList.columns;
    const wordLabels = puzzle.displayWords.map((word, index) => {
      const column = index % wordList.columns;
      const row = Math.floor(index / wordList.columns);
      const wordX = wordListMargin + (column + .5) * columnWidth;
      const wordY = bodyTop + gridH + wordListGap + row * wordListLineHeight;
      const fit = word.length * 8 > columnWidth - 12 ? ` textLength="${columnWidth - 12}" lengthAdjust="spacingAndGlyphs"` : "";
      return `<text x="${wordX}" y="${wordY}"${fit}>${esc(word)}</text>`;
    }).join("");
    footer = `<g aria-label="Word list" text-anchor="middle" font-family="monospace" font-size="13" fill="${color.ink}">${wordLabels}</g>`;
  } else {
    const cell = boxSize / Math.max(puzzle.rows, puzzle.columns), gridW = cell*puzzle.columns, gridH=cell*puzzle.rows, gx=(width-gridW)/2;
    const path = options.answerKey ? `<polyline points="${puzzle.solution.map(p=>`${gx+(p.column+.5)*cell},${bodyTop+(p.row+.5)*cell}`).join(" ")}" fill="none" stroke="${color.accent}" stroke-width="${Math.max(3,cell*.25)}" stroke-linecap="round" stroke-linejoin="round" opacity=".75"/>` : "";
    const walls = puzzle.cells.flatMap(row=>row.flatMap(cellData=>{ const cx=gx+cellData.column*cell, cy=bodyTop+cellData.row*cell, w=cellData.walls; return [w.top&&`<line x1="${cx}" y1="${cy}" x2="${cx+cell}" y2="${cy}"/>`,w.right&&`<line x1="${cx+cell}" y1="${cy}" x2="${cx+cell}" y2="${cy+cell}"/>`,w.bottom&&`<line x1="${cx}" y1="${cy+cell}" x2="${cx+cell}" y2="${cy+cell}"/>`,w.left&&`<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy+cell}"/>`].filter(Boolean); })).join("");
    const markerSize = 24, startX = gx+(puzzle.start.column+.5)*cell-markerSize/2, finishX = gx+(puzzle.finish.column+.5)*cell-markerSize/2;
    const startMarker = renderQrIcon(options.startIcon || "star", startX, bodyTop-markerSize, markerSize, color.accent);
    const finishMarker = renderQrIcon(options.endIcon || "mapPinCheck", finishX, bodyTop+gridH+7, markerSize, color.accent);
    puzzleSvg = `${path}<g stroke="${color.ink}" stroke-width="${Math.max(1.5,cell*.1)}" stroke-linecap="square">${walls}</g><g aria-label="Start">${startMarker}</g><g aria-label="Finish">${finishMarker}</g>`;
  }
  const fallbackTitle = puzzle.type === "qrCode" ? "QR Code" : puzzle.type === "maze" ? "Maze" : "Word Search";
  const pageChrome = options.puzzleOnly ? "" : `<rect x="28" y="28" width="${width-56}" height="${height-56}" rx="18" fill="none" stroke="${color.accent}" stroke-width="3"/><rect x="48" y="46" width="${width-96}" height="112" rx="14" fill="${color.pale}"/><text x="${width/2}" y="91" text-anchor="middle" font-family="Georgia,serif" font-size="30" font-weight="700" fill="${color.ink}">${esc(options.title || fallbackTitle)}</text><text x="${width/2}" y="120" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="${color.ink}">${esc(options.instructions)}</text>`;
  const branding = options.puzzleOnly ? "" : `<text x="${width/2}" y="${height-42}" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="${color.ink}" opacity=".65">${options.answerKey ? "ANSWER KEY • " : ""}Made with Puzzle Press</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${options.answerKey?"Answer key":"Student worksheet"}"><rect width="100%" height="100%" fill="white"/>${pageChrome}${puzzleSvg}${footer}${branding}</svg>`;
}
