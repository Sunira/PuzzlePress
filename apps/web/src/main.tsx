import {initial, schema, rules, runSearch, split, type Design} from "./words";
import {WordControls} from "./WordControls";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, ChevronDown, CircleAlert, Download, FileDown, Maximize2, Minimize2, Grid3X3, KeyRound, QrCode, Route, Printer, Save, Shuffle,  Upload } from "lucide-react";
import { mazeStats, generateMaze, generateQRCode, normalizeWords, QR_ICON_IDS, validateMaze, validateQRCode, type MazeResult, type QRCodeResult, type QRCodeOptions, type QRIcon, type ValidationReport, type WordSearchResult } from "@puzzle-press/puzzle-engine";
import { QR_ICON_OPTIONS, getWordListLayout, renderWorksheet } from "@puzzle-press/renderer";
import { worksheetsToPdf, downloadSvg, downloadText, svgToJpeg, svgToPdf, svgToPng } from "@puzzle-press/export";
import { z } from "zod";
import "./styles.css";
import "./print.css";
import "./controls.css";
import "./soft-studio.css";
import "./maze.css";
import "./panels.css";
import {GeneratorContext,Panel} from "./Panel";
import { IconPicker } from "./IconPicker";
import {ArrowLeftRight,Play,Square} from "lucide-react";

type Puzzle = WordSearchResult | MazeResult | QRCodeResult;
type Kind = "wordSearch" | "maze" | "qrCode";
type Preview = "puzzle" | "answer" | "validation";
const DEFAULT_WORDS = "PLANET\nORBIT\nCOMET\nROCKET\nGALAXY\nMOON\nSTAR\nNEBULA\nASTRONAUT\nSATURN\nJUPITER\nMERCURY\nVENUS\nMETEOR\nTELESCOPE";
const randomSeed = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
type QRSettings = QRCodeOptions;
const DEFAULT_QR_SETTINGS: QRSettings = { payloadType:"url", url:"https://sunira.dev", contactName:"", contactCompany:"", contactTitle:"", contactPhone:"", contactEmail:"", contactWebsite:"", contactAddress:"", smsPhone:"", smsMessage:"", emailTo:"", emailSubject:"", emailBody:"", foreground:"#111827", background:"#ffffff", errorCorrection:"H", icon:"plane", iconColor:"#111827", iconSize:14 };
const QRSettingsSchema = z.object({ payloadType:z.enum(["url","vcard","sms","email"]), url:z.string(), contactName:z.string(), contactCompany:z.string(), contactTitle:z.string(), contactPhone:z.string(), contactEmail:z.string(), contactWebsite:z.string(), contactAddress:z.string(), smsPhone:z.string(), smsMessage:z.string(), emailTo:z.string(), emailSubject:z.string(), emailBody:z.string(), foreground:z.string().regex(/^#[0-9a-f]{6}$/i), background:z.string().regex(/^#[0-9a-f]{6}$/i), errorCorrection:z.enum(["M","Q","H"]), icon:z.enum(QR_ICON_IDS), iconColor:z.string().regex(/^#[0-9a-f]{6}$/i), iconSize:z.number().min(8).max(18) });
const LegacyMazeIconSchema = z.enum(["★","▶","●","◆","⌂","⚑","✓"]);
const MazeIconSchema = z.union([z.enum(QR_ICON_IDS),LegacyMazeIconSchema]);
const MazeSettings = z.object({
  style:z.enum(["mixed","straight","winding","branching"]),
  entrance:z.enum(["vertical","horizontal","random","corners"]),
  wallWidth:z.number().min(.65).max(1.6), routeWidth:z.number().min(.65).max(1.6),
  labels:z.boolean(), legacy:z.boolean()
});
type MazeSettings = z.infer<typeof MazeSettings>;
const defaultMaze:MazeSettings = {style:"mixed", entrance:"vertical", wallWidth:1, routeWidth:1, labels:false, legacy:false};
const validSize = (n:number) => Number.isInteger(n) && n>=5 && n<=50;
const ProjectSchema = z.object({ version:z.literal(1), kind:z.enum(["wordSearch","maze","qrCode"]), settings:z.object({ design:schema.optional(), maze:MazeSettings.optional(), rows:z.number().int().min(5).max(50), columns:z.number().int().min(5).max(50), seed:z.string().transform(v=>v.trim()?v:"cosmic-42"), difficulty:z.enum(["easy","medium","hard"]), words:z.string(), title:z.string(), instructions:z.string(), theme:z.enum(["classroom","ocean","space","garden"]).optional(), accentColor:z.string().regex(/^#[0-9a-f]{6}$/i).optional(), startIcon:MazeIconSchema.optional(), endIcon:MazeIconSchema.optional(), pageSize:z.enum(["letter","a4"]), highContrast:z.boolean(), puzzleOnly:z.boolean().optional(), qr:QRSettingsSchema.optional() }) });
const LEGACY_THEME_COLORS = { classroom:"#145c52", ocean:"#146b8c", space:"#5946a8", garden:"#5f772b" } as const;
const LOCAL_STORAGE_KEY = "puzzle-press:current-project";
const LocalProjectSchema = ProjectSchema.extend({ preview: z.enum(["puzzle","answer","validation"]).optional() });
type WorkspaceSnapshot = { design:Design; maze:MazeSettings; kind: Kind; rows: number; columns: number; seed: string; difficulty: "easy"|"medium"|"hard"; words: string; title: string; instructions: string; accentColor: string; startIcon: QRIcon; endIcon: QRIcon; pageSize: "letter"|"a4"; highContrast: boolean; puzzleOnly: boolean; preview: Preview; qr: QRSettings };
const LEGACY_MAZE_ICON_MAP: Record<string,QRIcon> = {"★":"star","▶":"plane","●":"circleGauge","◆":"mapPin","⌂":"hotel","⚑":"mapPin","✓":"mapPinCheck"};
const normalizeMazeIcon = (icon:string|undefined,fallback:QRIcon):QRIcon => LEGACY_MAZE_ICON_MAP[icon || ""] || (QR_ICON_IDS.includes(icon as QRIcon) ? icon as QRIcon : fallback);
const DEFAULT_WORKSPACE: WorkspaceSnapshot = { design:initial, maze:defaultMaze, kind:"wordSearch", rows:20, columns:20, seed:"cosmic-42", difficulty:"medium", words:DEFAULT_WORDS, title:"Cosmic Word Quest", instructions:"Find every hidden word in the grid below.", accentColor:"#5946a8", startIcon:"star", endIcon:"mapPinCheck", pageSize:"letter", highContrast:false, puzzleOnly:false, preview:"puzzle", qr:DEFAULT_QR_SETTINGS };
function loadWorkspace(): WorkspaceSnapshot {
  if (typeof window === "undefined") return { ...DEFAULT_WORKSPACE };
  try {
    const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!stored) return { ...DEFAULT_WORKSPACE };
    const project = LocalProjectSchema.parse(JSON.parse(stored));
    const settings = project.settings;
    return { design:settings.design??{...initial,legacy:project.kind==="wordSearch"}, maze:settings.maze??{...defaultMaze,legacy:project.kind==="maze"}, kind:project.kind, rows:settings.rows, columns:settings.columns, seed:settings.seed, difficulty:settings.difficulty, words:settings.words, title:settings.title, instructions:settings.instructions, accentColor:settings.accentColor || LEGACY_THEME_COLORS[settings.theme || "classroom"], startIcon:normalizeMazeIcon(settings.startIcon,"star"), endIcon:normalizeMazeIcon(settings.endIcon,"mapPinCheck"), pageSize:settings.pageSize, highContrast:settings.highContrast, puzzleOnly:settings.puzzleOnly || false, preview:project.preview || "puzzle", qr:settings.qr || DEFAULT_QR_SETTINGS };
  } catch {
    return { ...DEFAULT_WORKSPACE };
  }
}

function App() {
  const [initialWorkspace] = useState(loadWorkspace);
  const [kind,setKind]=useState<Kind>(initialWorkspace.kind), [rows,setRows]=useState(initialWorkspace.rows), [columns,setColumns]=useState(initialWorkspace.columns), [seed,setSeed]=useState(initialWorkspace.seed), [difficulty,setDifficulty]=useState<"easy"|"medium"|"hard">(initialWorkspace.difficulty);
  const [words,setWords]=useState(initialWorkspace.words), [title,setTitle]=useState(initialWorkspace.title), [instructions,setInstructions]=useState(initialWorkspace.instructions), [accentColor,setAccentColor]=useState(initialWorkspace.accentColor), [startIcon,setStartIcon]=useState<QRIcon>(initialWorkspace.startIcon), [endIcon,setEndIcon]=useState<QRIcon>(initialWorkspace.endIcon), [pageSize,setPageSize]=useState<"letter"|"a4">(initialWorkspace.pageSize), [highContrast,setHighContrast]=useState(initialWorkspace.highContrast), [puzzleOnly,setPuzzleOnly]=useState(initialWorkspace.puzzleOnly), [qr,setQr]=useState<QRSettings>(initialWorkspace.qr);
  const [puzzle,setPuzzle]=useState<Puzzle|null>(null), [report,setReport]=useState<ValidationReport|null>(null), [preview,setPreview]=useState<Preview>(initialWorkspace.preview), [error,setError]=useState(""), [busy,setBusy]=useState(false), [generationRequest,setGenerationRequest]=useState(0);
  const fileRef=useRef<HTMLInputElement>(null);
  const drafts = useRef<Partial<Record<Kind, WorkspaceSnapshot>>>({});
  const [zoom,setZoom] = useState(false);
  const [showPreview,setShowPreview] = useState(false);
  const [generatedKey,setGeneratedKey] = useState("");
  const batchDialog=useRef<HTMLDialogElement>(null);
  const batchAbort=useRef<AbortController|null>(null);
  const [count,setCount]=useState(4);
  const [keys,setKeys]=useState(true);
  const [progress,setProgress]=useState<number|null>(null);
  const [batchError,setBatchError]=useState("");
  const [playing,setPlaying]=useState(false);
  const paperRef=useRef<HTMLDivElement>(null);
  const [design,setDesign]=useState(initialWorkspace.design);
  const [reveal,setReveal]=useState(-1);
  const [hover,setHover]=useState(-1);
  const [sequence,setSequence]=useState(false);
  const [maze,setMaze]=useState(initialWorkspace.maze);
  const invalidMaze=kind==="maze" && (!validSize(rows)||!validSize(columns)||!seed.trim());
  const searchOptions={rows,columns,words:split(words),seed,...rules(design,difficulty)};
  const generationKey = JSON.stringify(kind === "qrCode" ? [kind,qr] :
    [kind,rows,columns,seed,kind === "wordSearch" ? [searchOptions,difficulty,design.custom] : [difficulty,maze.style,maze.entrance,maze.legacy]]);
  const pending = generationKey !== generatedKey;
  const settings=useMemo(()=>({design,maze,rows,columns,seed,difficulty,words,title,instructions,accentColor,startIcon,endIcon,pageSize,highContrast,puzzleOnly,qr}),[design,maze,rows,columns,seed,difficulty,words,title,instructions,accentColor,startIcon,endIcon,pageSize,highContrast,puzzleOnly,qr]);
  const normalizedWords = useMemo(() => normalizeWords(split(words)), [words]);
  const wordList = useMemo(() => getWordListLayout(normalizedWords), [normalizedWords]);
  const maxWordLength = Math.min(40, Math.max(5, rows, columns));
  const wordListIssues: string[] = [];
  if (!normalizedWords.length) wordListIssues.push("Add at least one word.");
  if (normalizedWords.some(word => !/^[A-Z]+$/.test(word))) wordListIssues.push("Use letters only in the word list.");
  if (wordList.longestWord.length > maxWordLength) {
    const word = wordList.longestWord;
    const label = word.length > 40 ? `${word.slice(0, 40)}…` : word;
    wordListIssues.push(`Shorten or remove “${label}”. This grid fits up to ${maxWordLength} letters per word.`);
  }
  if (normalizedWords.length > wordList.maxWords) {
    const excess = normalizedWords.length - wordList.maxWords;
    wordListIssues.push(`Remove ${excess} ${excess === 1 ? "word" : "words"} to fit the worksheet.`);
  }
  const badDimensions=![rows,columns].every(n=>Number.isInteger(n)&&n>=5&&n<=40);
  if(!searchOptions.directions.length)wordListIssues.push("Choose at least one direction.");
  if(!searchOptions.allowOverlap && normalizedWords.join("").length>rows*columns)wordListIssues.push("Too many letters. Increase the size or enable overlap.");
  if(searchOptions.blocked.some(w=>!/^[A-Z]{2,40}$/.test(w))||searchOptions.blocked.length>99)wordListIssues.push("Use up to 90 additional terms of 2–40 letters.");
  const invalidSettings=kind==="wordSearch" && (badDimensions||!seed.trim());
  const invalidWordList = kind === "wordSearch" && (wordListIssues.length > 0 || invalidSettings);
  useEffect(()=>{
    if(kind!=="wordSearch")return;
    setReveal(-1);setHover(-1);setSequence(false);
    setError("");
    if(invalidWordList){setBusy(false);return;}
    const controller=new AbortController();
    setBusy(true);
    const timer=setTimeout(()=>{
      runSearch(searchOptions,controller.signal).then(({puzzle,report})=>{
        if(controller.signal.aborted)return;
        setPuzzle(puzzle);setReport({...report,items:[{label:"Difficulty",value:design.custom?"Custom":difficulty,ok:true},...report.items]});setGeneratedKey(generationKey);
      }).catch(e=>{
        if(!controller.signal.aborted){setError(e.message);setReport(null)}
      }).finally(()=>{if(!controller.signal.aborted)setBusy(false)});
    },240);
    return ()=>{clearTimeout(timer);controller.abort()};
  },[kind,kind==="wordSearch"?generationKey:null,generationRequest,invalidWordList]);
  const generate = () => {
    if (invalidWordList || invalidMaze) {setBusy(false);return;}
    setBusy(true);
    setError("");
    return requestAnimationFrame(() => {
      try {
        let next: Puzzle;
        if (kind === "maze") {
          next = generateMaze(rows, columns, seed, maze.legacy ? undefined : {...maze,difficulty});
        } else {
          next = generateQRCode(qr);
        }
        setPuzzle(next);
        setGeneratedKey(generationKey);
        setReport(next.type === "maze" ? validateMaze(next) : validateQRCode(next));
      } catch (e) {
        setPuzzle(null);
        setReport(null);
        setError(e instanceof Error ? e.message : "Generation failed.");
      } finally {
        setBusy(false);
      }
    });
  };
  useEffect(() => {
    if (kind !== "maze") return;
    const frame = generate();
    return () => { if (frame !== undefined) cancelAnimationFrame(frame); };
  }, [kind,generationRequest,kind==="maze"?generationKey:null]);
  useEffect(() => {
    if (kind !== "qrCode") return;
    let frame: number | undefined;
    const timer = window.setTimeout(() => { frame = generate(); },150);
    return () => {
      window.clearTimeout(timer);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [kind,qr,generationRequest]);
  useEffect(()=>{if(invalidMaze||invalidWordList||kind==="wordSearch"&&(pending||!report?.valid))return;try{window.localStorage.setItem(LOCAL_STORAGE_KEY,JSON.stringify({version:1,kind,settings,preview}));}catch{}},[kind,settings,preview,pending,report,invalidWordList]);
  const svg=useMemo(()=>puzzle && !invalidMaze?renderWorksheet(puzzle,{...maze,design,title,instructions,accentColor,startIcon,endIcon,pageSize,answerKey:preview==="answer",highContrast,puzzleOnly}):"",[design,maze,puzzle,invalidMaze,invalidWordList,title,instructions,accentColor,startIcon,endIcon,pageSize,preview,highContrast,puzzleOnly]);
  const focused=hover>=0?hover:reveal;
  const viewSvg=useMemo(()=>{
    if(puzzle?.type!=="wordSearch"||focused<0||preview==="validation")return svg;
    return renderWorksheet(puzzle,{design,title,instructions,accentColor,pageSize,answerKey:preview==="answer",highContrast,puzzleOnly,focusWord:focused});
  },[svg,focused,puzzle,preview,design,title,instructions,accentColor,pageSize,highContrast,puzzleOnly]);
  useEffect(()=>{
    if(!sequence || puzzle?.type!=="wordSearch")return;
    const timer=setTimeout(()=>{
      if(reveal+1>=puzzle.displayWords.length){setSequence(false);setReveal(-1)}
      else setReveal(reveal+1);
    },1200);
    return ()=>clearTimeout(timer);
  },[sequence,reveal,puzzle]);
  useEffect(()=>{setSequence(false);setReveal(-1);setHover(-1)},[preview]);
  const safe = !invalidMaze && !pending && !busy && report?.valid && puzzle && !invalidWordList;
  useEffect(()=>{
    if (!playing) return;
    const line=paperRef.current?.querySelector("polyline");
    if(!line || !safe || preview!=="answer" || puzzle?.type!=="maze") {setPlaying(false);return;}
    const length=String(line.getTotalLength());
    const animation=line.animate([{strokeDasharray:length,strokeDashoffset:length},{strokeDasharray:length,strokeDashoffset:"0"}],
      {duration:Math.min(14000,Math.max(1800,puzzle.solution.length*48))});
    animation.onfinish=()=>setPlaying(false);
    return ()=>animation.cancel();
  },[playing,preview,svg,safe,puzzle]);
  const fallbackFilename=kind==="qrCode"?"qr-code":kind==="maze"?"maze":"word-search";
  const filename=`${title.trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"")||fallbackFilename}${preview==="answer"?"-answer-key":""}`;

  const saveProject=()=>downloadText(JSON.stringify({version:1,kind,settings},null,2),`${filename}.json`,"application/json");
  const loadProject=async(file:File)=>{try{const data=ProjectSchema.parse(JSON.parse(await file.text()));if(data.kind!==kind) drafts.current[kind]={kind,...settings,preview};setPreview('puzzle');setKind(data.kind);setDesign(data.settings.design??{...initial,legacy:data.kind==="wordSearch"});setMaze(data.settings.maze??{...defaultMaze,legacy:data.kind==="maze"});setRows(data.settings.rows);setColumns(data.settings.columns);setSeed(data.settings.seed);setDifficulty(data.settings.difficulty);setWords(data.settings.words);setTitle(data.settings.title);setInstructions(data.settings.instructions);setAccentColor(data.settings.accentColor || LEGACY_THEME_COLORS[data.settings.theme || "classroom"]);setStartIcon(normalizeMazeIcon(data.settings.startIcon,"star"));setEndIcon(normalizeMazeIcon(data.settings.endIcon,"mapPinCheck"));setPageSize(data.settings.pageSize);setHighContrast(data.settings.highContrast);setPuzzleOnly(data.settings.puzzleOnly || false);setQr(data.settings.qr || DEFAULT_QR_SETTINGS);setPuzzle(null);setReport(null);setError("");setGenerationRequest(request=>request+1);}catch{setError("That project file is invalid or unsupported.");}};
  const exportAction=async(type:"svg"|"png"|"jpeg"|"pdf")=>{if(!safe)return;if(type==="svg")downloadSvg(svg,`${filename}.svg`);if(type==="png")await svgToPng(svg,`${filename}.png`);if(type==="jpeg")await svgToJpeg(svg,`${filename}.jpg`);if(type==="pdf")await svgToPdf(svg,`${filename}.pdf`,pageSize);};
  const [mixed,setMixed]=useState(false);
  const batchName=kind==="maze"?"Maze":"Word search";
  async function exportBatch() {
    if(!safe || !puzzle || puzzle.type==="qrCode" || progress!==null) return;
    const first=puzzle;
    const abort=new AbortController();
    batchAbort.current=abort;
    setBatchError("");
    setProgress(0);
    async function* wordPages(firstWord:WordSearchResult) {
      const used=new Set<string>();
      const pack:{result:WordSearchResult;label:string}[]=[];
      for(let i=0;i<count;i++){
        const level=(["easy","medium","hard"] as const)[i%3];
        const options=mixed?{...searchOptions,...rules({...design,custom:false,legacy:false},level)}:searchOptions;
        const label=mixed?level:design.custom?"custom":difficulty;
        for(let attempt=0;attempt<10;attempt++){
          const candidate=!mixed&&!i?firstWord:(await runSearch({...options,seed:seed+"-"+(i+1)+"-"+attempt},abort.signal)).puzzle;
          const signature=JSON.stringify(candidate.placements.map(p=>p.cells).sort((a,b)=>a[0].row-b[0].row||a[0].column-b[0].column));
          if(!used.has(signature)){
            used.add(signature);
            pack.push({result:candidate,label});
            yield render(candidate,i,false,label);
            break;
          }
          if(attempt===9)throw new Error("Not enough distinct layouts. Choose fewer pages or a larger grid.");
        }
      }
      if(keys)for(const [i,item] of pack.entries())yield render(item.result,i,true,item.label);
    }
    function* pages(first:MazeResult) {
      const used=new Set<string>();
      const mazes:MazeResult[]=[];
      for(let i=0;i<count;i++) {
        let candidate=first;
        for(let attempt=0;attempt<20;attempt++) {
          abort.signal.throwIfAborted();
          if(i) candidate=generateMaze(rows,columns,seed+"-"+(i+1)+(attempt?"-"+attempt:""),maze.legacy?undefined:{...maze,difficulty});
          const signature=candidate.cells.flat().map(c=>Object.values(c.walls).map(Number).join("")).join("");
          if(!used.has(signature)) {
            if(!validateMaze(candidate).valid) throw new Error("Maze validation failed.");
            used.add(signature);
            break;
          }
          if(attempt===19) throw new Error("Try a different seed for this batch.");
        }
        mazes.push(candidate);
        yield render(candidate,i,false);
      }
      if(keys) for(const [i,m] of mazes.entries()) yield render(m,i,true);
    }
    function render(m:MazeResult|WordSearchResult,i:number,answerKey:boolean,label="") {
      const page=renderWorksheet(m,{...maze,design,title,instructions,accentColor,startIcon,endIcon,pageSize,answerKey,highContrast,puzzleOnly});
      if(puzzleOnly) return page;
      return page.replace(/<\/svg>$/,`<text x="52" y="${pageSize==="letter"?1014:1081}" font-family="Arial" font-size="11">${batchName} ${i+1} ${label}</text></svg>`);
    }
    try {
      await worksheetsToPdf(first.type==="maze"?pages(first):wordPages(first),filename.replace(/-answer-key$/,"")+"-pack.pdf",pageSize,setProgress,abort.signal);
      batchDialog.current?.close();
    } catch(e) {
      if(!abort.signal.aborted) setBatchError(e instanceof Error?e.message:"Could not create the PDF.");
    } finally {setProgress(null);batchAbort.current=null;}
  }
  function changeKind(next: Kind) {
    if (next === kind) return;
    drafts.current[kind] = {kind,...settings,preview};
    const draft = drafts.current[next] ?? {
      ...DEFAULT_WORKSPACE, seed:seed.trim()?seed:"cosmic-42", accentColor, pageSize, highContrast, puzzleOnly,
      ...(next === "maze" && {rows:25, columns:25, title:"The Winding Way", instructions:"Find a path from START to FINISH."}),
      ...(next === "qrCode" && {title:"Scan Me", instructions:"Scan this QR code with your phone."})
    };
    setKind(next);
    setDesign(draft.design);
    setMaze(draft.maze);
    setRows(draft.rows);
    setColumns(draft.columns);
    setTitle(draft.title);
    setInstructions(draft.instructions);
    setDifficulty(draft.difficulty);
    setWords(draft.words);
    setQr(draft.qr);
    setStartIcon(draft.startIcon);
    setEndIcon(draft.endIcon);
    setSeed(draft.seed);
    setAccentColor(draft.accentColor);
    setPageSize(draft.pageSize);
    setHighContrast(draft.highContrast);
    setPuzzleOnly(draft.puzzleOnly);
    setPreview(draft.preview);
    setPuzzle(null);
    setReport(null);
    setError("");
    setZoom(false);
  }
  const details=<Panel name="Worksheet details" expanded summary={puzzleOnly?"Content only":title||"Untitled"}>
    {puzzleOnly?<small>Turn off Content only in Page &amp; printing to show the title and subtitle.</small>:<><label>Title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={54}/></label><label>Subtitle / instructions<input value={instructions} onChange={e=>setInstructions(e.target.value)} maxLength={90}/></label></>}
    {!(puzzleOnly&&kind==="qrCode")&&<label>Accent color<div className="color-picker"><input type="color" disabled={highContrast} value={accentColor} onChange={e=>setAccentColor(e.target.value)} aria-label="Worksheet accent color"/><output>{accentColor.toUpperCase()}</output></div></label>}
  </Panel>;
  const printing=<Panel name="Page & printing" summary={(pageSize==="letter"?"US Letter":"A4")+(puzzleOnly?" · Content only":highContrast?" · High contrast":"")}>
    <label>Paper size<div className="select-wrap"><select value={pageSize} onChange={e=>setPageSize(e.target.value as "letter"|"a4")}><option value="letter">US Letter</option><option value="a4">A4</option></select><ChevronDown/></div></label>
    {kind==="wordSearch"&&<label>Side margins · {design.margin}<input type="range" min={45} max={125} step={5} value={design.margin} onChange={e=>setDesign({...design,margin:+e.target.value})}/></label>}
    <label className="check"><input type="checkbox" checked={highContrast} onChange={e=>setHighContrast(e.target.checked)}/><span>High-contrast print mode</span></label><label className="check"><input type="checkbox" checked={puzzleOnly} onChange={e=>setPuzzleOnly(e.target.checked)}/><span>Content only — hide page header and branding</span></label>
  </Panel>;
  return <div className={`app ${showPreview?"view-preview":"view-edit"} ${highContrast?"contrast":""}`}>
    <header><div className="brand"><span className="brand-mark"><Grid3X3 size={22}/></span><div><strong>Puzzle Press</strong><small>Worksheet studio</small></div></div><div className="header-actions"><button className="quiet" aria-label="Load project JSON" onClick={()=>fileRef.current?.click()}><Upload/>Load</button><button className="quiet" disabled={invalidMaze||invalidWordList||kind==="wordSearch"&&!safe} aria-label="Save project JSON" onClick={saveProject}><Save/>Save</button><input ref={fileRef} hidden type="file" accept="application/json" onChange={e=>{const file=e.target.files?.[0];if(file) loadProject(file);e.target.value="";}}/>
        <button className="export-top" popoverTarget="exports" disabled={!safe}><Download/>Export<ChevronDown/></button>
        <div id="exports" popover="auto" onClick={e=>e.currentTarget.hidePopover()}>
          <button disabled={!safe} onClick={()=>exportAction("pdf")}><FileDown/>PDF document</button>
          {kind!=="qrCode" && <button disabled={!safe} onClick={()=>{setBatchError("");batchDialog.current?.showModal()}}><FileDown/>{batchName} pack PDF</button>}
          <button disabled={!safe} onClick={()=>exportAction("svg")}><Download/>SVG artwork</button>
          <button disabled={!safe} onClick={()=>exportAction("png")}><Download/>PNG image</button>
          <button disabled={!safe} onClick={()=>exportAction("jpeg")}><Download/>JPEG image</button>
          <button disabled={!safe} onClick={()=>{setShowPreview(true);setSequence(false);setHover(-1);setReveal(-1);requestAnimationFrame(()=>window.print());}}><Printer/>Print worksheet</button>
        </div>
      </div>
    </header>
    <div className="mobile-switch segmented">
      <button aria-pressed={!showPreview} onClick={()=>setShowPreview(false)}>Edit</button>
      <button disabled={invalidMaze && !showPreview} aria-pressed={showPreview} onClick={()=>setShowPreview(true)}>Preview</button>
    </div>
    <dialog className="batch" aria-label={batchName+" pack PDF"} ref={batchDialog} onCancel={()=>batchAbort.current?.abort()}>
      <h2>{batchName} pack PDF</h2>
      <p>{kind==="wordSearch"&&mixed?"Cycle through Easy, Medium and Hard presets with the same list.":"Start with this puzzle and add unique layouts using the same settings."}</p>
      <label>Number of {kind==="maze"?"mazes":"word searches"} (2–10)
        <input type="number" min={2} max={10} disabled={progress!==null} value={count||""} onChange={e=>setCount(+e.target.value)}/>
      </label>
      <label><input type="checkbox" checked={keys} disabled={progress!==null} onChange={e=>setKeys(e.target.checked)}/> Append answer keys in order</label>
      {kind==="wordSearch"&&<label><input type="checkbox" checked={mixed} disabled={progress!==null} onChange={e=>setMixed(e.target.checked)}/> Mix difficulty levels</label>}
      {batchError && <div role="alert" className="error">{batchError}</div>}
      <button className="generate" disabled={progress!==null||!Number.isInteger(count)||count<2||count>10} onClick={exportBatch}>
        {progress===null?"Download PDF":"Creating "+progress+" of "+count*(keys?2:1)+" pages…"}
      </button>
      <button className="maze-tool" onClick={()=>{batchAbort.current?.abort();batchDialog.current?.close()}}>Cancel</button>
    </dialog>
    <main>
      <aside className="settings-panel">
        <h1>Generator</h1>
        <div className="type-switch three-way" role="group" aria-label="Generator type"><button aria-pressed={kind==="wordSearch"} className={kind==="wordSearch"?"active":""} onClick={()=>changeKind("wordSearch")}><Grid3X3/>Word search</button><button aria-pressed={kind==="maze"} className={kind==="maze"?"active":""} onClick={()=>changeKind("maze")}><Route/>Maze</button><button aria-pressed={kind==="qrCode"} className={kind==="qrCode"?"active":""} onClick={()=>changeKind("qrCode")}><QrCode/>QR code</button></div>
        <GeneratorContext.Provider key={kind} value={kind}>
          {kind==="qrCode"?<QRBuilder value={qr} onChange={setQr} details={details} printing={printing}/>:<>
            {details}
            {kind==="wordSearch"?<WordControls printing={printing} highContrast={highContrast} key={generationRequest} words={words} setWords={setWords} d={design} setDesign={setDesign} level={difficulty} setLevel={setDifficulty} issues={wordListIssues} limit={wordList.maxWords} {...{rows,columns,setRows,setColumns,seed,setSeed}}/>:
              <MazeControls printing={printing} startIcon={startIcon} endIcon={endIcon} setStartIcon={setStartIcon} setEndIcon={setEndIcon}
                {...{rows,columns,seed,difficulty,maze,setRows,setColumns,setSeed,setDifficulty,setMaze}}/>}
          </>}
        </GeneratorContext.Provider>
        {error&&<div className="error"><CircleAlert/><span>{error}</span></div>}
        {kind==="maze"?<div className="action-bar"><button className="generate" disabled={busy || !validSize(rows)||!validSize(columns)} onClick={()=>{setSeed(randomSeed());setMaze({...maze,legacy:false});if(preview==="validation")setPreview("puzzle");setShowPreview(true)}}><Shuffle/>New maze</button></div>:kind!=="qrCode" && <div className="action-bar">
          <button className="generate" disabled={wordListIssues.length>0||badDimensions} onClick={()=>{
            setDesign({...design,legacy:false});setSeed(randomSeed());
            if(preview==="validation")setPreview("puzzle");
            if(window.matchMedia("(max-width:760px)").matches)setShowPreview(true);
          }}><Shuffle/>New word search</button>
        </div>}
      </aside>
      <section className="workspace">
        <div className="workspace-top">
          <div className="segmented" role="group" aria-label="Preview mode">
            <button aria-pressed={preview==="puzzle"} onClick={()=>setPreview("puzzle")}>Worksheet</button>
            {kind!=="qrCode" && <button aria-pressed={preview==="answer"} onClick={()=>setPreview("answer")}><KeyRound/>Answer key</button>}
            <button aria-pressed={preview==="validation"} onClick={()=>setPreview("validation")}>Checks</button>
          </div>
          {kind==="maze" && preview!=="validation" && <button disabled={!safe} className="maze-tool play" onClick={()=>{setPreview("answer");setPlaying(!playing)}}>
            {playing?<><Square size={14}/>Stop</>:<><Play size={14}/>Trace solution</>}
          </button>}
          {preview!=="validation" && <button className="zoom" aria-label={zoom?"Fit page":"Zoom in"} disabled={!svg} onClick={()=>setZoom(!zoom)}>{zoom?<Minimize2/>:<Maximize2/>}</button>}
        </div>
        {kind==="wordSearch" && (pending||busy||invalidWordList||error) && <div role="status" className="pending word-status">{error||wordListIssues[0]||(invalidSettings?"Check the grid size and seed.":"Updating word search…")}</div>}
        {puzzle?.type==="wordSearch" && safe && preview!=="validation" && <div className="reveal-tools">
          <select aria-label="Reveal a word" value={reveal} onChange={e=>{setSequence(false);setReveal(+e.target.value)}}>
            <option value={-1}>Reveal a word</option>
            {puzzle.displayWords.map((w,i)=><option key={w} value={i}>{w}</option>)}
          </select>
          <button className="maze-tool" onClick={()=>{setHover(-1);setSequence(!sequence);setReveal(sequence?-1:0)}}>{sequence?"Stop":"Play answers"}</button>
          {focused>=0&&<span>Preview only</span>}
          {focused>=0&&<button className="maze-tool" onClick={()=>{setSequence(false);setReveal(-1);setHover(-1)}}>Reset preview</button>}
        </div>}
        <div className={zoom?"canvas-area zoomed":"canvas-area"}>{preview==="validation" && <Validation report={safe?report:null} maze={safe && puzzle?.type==="maze"?puzzle:undefined} level={maze.legacy?"Original":difficulty}/>}{svg?<div ref={paperRef} className={`${preview==="puzzle"?"student":""} ${preview==="validation"?"print-only":""} paper ${pageSize}`} onMouseMove={e=>{if(!sequence)setHover(Number((e.target as SVGElement).dataset.word??-1))}} onMouseLeave={()=>setHover(-1)} onClick={e=>{const id=(e.target as SVGElement).dataset.word;if(id!==undefined){setSequence(false);setHover(-1);setReveal(reveal===+id?-1:+id)}}} dangerouslySetInnerHTML={{__html:viewSvg}}/>:preview!=="validation" && <div className="empty"><Grid3X3/><h3>{error || (invalidMaze?"Check the dimensions and seed in Edit.":invalidWordList?"Check your word list":"Preparing preview…")}</h3></div>}</div>
      </section>
    </main>
  </div>;
}
function QRBuilder({value,onChange,details,printing}:{details:React.ReactNode;printing:React.ReactNode;value:QRSettings;onChange:React.Dispatch<React.SetStateAction<QRSettings>>}){
  const update=<K extends keyof QRSettings>(key:K,next:QRSettings[K])=>onChange(current=>({...current,[key]:next}));
  const chooseIcon=(icon:QRIcon)=>onChange(current=>({...current,icon,errorCorrection:icon==="none"?current.errorCorrection:"H"}));
  return <>
  <Panel name="QR content" expanded summary={{url:"Website",vcard:"Contact",sms:"Text message",email:"Email"}[value.payloadType]}><label>Type<div className="select-wrap"><select value={value.payloadType} onChange={event=>update("payloadType",event.target.value as QRSettings["payloadType"])}><option value="url">URL / Website</option><option value="vcard">vCard / Contact</option><option value="sms">Text message</option><option value="email">Email</option></select><ChevronDown/></div></label>{value.payloadType==="url"&&<label>Website URL<input value={value.url} onChange={event=>update("url",event.target.value)} placeholder="https://example.com"/><small>Opens a website, menu, or online resource.</small></label>}{value.payloadType==="vcard"&&<><label>Contact name<input value={value.contactName} onChange={event=>update("contactName",event.target.value)} placeholder="Taylor Morgan"/></label><div className="two-col"><label>Phone<input value={value.contactPhone} onChange={event=>update("contactPhone",event.target.value)}/></label><label>Email<input value={value.contactEmail} onChange={event=>update("contactEmail",event.target.value)}/></label></div><div className="two-col"><label>Company<input value={value.contactCompany} onChange={event=>update("contactCompany",event.target.value)}/></label><label>Job title<input value={value.contactTitle} onChange={event=>update("contactTitle",event.target.value)}/></label></div><label>Website<input value={value.contactWebsite} onChange={event=>update("contactWebsite",event.target.value)}/></label><label>Address<input value={value.contactAddress} onChange={event=>update("contactAddress",event.target.value)}/></label></>}{value.payloadType==="sms"&&<><label>Phone number<input value={value.smsPhone} onChange={event=>update("smsPhone",event.target.value)} placeholder="+1 555 123 4567"/></label><label>Message<textarea rows={4} value={value.smsMessage} onChange={event=>update("smsMessage",event.target.value)} placeholder="Write the pre-filled message"/></label></>}{value.payloadType==="email"&&<><label>Recipient<input type="email" value={value.emailTo} onChange={event=>update("emailTo",event.target.value)} placeholder="hello@example.com"/></label><label>Subject<input value={value.emailSubject} onChange={event=>update("emailSubject",event.target.value)}/></label><label>Message<textarea rows={4} value={value.emailBody} onChange={event=>update("emailBody",event.target.value)}/></label></>}</Panel>
  {details}
  <Panel name="QR appearance" expanded summary={value.foreground.toUpperCase()}><div className="two-col"><label>Foreground<div className="color-picker"><input type="color" value={value.foreground} onChange={event=>update("foreground",event.target.value)}/><output>{value.foreground.toUpperCase()}</output></div></label><label>Background<div className="color-picker"><input type="color" value={value.background} onChange={event=>update("background",event.target.value)}/><output>{value.background.toUpperCase()}</output></div></label></div></Panel>
  <Panel name="Center icon" expanded summary={iconName(value.icon)}><IconPicker label="Center icon" value={value.icon} onChange={chooseIcon} includeNone/>{value.icon!=="none"&&<><div className="two-col"><label>Icon color<div className="color-picker"><input type="color" value={value.iconColor} onChange={event=>update("iconColor",event.target.value)}/><output>{value.iconColor.toUpperCase()}</output></div></label><label>Icon size <span>{value.iconSize}%</span><input type="range" min="8" max="18" value={value.iconSize} onChange={event=>update("iconSize",Number(event.target.value))}/></label></div><small className="qr-note">The icon is limited to a scan-safe center shield.</small></>}</Panel>
  {printing}
  <Panel name="Advanced" summary={{M:"Medium",Q:"Quartile",H:"High"}[value.errorCorrection]+" correction"}><label>Error correction<div className="select-wrap"><select value={value.errorCorrection} disabled={value.icon!=="none"} onChange={event=>update("errorCorrection",event.target.value as QRSettings["errorCorrection"])}><option value="M">Medium</option><option value="Q">Quartile</option><option value="H">High</option></select><ChevronDown/></div><small>{value.icon==="none"?"Higher correction creates a more resilient code.":"High correction is required with a center icon."}</small></label></Panel>
  </>;
}
function Validation({report,maze,level}:{report:ValidationReport|null;maze?:MazeResult;level:string}){return <div className="validation-card"><div className="validation-title"><span className={report?.valid?"valid-icon":"invalid-icon"}>{report?.valid?<Check/>:<CircleAlert/>}</span><div><span>VALIDATION REPORT</span><h2>{report?.valid?"Output verified":"Waiting for valid output"}</h2><p>{report?.valid?"Every required validation check passed. This output is safe to export.":"Generate your content to run all validation checks."}</p></div></div>{maze && <Stats maze={maze} level={level}/>}<div className="checks">{report?.items.map(item=><div key={item.label}><span>{item.ok?<Check/>:<CircleAlert/>}{item.label}</span><strong>{item.value}</strong></div>)}</div>{report?.valid&&<div className="seal"><Check/><div><strong>Ready to export</strong><span>Generated output is validated.</span></div></div>}</div>}
createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);

function Stats({maze,level}:{maze:MazeResult;level:string}) {
  const {steps,turns,decisions,deadEnds}=mazeStats(maze);
  return <div className="maze-stats">{Object.entries({Difficulty:level,Steps:steps,Turns:turns,Decisions:decisions,"Dead ends":deadEnds}).map(([label,n])=><div key={label}>{label}<strong>{n}</strong></div>)}</div>;
}

type Difficulty=WorkspaceSnapshot["difficulty"];
const iconName=(id:QRIcon)=>QR_ICON_OPTIONS.find(o=>o.id===id)?.label??id;
function MazeControls({printing,startIcon,endIcon,setStartIcon,setEndIcon,rows,columns,seed,difficulty,maze,setRows,setColumns,setSeed,setDifficulty,setMaze}:{
  printing:React.ReactNode;startIcon:QRIcon;endIcon:QRIcon;setStartIcon:(icon:QRIcon)=>void;setEndIcon:(icon:QRIcon)=>void;
  rows:number;columns:number;seed:string;difficulty:Difficulty;maze:MazeSettings;
  setRows:(n:number)=>void;setColumns:(n:number)=>void;setSeed:(s:string)=>void;
  setDifficulty:(d:Difficulty)=>void;setMaze:(m:MazeSettings)=>void;
}) {
  const tips={easy:"Shorter routes with fewer decisions.",medium:"A balance of turns and wrong paths.",hard:"More demanding routes with twists and detours."};
  const update=(patch:Partial<MazeSettings>)=>setMaze({...maze,legacy:false,...patch});
  const dimension=(label:string,value:number,set:(n:number)=>void)=><label>{label}
    <input type="number" min="5" max="50" value={value||""} aria-invalid={!validSize(value)} onChange={e=>{set(+e.target.value);update({})}}/>
    {!validSize(value)&&<small className="word-feedback">Whole number, 5–50</small>}
  </label>;
  return <div className="maze-options">
    <Panel name="Start & finish" expanded summary={iconName(startIcon)+" → "+iconName(endIcon)}>
          <div className="maze-icons">
            <IconPicker label="Start icon" value={startIcon} onChange={setStartIcon}/>
            <button className="maze-tool" aria-label="Swap icons" title="Swap icons" onClick={()=>{setStartIcon(endIcon);setEndIcon(startIcon)}}><ArrowLeftRight size={16}/></button>
            <IconPicker label="Finish icon" value={endIcon} onChange={setEndIcon}/>
          </div>
          <label className="check"><input type="checkbox" checked={maze.labels} onChange={e=>setMaze({...maze,labels:e.target.checked})}/><span>Label start and finish</span></label>

    <label>Entrance and exit<select value={maze.entrance} onChange={e=>update({entrance:e.target.value as MazeSettings["entrance"]})}>
      <option value="vertical">Top to bottom</option><option value="horizontal">Left to right</option><option value="corners">Opposite corners</option><option value="random">Random edges</option>
    </select></label>

    </Panel>
    <Panel name="Puzzle setup" expanded summary={(maze.legacy?"Original":difficulty)+" · "+rows+"×"+columns}>
    <h2>Difficulty</h2>
    <div className="choices">{(["easy","medium","hard"] as const).map((level,i)=>
      <button key={level} aria-label={level[0].toUpperCase()+level.slice(1)} aria-pressed={!maze.legacy && difficulty===level} onClick={()=>{setDifficulty(level);update({})}}>
        <span aria-hidden="true">{"▂▄▆".slice(0,i+1)}</span>{level}
      </button>)}</div>
    <small>{maze.legacy?"Original layout retained. Choose a level to regenerate.":tips[difficulty]}</small>
    <h2>Grid size</h2>
    <div className="choices">{[10,20,30,40].map(n=><button key={n} aria-pressed={rows===n&&columns===n} onClick={()=>{setRows(n);setColumns(n);update({})}}>{n}×{n}</button>)}</div>
    <label>Maze style<select value={maze.style} onChange={e=>update({style:e.target.value as MazeSettings["style"]})}>
      <option value="mixed">Mixed</option><option value="branching">Branching</option><option value="straight">Straight corridors</option><option value="winding">Winding</option>
    </select></label>
    </Panel>
    {(["wallWidth","routeWidth"] as const).map(key=><Panel key={key} name={key==="wallWidth"?"Appearance":"Answer key"} summary={Math.round(maze[key]*100)+"%"}>
      <label>{key==="wallWidth"?"Wall thickness":"Answer line thickness"} · {Math.round(maze[key]*100)}%
        <input type="range" min=".65" max="1.6" step=".05" value={maze[key]} onChange={e=>setMaze({...maze,[key]:+e.target.value})}/>
      </label>
    </Panel>)}
    {printing}
    <Panel name="Advanced" summary={validSize(rows)&&validSize(columns)&&seed.trim()?rows+"×"+columns+" · "+seed:"Check settings"}>
    <div className="two-col">{dimension("Rows",rows,setRows)}{dimension("Columns",columns,setColumns)}</div>
    <label>Seed<input value={seed} aria-invalid={!seed.trim()} onChange={e=>{setSeed(e.target.value);update({})}}/>
      {!seed.trim()?<small className="word-feedback">Enter a seed or choose New maze.</small>:<small>Same seed and settings give the same maze.</small>}
    </label>

    </Panel>
  </div>;
}
