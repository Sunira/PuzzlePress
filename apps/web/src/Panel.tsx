import {createContext,useContext,useId,useState,type ReactNode} from "react";
import {ChevronDown, FileText, List, LayoutGrid, Type, KeyRound, Printer, SlidersHorizontal, Flag, QrCode, Palette, Image, Settings2} from "lucide-react";

const icons = {
  "Worksheet details": FileText, "Word list": List, "Puzzle setup": Settings2,
  "Word bank": LayoutGrid, Appearance: Type, "Answer key": KeyRound,
  "Page & printing": Printer, Advanced: SlidersHorizontal, "Start & finish": Flag,
  "QR content": QrCode, "QR appearance": Palette, "Center icon": Image
};
export const GeneratorContext = createContext("wordSearch");

export function Panel({name,summary,expanded=false,children}:{
  name:keyof typeof icons; summary:string; expanded?:boolean; children:ReactNode;
}) {
  const generator=useContext(GeneratorContext);
  const key=`puzzle-press.panel.${generator}.${name}`;
  const id=useId();
  const Icon=icons[name];
  const [open,setOpen]=useState(()=>{
    try {
      const stored=localStorage.getItem(key);
      return stored===null ? expanded : stored==="true";
    } catch {return expanded}
  });
  function toggle(){
    setOpen(!open);
    try {localStorage.setItem(key,String(!open))} catch {}
  }
  return <div className="control-panel">
    <button className="panel-toggle" aria-label={name==="Answer key"?"Answer key settings":name} aria-expanded={open} aria-controls={id} onClick={toggle}>
      <Icon size={16} aria-hidden="true"/>
      <span>{name}</span>
      <small title={summary}>{!open && summary}</small>
      <ChevronDown size={15} aria-hidden="true"/>
    </button>
    <div className="panel-body" id={id} hidden={!open}>{children}</div>
  </div>;
}
