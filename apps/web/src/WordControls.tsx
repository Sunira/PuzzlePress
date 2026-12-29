import {Panel} from "./Panel";
import React,{useState} from "react";
import {Shuffle,Undo2,X,ArrowDownAZ,Trash2} from "lucide-react";
import {normalizeWords,vectors,type Direction} from "@puzzle-press/puzzle-engine";
import {rules,split,type Design,type Level} from "./words";
import "./words.css";

const collections={
 Space:"Planet,Orbit,Comet,Rocket,Galaxy,Moon,Star,Nebula,Astronaut,Saturn,Jupiter,Mercury,Venus,Meteor,Telescope",
 Animals:"Elephant,Lion,Tiger,Zebra,Giraffe,Kangaroo,Koala,Panda,Otter,Rabbit,Fox,Wolf",
 Dinosaurs:"Stegosaurus,Triceratops,Velociraptor,Allosaurus,Spinosaurus,Fossil,Jurassic,Herbivore,Claw",
 "Ocean life":"Dolphin,Whale,Shark,Turtle,Coral,Sea Horse,Jellyfish,Octopus,Starfish,Sea Lion",
 Countries:"Brazil,Japan,India,France,Mexico,Kenya,Canada,Peru,Australia,New Zealand,Italy",
 Travel:"Boarding Pass,Airplane,Passport,Hotel,Ticket,Taxi,Map,Suitcase,Airport,Train,Camera",
 Holidays:"Festival,Lantern,Candle,Gifts,Diwali,New Year,Christmas,Hanukkah,Eid,Feast",
 Food:"Apple,Banana,Carrot,Pizza,Taco,Pasta,Rice,Orange,Potato,Bread,Cheese",
 Science:"Atom,Energy,Gravity,Molecule,Light,Magnet,Force,Motion,Cell,Experiment",
 Sports:"Tennis,Soccer,Baseball,Swimming,Basketball,Hockey,Golf,Cricket,Rugby,Running",
 Seasons:"Spring,Summer,Autumn,Winter,Snowflake,Leaf,Blossom,Sunshine,Breeze,Harvest"
};
const arrows:Record<Direction,string>={nw:"↖",up:"↑",diagonalUp:"↗",left:"←",horizontal:"→",sw:"↙",vertical:"↓",diagonalDown:"↘"};
export function WordControls({printing,highContrast,words,setWords,d,setDesign,rows,columns,setRows,setColumns,level,setLevel,seed,setSeed,issues,limit}:{
 printing:React.ReactNode;highContrast:boolean;words:string;setWords:(v:string)=>void;d:Design;setDesign:(v:Design)=>void;
 rows:number;columns:number;setRows:(n:number)=>void;setColumns:(n:number)=>void;
 level:Level;setLevel:(v:Level)=>void;seed:string;setSeed:(v:string)=>void;issues:string[];limit:number
}) {
 const [bulk,setBulk]=useState(false);
 const [entry,setEntry]=useState("");
 const [undo,setUndo]=useState<string[]>([]);
 const list=split(words),unique=normalizeWords(list),seen=new Set<string>();
 const {directions,allowOverlap}=rules({...d,legacy:false},level);
 const total=unique.join("").length;
 const recommended=Math.min(40,Math.max(5,unique.reduce((max,w)=>Math.max(max,w.length),0),Math.ceil(Math.sqrt(total/(allowOverlap ? .42 : .32)))));
 const edit=(next:string[])=>{setUndo([...undo.slice(-9),words]);setWords(next.join("\n"))};
 const add=(s:string)=>{if(split(s).length)edit([...list,...split(s)]);setEntry("")};
 const patch=(v:Partial<Design>)=>setDesign({...d,...v,...("custom" in v||"filter" in v?{legacy:false}:{})});
 const resize=(n:number)=>{setRows(n);setColumns(n)};
 const dimension=(name:string,n:number,set:(v:number)=>void)=><label>{name}<input type="number" min="5" max="40" value={n||""} onChange={e=>set(+e.target.value)}/>
   {(!Number.isInteger(n)||n<5||n>40)&&<small className="word-feedback">Whole number from 5 to 40</small>}</label>;
 const toggle=(key:"bold"|"lower"|"lines"|"stripes"|"boxes"|"filter",name:string)=><label className="check"><input type="checkbox" checked={d[key]} onChange={()=>patch({[key]:!d[key]})}/>{name}</label>;
 const range=(key:"size"|"spacing"|"margin"|"bankSize",label:string,min:number,max:number,step:number)=><label>{label} · {step<1?Math.round(d[key]*100)+"%":d[key]}<input type="range" min={min} max={max} step={step} value={d[key]} onChange={e=>patch({[key]:+e.target.value})}/></label>;
 const select=(key:"bank"|"columns"|"order"|"casing"|"font"|"answer",name:string,opts:Record<string,string>)=><label>{name}<select value={d[key]} onChange={e=>patch({[key]:key==="columns"?+e.target.value:e.target.value})}>{Object.entries(opts).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
 return <div className="word-controls">
 <Panel name="Word list" expanded summary={issues.length?"Check list":unique.length+" words"}>
 <div className="word-heading"> <select aria-label="Replace list with collection" value="" onChange={e=>edit(collections[e.target.value as keyof typeof collections].split(","))}><option value="" disabled>Collections</option>{Object.keys(collections).map(k=><option key={k}>{k}</option>)}</select><button onClick={()=>{if(!bulk){add(entry);setUndo([...undo.slice(-9),words])}setBulk(!bulk)}}>{bulk?"Show chips":"Edit text"}</button></div>
 {bulk?<textarea rows={8} aria-label="Word list" value={words} onChange={e=>setWords(e.target.value)}/>:<>
 <div className="chips">{list.map((w,i)=>{
   const key=w.toUpperCase().replace(/\s/g,""),duplicate=seen.has(key);
   seen.add(key);
   const problem=!/^[A-Z]+$/.test(key)?"Letters only":key.length>Math.max(rows,columns)?"Too long":duplicate?"Duplicate":"";
   return <button key={i} className={problem?"problem":""} aria-label={"Remove "+w} onClick={()=>edit(list.filter((_,j)=>i!==j))}>{w}{problem&&" · "+problem}<X size={12}/></button>
 })}</div>
 <form onSubmit={e=>{e.preventDefault();add(entry)}}><input aria-label="Add a word" placeholder="Add a phrase or paste a list" value={entry} onChange={e=>setEntry(e.target.value)} onPaste={e=>{
 const data=e.clipboardData.getData("text");if(/[\n,]/.test(data)){e.preventDefault();add([entry,data].join("\n"))}
 }}/><button disabled={!entry.trim()}>Add</button></form></>}
 <small>Separate with commas or new lines. Spaces stay in the list.</small>
 {list.length>unique.length&&<small className="word-feedback">{list.length-unique.length} duplicate entries counted once.</small>}
 <div className="word-tools"><small>{unique.length} / {limit} words</small>
 <button title="Sort A–Z" aria-label="Sort A–Z" onClick={()=>edit([...list].sort((a,b)=>a.localeCompare(b)))}><ArrowDownAZ size={16}/></button>
 <button title="Shuffle" aria-label="Shuffle list" onClick={()=>{const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}edit(a)}}><Shuffle size={15}/></button>
 <button title="Clear" aria-label="Clear list" onClick={()=>edit([])}><Trash2 size={15}/></button>
 <button title="Undo" aria-label="Undo list edit" disabled={!undo.length} onClick={()=>{setWords(undo[undo.length-1]);setUndo(undo.slice(0,-1))}}><Undo2 size={15}/></button>

 </div>
 {issues.map(msg=><small className="word-feedback" key={msg}>{msg}</small>)}
 </Panel>
 <Panel name="Puzzle setup" expanded summary={![rows,columns].every(n=>Number.isInteger(n)&&n>=5&&n<=40)?"Check size":(d.custom?"Custom":level)+" · "+rows+"×"+columns}>
 <strong>Difficulty</strong>
 <div className="choices">{(["easy","medium","hard"] as const).map(l=><button key={l} aria-label={l[0].toUpperCase()+l.slice(1)} aria-pressed={!d.custom&&level===l} onClick={()=>{setLevel(l);patch({custom:false})}}>{l}</button>)}</div>
 {d.legacy&&<small>Original layout. Choose a level to update placement and filler.</small>}
 <small>{d.custom?"Custom directions":{easy:"Across and down, without overlaps.",medium:"Adds diagonals and shared letters.",hard:"Includes backwards words and more intersections."}[level]}</small>
 <span className="field-title">Grid size</span><div className="choices">{[10,15,20,25].map(n=><button key={n} aria-pressed={rows===n&&columns===n} onClick={()=>resize(n)}>{n}×{n}</button>)}</div>
 <div className="two-col">{dimension("Rows",rows,setRows)}{dimension("Columns",columns,setColumns)}</div>
 <small>{Math.round(total/Math.max(1,rows*columns)*100)}% letter load before overlaps</small>
 <meter aria-label="Letter load" min={0} max={100} low={40} high={75} optimum={30} value={Math.min(100,total/Math.max(1,rows*columns)*100)} style={{width:"100%"}}/>
 <button className="recommend" onClick={()=>resize(recommended)}>Use suggested {recommended} × {recommended}</button>
 </Panel>
 <Panel name="Word bank" summary={d.bank==="list"?(d.columns|| (unique.some(w=>w.length>20)?2:3))+" columns":d.bank==="count"?"Count only":"Hidden"}>
 {select("bank","Display",{list:"Word list",count:"Count only",hidden:"Hidden"})}
 {d.bank==="list"&&<>
 <div className="two-col">{select("columns","Columns",{0:"Auto",2:"Two",3:"Three",4:"Four"})}{select("order","Order",{input:"As entered",alphabetical:"A–Z",shuffle:"Shuffled"})}</div>
 {select("casing","Capitalization",{upper:"UPPERCASE",lower:"lowercase",original:"As entered"})}
 {range("bankSize","Text size",11,18,1)}{toggle("boxes","Include checkboxes")}</>}
 </Panel>
 <Panel name="Appearance" summary={d.font+(d.bold?" · Bold":"")}>

 {select("font","Letter font",{Arial:"Arial",Verdana:"Verdana · wide letters",OpenDyslexic:"OpenDyslexic (if installed)",monospace:"Monospace"})}
 {range("size","Letter size",.4,.65,.05)}{range("spacing","Letter spacing",.95,1.25,.05)}
 {toggle("lower","Lowercase letters")}{toggle("bold","Bold letters")}{toggle("lines","Faint grid lines")}{toggle("stripes","Shade alternate rows")}
 </Panel>
 <Panel name="Answer key" summary={highContrast?"High contrast":({multi:"Multicolor",strike:"Strike-through",contrast:"High contrast",outline:"Outline",highlight:"Highlight"})[d.answer]}>
 {highContrast?<small>High-contrast printing uses black outlines.</small>:select("answer","Answer style",{highlight:"Highlight",outline:"Outline",strike:"Strike-through",multi:"Multicolor",contrast:"High contrast"})}
 </Panel>
 {printing}
 <Panel name="Advanced" summary={!seed.trim()?"Seed required":directions.length+" directions"+(d.filter?" · Filter":"")}>
 <span className="field-title">Directions · {directions.length} of 8</span>
 <div className="compass">{(Object.keys(arrows) as Direction[]).map(k=><button key={k} title={k} aria-label={"Direction "+arrows[k]} aria-pressed={directions.includes(k)} onClick={()=>patch({custom:true,overlap:allowOverlap,directions:directions.includes(k)?directions.filter(a=>a!==k):[...directions,k]})}>{arrows[k]}</button>)}</div>
 <label className="check"><input type="checkbox" checked={allowOverlap} onChange={()=>patch({custom:true,directions,overlap:!allowOverlap})}/>Allow overlaps</label>
 <label className="check"><input type="checkbox" checked={directions.some(k=>vectors[k].column<0||k==="up")} onChange={e=>patch({custom:true,overlap:allowOverlap,directions:e.target.checked?[...directions,"left","up","nw","sw"]:directions.filter(k=>vectors[k].column>=0&&k!=="up")})}/>Allow reversed directions</label>

 <label>Seed<input value={seed} onChange={e=>setSeed(e.target.value)}/>{!seed.trim()&&<small className="word-feedback">Enter a seed or choose New word search.</small>}</label>
 {toggle("filter","Filter unwanted words")}
 {d.filter&&<label>Additional blocked terms<textarea rows={2} value={d.blocked} onChange={e=>patch({blocked:e.target.value})}/><small>Checks eight directions against a short English profanity list and your terms. Review before printing.</small></label>}

 </Panel></div>
}
