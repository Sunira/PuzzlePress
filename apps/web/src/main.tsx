import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, ChevronDown, CircleAlert, Download, FileDown, FileJson, Grid3X3, KeyRound, QrCode, Route, Printer, RefreshCw, Save, Shuffle, Sparkles, Upload } from "lucide-react";
import { generateMaze, generateQRCode, generateWordSearch, normalizeWords, QR_ICON_IDS, validateMaze, validateQRCode, validateWordSearch, type MazeResult, type QRCodeResult, type QRCodeOptions, type QRIcon, type ValidationReport, type WordSearchResult } from "@puzzle-press/puzzle-engine";
import { getWordListLayout, QR_ICON_OPTIONS, renderWorksheet } from "@puzzle-press/renderer";
import { downloadSvg, downloadText, svgToJpeg, svgToPdf, svgToPng } from "@puzzle-press/export";
import { z } from "zod";
import "./styles.css";
import "./print.css";
import "./controls.css";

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
const ProjectSchema = z.object({ version:z.literal(1), kind:z.enum(["wordSearch","maze","qrCode"]), settings:z.object({ rows:z.number().min(5).max(50), columns:z.number().min(5).max(50), seed:z.string().min(1), difficulty:z.enum(["easy","medium","hard"]), words:z.string(), title:z.string(), instructions:z.string(), theme:z.enum(["classroom","ocean","space","garden"]).optional(), accentColor:z.string().regex(/^#[0-9a-f]{6}$/i).optional(), startIcon:MazeIconSchema.optional(), endIcon:MazeIconSchema.optional(), pageSize:z.enum(["letter","a4"]), highContrast:z.boolean(), puzzleOnly:z.boolean().optional(), qr:QRSettingsSchema.optional() }) });
const LEGACY_THEME_COLORS = { classroom:"#145c52", ocean:"#146b8c", space:"#5946a8", garden:"#5f772b" } as const;
const LOCAL_STORAGE_KEY = "puzzle-press:current-project";
const LocalProjectSchema = ProjectSchema.extend({ preview: z.enum(["puzzle","answer","validation"]).optional() });
type WorkspaceSnapshot = { kind: Kind; rows: number; columns: number; seed: string; difficulty: "easy"|"medium"|"hard"; words: string; title: string; instructions: string; accentColor: string; startIcon: QRIcon; endIcon: QRIcon; pageSize: "letter"|"a4"; highContrast: boolean; puzzleOnly: boolean; preview: Preview; qr: QRSettings };
const LEGACY_MAZE_ICON_MAP: Record<string,QRIcon> = {"★":"star","▶":"plane","●":"circleGauge","◆":"mapPin","⌂":"hotel","⚑":"mapPin","✓":"mapPinCheck"};
const normalizeMazeIcon = (icon:string|undefined,fallback:QRIcon):QRIcon => LEGACY_MAZE_ICON_MAP[icon || ""] || (QR_ICON_IDS.includes(icon as QRIcon) ? icon as QRIcon : fallback);
const DEFAULT_WORKSPACE: WorkspaceSnapshot = { kind:"wordSearch", rows:20, columns:20, seed:"cosmic-42", difficulty:"medium", words:DEFAULT_WORDS, title:"Cosmic Word Quest", instructions:"Find every hidden word in the grid below.", accentColor:"#5946a8", startIcon:"star", endIcon:"mapPinCheck", pageSize:"letter", highContrast:false, puzzleOnly:false, preview:"puzzle", qr:DEFAULT_QR_SETTINGS };
function loadWorkspace(): WorkspaceSnapshot {
  if (typeof window === "undefined") return { ...DEFAULT_WORKSPACE };
  try {
    const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!stored) return { ...DEFAULT_WORKSPACE };
    const project = LocalProjectSchema.parse(JSON.parse(stored));
    const settings = project.settings;
    return { kind:project.kind, rows:settings.rows, columns:settings.columns, seed:settings.seed, difficulty:settings.difficulty, words:settings.words, title:settings.title, instructions:settings.instructions, accentColor:settings.accentColor || LEGACY_THEME_COLORS[settings.theme || "classroom"], startIcon:normalizeMazeIcon(settings.startIcon,"star"), endIcon:normalizeMazeIcon(settings.endIcon,"mapPinCheck"), pageSize:settings.pageSize, highContrast:settings.highContrast, puzzleOnly:settings.puzzleOnly || false, preview:project.preview || "puzzle", qr:settings.qr || DEFAULT_QR_SETTINGS };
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
  const settings=useMemo(()=>({rows,columns,seed,difficulty,words,title,instructions,accentColor,startIcon,endIcon,pageSize,highContrast,puzzleOnly,qr}),[rows,columns,seed,difficulty,words,title,instructions,accentColor,startIcon,endIcon,pageSize,highContrast,puzzleOnly,qr]);
  const normalizedWords = useMemo(() => normalizeWords(words.split(/\n|,/)), [words]);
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
  const invalidWordList = kind === "wordSearch" && wordListIssues.length > 0;
  const generate = () => {
    if (invalidWordList) return;
    setBusy(true);
    setError("");
    requestAnimationFrame(() => {
      try {
        let next: Puzzle;
        if (kind === "wordSearch") {
          const directions = difficulty === "easy" ? ["horizontal", "vertical"] as const : ["horizontal", "vertical", "diagonalDown", "diagonalUp"] as const;
          next = generateWordSearch({ rows, columns, words: words.split(/\n|,/), directions: [...directions], allowOverlap: difficulty !== "easy", allowReverse: difficulty === "hard", seed });
        } else if (kind === "maze") {
          next = generateMaze(rows, columns, seed);
        } else {
          next = generateQRCode(qr);
        }
        setPuzzle(next);
        setReport(next.type === "maze" ? validateMaze(next) : next.type === "wordSearch" ? validateWordSearch(next) : validateQRCode(next));
      } catch (e) {
        setPuzzle(null);
        setReport(null);
        setError(e instanceof Error ? e.message : "Generation failed.");
      } finally {
        setBusy(false);
      }
    });
  };
  useEffect(()=>{generate();},[]);
  useEffect(()=>{if(generationRequest>0)generate();},[generationRequest]);
  useEffect(()=>{if(kind!=="qrCode")return;const timer=window.setTimeout(generate,150);return()=>window.clearTimeout(timer);},[kind,qr]);
  useEffect(()=>{try{window.localStorage.setItem(LOCAL_STORAGE_KEY,JSON.stringify({version:1,kind,settings,preview}));}catch{}},[kind,settings,preview]);
  const svg=useMemo(()=>puzzle && !invalidWordList?renderWorksheet(puzzle,{title,instructions,accentColor,startIcon,endIcon,pageSize,answerKey:preview==="answer",highContrast,puzzleOnly}):"",[puzzle,invalidWordList,title,instructions,accentColor,startIcon,endIcon,pageSize,preview,highContrast,puzzleOnly]);
  const safe = report?.valid && puzzle && !invalidWordList;
  const fallbackFilename=kind==="qrCode"?"qr-code":kind==="maze"?"maze":"word-search";
  const filename=`${title.trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"")||fallbackFilename}${preview==="answer"?"-answer-key":""}`;
  const generateLabel=kind==="qrCode"?"Generate QR code":kind==="maze"?"Generate maze":"Generate word search";
  const saveProject=()=>downloadText(JSON.stringify({version:1,kind,settings},null,2),`${filename}.json`,"application/json");
  const loadProject=async(file:File)=>{try{const data=ProjectSchema.parse(JSON.parse(await file.text()));setKind(data.kind);setRows(data.settings.rows);setColumns(data.settings.columns);setSeed(data.settings.seed);setDifficulty(data.settings.difficulty);setWords(data.settings.words);setTitle(data.settings.title);setInstructions(data.settings.instructions);setAccentColor(data.settings.accentColor || LEGACY_THEME_COLORS[data.settings.theme || "classroom"]);setStartIcon(normalizeMazeIcon(data.settings.startIcon,"star"));setEndIcon(normalizeMazeIcon(data.settings.endIcon,"mapPinCheck"));setPageSize(data.settings.pageSize);setHighContrast(data.settings.highContrast);setPuzzleOnly(data.settings.puzzleOnly || false);setQr(data.settings.qr || DEFAULT_QR_SETTINGS);setPuzzle(null);setReport(null);setError("");setGenerationRequest(request=>request+1);}catch{setError("That project file is invalid or unsupported.");}};
  const exportAction=async(type:"svg"|"png"|"jpeg"|"pdf")=>{if(!safe)return;if(type==="svg")downloadSvg(svg,`${filename}.svg`);if(type==="png")await svgToPng(svg,`${filename}.png`);if(type==="jpeg")await svgToJpeg(svg,`${filename}.jpg`);if(type==="pdf")await svgToPdf(svg,`${filename}.pdf`,pageSize);};
  const changeKind=(next:Kind)=>{setKind(next);setPuzzle(null);setReport(null);setError("");if(next==="maze"){setRows(25);setColumns(25);setTitle("The Winding Way");setInstructions("Find a path from START to FINISH.");}else if(next==="qrCode"){setPreview("puzzle");setTitle("Scan Me");setInstructions("Scan this QR code with your phone.");}else{setRows(20);setColumns(20);setTitle("Cosmic Word Quest");setInstructions("Find every hidden word in the grid below.");}};
  return <div className={`app ${highContrast?"contrast":""}`}>
    <header><div className="brand"><span className="brand-mark"><Grid3X3 size={22}/></span><div><strong>Puzzle Press</strong><small>Worksheet studio</small></div></div><div className="header-actions"><button className="quiet" onClick={()=>fileRef.current?.click()}><Upload/>Load</button><button className="quiet" onClick={saveProject}><Save/>Save</button><input ref={fileRef} hidden type="file" accept="application/json" onChange={e=>e.target.files?.[0]&&loadProject(e.target.files[0])}/><button className="export-top" disabled={!safe} onClick={()=>exportAction("pdf")}><FileDown/>Export PDF</button></div></header>
    <main>
      <aside className="settings-panel">
        <div className="panel-heading"><div><span>BUILDER</span><h1>Create your worksheet</h1></div><Sparkles size={20}/></div>
        <div className="type-switch three-way" role="group" aria-label="Generator type"><button className={kind==="wordSearch"?"active":""} onClick={()=>changeKind("wordSearch")}><Grid3X3/>Word search</button><button className={kind==="maze"?"active":""} onClick={()=>changeKind("maze")}><Route/>Maze</button><button className={kind==="qrCode"?"active":""} onClick={()=>changeKind("qrCode")}><QrCode/>QR code</button></div>
        {kind==="qrCode"?<QRBuilder value={qr} onChange={setQr}/>:<><section><h2>Content</h2>{kind==="wordSearch"&&<label>
          Word list <span>{normalizedWords.length} of {wordList.maxWords} unique words</span>
          <textarea
            rows={7}
            value={words}
            onChange={e => { setWords(e.target.value); setError(""); }}
            aria-describedby="word-help word-feedback"
            aria-invalid={invalidWordList}
          />
          <small id="word-help">
            Use up to {maxWordLength} letters per word. Separate entries with new lines or commas. Spaces appear only in the list.
            Words over {wordList.longWordThreshold} letters lower the list limit to {wordList.longWordMaxWords} words.
          </small>
          <small id="word-feedback" className="word-feedback" aria-live="polite">{wordListIssues.join(" ")}</small>
        </label>}<label>Title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={54}/></label><label>Instructions<input value={instructions} onChange={e=>setInstructions(e.target.value)} maxLength={90}/></label></section><section><h2>Puzzle setup</h2><div className="two-col"><label>Rows<input type="number" min="5" max="50" value={rows} onChange={e=>setRows(+e.target.value)}/></label><label>Columns<input type="number" min="5" max="50" value={columns} onChange={e=>setColumns(+e.target.value)}/></label></div><label>Difficulty<div className="select-wrap"><select value={difficulty} onChange={e=>setDifficulty(e.target.value as typeof difficulty)}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select><ChevronDown/></div></label><label>Seed<div className="seed-control"><input value={seed} onChange={e=>setSeed(e.target.value)} required/><button type="button" onClick={()=>setSeed(randomSeed())} aria-label="Generate a new random seed"><Shuffle/>New</button></div><small>Same settings + seed = same puzzle</small></label></section></>}
        <section><h2>Worksheet</h2><div className="two-col"><label>Color<div className="color-picker"><input type="color" value={accentColor} onChange={e=>setAccentColor(e.target.value)} aria-label="Worksheet accent color"/><output>{accentColor.toUpperCase()}</output></div></label><label>Page<div className="select-wrap"><select value={pageSize} onChange={e=>setPageSize(e.target.value as "letter"|"a4")}><option value="letter">US Letter</option><option value="a4">A4</option></select><ChevronDown/></div></label></div>{kind==="maze"&&<div className="two-col"><LucideIconSelect label="Start icon" value={startIcon} onChange={setStartIcon}/><LucideIconSelect label="Finish icon" value={endIcon} onChange={setEndIcon}/></div>}<label className="check"><input type="checkbox" checked={highContrast} onChange={e=>setHighContrast(e.target.checked)}/><span>High-contrast print mode</span></label><label className="check"><input type="checkbox" checked={puzzleOnly} onChange={e=>setPuzzleOnly(e.target.checked)}/><span>Content only — hide page header and branding</span></label></section>
        {error&&<div className="error"><CircleAlert/><span>{error}</span></div>}
        <button className="generate" onClick={generate} disabled={busy || invalidWordList}><RefreshCw className={busy?"spin":""}/>{busy?"Generating…":generateLabel}</button>
      </aside>
      <section className="workspace">
        <div className="workspace-top"><div><span className="eyebrow">LIVE PREVIEW</span><h2>{title||"Untitled puzzle"}</h2></div><div className="segmented" role="tablist"><button className={preview==="puzzle"?"active":""} onClick={()=>setPreview("puzzle")}>Worksheet</button>{kind!=="qrCode"&&<button className={preview==="answer"?"active":""} onClick={()=>setPreview("answer")}><KeyRound/>Answer key</button>}<button className={preview==="validation"?"active":""} onClick={()=>setPreview("validation")}>Validation</button></div></div>
        <div className="canvas-area">{preview==="validation"?<Validation report={report}/>:svg?<div className={`paper ${pageSize}`} dangerouslySetInnerHTML={{__html:svg}}/>:<div className="empty"><Grid3X3/><h3>Ready to create</h3><p>Choose a generator, adjust the settings, then create a validated worksheet.</p></div>}</div>
      </section>
      <aside className="export-panel"><div className="status"><span className={safe?"ready":"waiting"}>{safe?<Check/>:<CircleAlert/>}</span><div><strong>{safe?"Ready to export":"Needs validation"}</strong><small>{invalidWordList?"Fix the word list first":safe?"All structural checks passed":"Generate valid content first"}</small></div></div><section><h2>Export</h2><p>Exports use the exact SVG shown in the preview.</p><button disabled={!safe} onClick={()=>exportAction("pdf")}><FileDown/>PDF document<span>Best for printing</span></button><button disabled={!safe} onClick={()=>exportAction("svg")}><Download/>SVG artwork<span>Crisp at any size</span></button><button disabled={!safe} onClick={()=>exportAction("png")}><Download/>PNG image<span>High resolution</span></button><button disabled={!safe} onClick={()=>exportAction("jpeg")}><Download/>JPEG image<span>Ready to share</span></button><button disabled={!safe} onClick={()=>window.print()}><Printer/>Print worksheet<span>Browser print</span></button></section><section className="project"><h2>Project</h2><button onClick={saveProject}><FileJson/>Save project JSON</button><button onClick={()=>fileRef.current?.click()}><Upload/>Load project JSON</button></section><div className="privacy"><Check/><span>Generated locally. Your content never leaves this device.</span></div></aside>
    </main>
  </div>;
}
function LucideIconSelect({label,value,onChange,includeNone=false}:{label:string;value:QRIcon;onChange:(icon:QRIcon)=>void;includeNone?:boolean}){
  const selected = QR_ICON_OPTIONS.find(option=>option.id===value) || QR_ICON_OPTIONS[1];
  const SelectedIcon = selected.Icon;
  const options = [...(includeNone ? QR_ICON_OPTIONS : QR_ICON_OPTIONS.filter(option=>option.id!=="none"))].sort((a,b)=>a.label.localeCompare(b.label));
  return <label>{label}<div className="lucide-icon-select"><span className="lucide-icon-preview" aria-hidden="true"><SelectedIcon/></span><div className="select-wrap"><select value={value} onChange={event=>onChange(event.target.value as QRIcon)} aria-label={`${label} selection`}>{options.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}</select><ChevronDown/></div></div></label>;
}
function QRBuilder({value,onChange}:{value:QRSettings;onChange:React.Dispatch<React.SetStateAction<QRSettings>>}){
  const update=<K extends keyof QRSettings>(key:K,next:QRSettings[K])=>onChange(current=>({...current,[key]:next}));
  const chooseIcon=(icon:QRIcon)=>onChange(current=>({...current,icon,errorCorrection:icon==="none"?current.errorCorrection:"H"}));
  return <section className="qr-builder"><h2>QR content</h2><label>Type<div className="select-wrap"><select value={value.payloadType} onChange={event=>update("payloadType",event.target.value as QRSettings["payloadType"])}><option value="url">URL / Website</option><option value="vcard">vCard / Contact</option><option value="sms">Text message</option><option value="email">Email</option></select><ChevronDown/></div></label>{value.payloadType==="url"&&<label>Website URL<input value={value.url} onChange={event=>update("url",event.target.value)} placeholder="https://example.com"/><small>Opens a website, menu, or online resource.</small></label>}{value.payloadType==="vcard"&&<><label>Contact name<input value={value.contactName} onChange={event=>update("contactName",event.target.value)} placeholder="Taylor Morgan"/></label><div className="two-col"><label>Phone<input value={value.contactPhone} onChange={event=>update("contactPhone",event.target.value)}/></label><label>Email<input value={value.contactEmail} onChange={event=>update("contactEmail",event.target.value)}/></label></div><div className="two-col"><label>Company<input value={value.contactCompany} onChange={event=>update("contactCompany",event.target.value)}/></label><label>Job title<input value={value.contactTitle} onChange={event=>update("contactTitle",event.target.value)}/></label></div><label>Website<input value={value.contactWebsite} onChange={event=>update("contactWebsite",event.target.value)}/></label><label>Address<input value={value.contactAddress} onChange={event=>update("contactAddress",event.target.value)}/></label></>}{value.payloadType==="sms"&&<><label>Phone number<input value={value.smsPhone} onChange={event=>update("smsPhone",event.target.value)} placeholder="+1 555 123 4567"/></label><label>Message<textarea rows={4} value={value.smsMessage} onChange={event=>update("smsMessage",event.target.value)} placeholder="Write the pre-filled message"/></label></>}{value.payloadType==="email"&&<><label>Recipient<input type="email" value={value.emailTo} onChange={event=>update("emailTo",event.target.value)} placeholder="hello@example.com"/></label><label>Subject<input value={value.emailSubject} onChange={event=>update("emailSubject",event.target.value)}/></label><label>Message<textarea rows={4} value={value.emailBody} onChange={event=>update("emailBody",event.target.value)}/></label></>}<section className="qr-style"><h2>QR style</h2><div className="two-col"><label>Foreground<div className="color-picker"><input type="color" value={value.foreground} onChange={event=>update("foreground",event.target.value)}/><output>{value.foreground.toUpperCase()}</output></div></label><label>Background<div className="color-picker"><input type="color" value={value.background} onChange={event=>update("background",event.target.value)}/><output>{value.background.toUpperCase()}</output></div></label></div><label>Error correction<div className="select-wrap"><select value={value.errorCorrection} disabled={value.icon!=="none"} onChange={event=>update("errorCorrection",event.target.value as QRSettings["errorCorrection"])}><option value="M">Medium</option><option value="Q">Quartile</option><option value="H">High</option></select><ChevronDown/></div><small>{value.icon==="none"?"Higher correction creates a more resilient code.":"High correction is required with a center icon."}</small></label><LucideIconSelect label="Center icon" value={value.icon} onChange={chooseIcon} includeNone/>{value.icon!=="none"&&<><div className="two-col"><label>Icon color<div className="color-picker"><input type="color" value={value.iconColor} onChange={event=>update("iconColor",event.target.value)}/><output>{value.iconColor.toUpperCase()}</output></div></label><label>Icon size <span>{value.iconSize}%</span><input type="range" min="8" max="18" value={value.iconSize} onChange={event=>update("iconSize",Number(event.target.value))}/></label></div><small className="qr-note">The icon is limited to a scan-safe center shield.</small></>}</section></section>}
function Validation({report}:{report:ValidationReport|null}){return <div className="validation-card"><div className="validation-title"><span className={report?.valid?"valid-icon":"invalid-icon"}>{report?.valid?<Check/>:<CircleAlert/>}</span><div><span>VALIDATION REPORT</span><h2>{report?.valid?"Output verified":"Waiting for valid output"}</h2><p>{report?.valid?"Every required validation check passed. This output is safe to export.":"Generate your content to run all validation checks."}</p></div></div><div className="checks">{report?.items.map(item=><div key={item.label}><span>{item.ok?<Check/>:<CircleAlert/>}{item.label}</span><strong>{item.value}</strong></div>)}</div>{report?.valid&&<div className="seal"><Check/><div><strong>Ready to export</strong><span>Generated output is validated.</span></div></div>}</div>}
createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
