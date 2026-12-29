import {useRef,useState} from "react";
import {ChevronDown, X} from "lucide-react";
import {QR_ICON_OPTIONS} from "@puzzle-press/renderer";
import type {QRIcon} from "@puzzle-press/puzzle-engine";

const catalog=[...QR_ICON_OPTIONS].sort((a,b)=>a.label.localeCompare(b.label));
const recentKey="puzzle-press.recent-icons";

function readRecent():QRIcon[] {
  try {
    const ids=JSON.parse(localStorage.getItem(recentKey) || "[]");
    return Array.isArray(ids)?ids.slice(0,6):[];
  } catch { return []; }
}

export function IconPicker({label,value,onChange,includeNone=false}:{
  label:string; value:QRIcon; onChange:(icon:QRIcon)=>void; includeNone?:boolean;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState("");
  const [recent,setRecent]=useState<QRIcon[]>([]);
  const options=catalog.filter(o=>includeNone || o.id!=="none");
  const selected=options.find(o=>o.id===value) || options[0];
  const recentOptions=recent.flatMap(id=>options.filter(o=>o.id===id));
  const filtered=options.filter(o=>(o.label+" "+o.id).toLowerCase().includes(query.trim().toLowerCase()));
  function choose(id:QRIcon) {
    if(id!=="none") {
      try {localStorage.setItem(recentKey,JSON.stringify([id,...recent.filter(r=>r!==id)].slice(0,6)))} catch {}
    }
    onChange(id);
    dialog.current?.close();
  }
  function grid(items:typeof options) {
    return <div className="icon-grid">{items.map(({id,Icon,label})=>
      <button type="button" key={id} title={label} aria-label={label} aria-pressed={id===value} onClick={()=>choose(id)}>
        <Icon/><span>{label}</span>
      </button>)}</div>;
  }
  return <div className="icon-field">{label}
    <button className="icon-open" title={selected.label} aria-label={label+": "+selected.label} onClick={()=>{
      setOpen(true);setQuery("");setRecent(readRecent());dialog.current?.showModal();
      dialog.current?.querySelector("input")?.focus();
      dialog.current?.querySelector(".icon-results")?.scrollTo(0,0);
    }}><selected.Icon/><span>{selected.label}</span><ChevronDown/></button>
    <dialog onClose={()=>setOpen(false)} ref={dialog} aria-label={label} className="icon-dialog">
      <div className="icon-head">{label}<button onClick={()=>dialog.current?.close()} aria-label="Close"><X/></button></div>
      <input type="search" aria-label="Search icons" placeholder="Search icons" value={query} onChange={e=>{
        setQuery(e.target.value);dialog.current?.querySelector(".icon-results")?.scrollTo(0,0);
      }} onKeyDown={e=>{if(e.key==="Enter" && filtered.length===1) choose(filtered[0].id)}}/>
      <div className="icon-results">{open && <>
        {!query && recentOptions.length>0 && <><h2>Recently used</h2>{grid(recentOptions)}</>}
        <h2>{query?"Matches":"All icons"}</h2>
        {filtered.length?grid(filtered):<p>No matching icons. Try a shorter name.</p>}
      </>}</div>
    </dialog>
  </div>
}
