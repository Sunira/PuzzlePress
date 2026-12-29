import {z} from "zod";
import {vectors,normalizeWords,type Direction,type WordSearchOptions,type WordSearchResult,type ValidationReport} from "@puzzle-press/puzzle-engine";
export type Level="easy"|"medium"|"hard";
export const defaults={
  legacy:false,directions:[] as Direction[],custom:false,overlap:true,filter:false,blocked:"",
  bank:"list",columns:0,order:"input",boxes:false,bankSize:13,casing:"upper",lower:false,
  font:"Arial",size:.5,bold:true,spacing:1,margin:56,lines:false,stripes:false,answer:"highlight"
};
export const schema=z.object({
  legacy:z.boolean().default(false),directions:z.array(z.enum(Object.keys(vectors) as [Direction,...Direction[]])).max(8),
  custom:z.boolean(),overlap:z.boolean(),filter:z.boolean(),blocked:z.string(),
  bank:z.enum(["list","count","hidden"]),columns:z.union([z.literal(0),z.literal(2),z.literal(3),z.literal(4)]),
  order:z.enum(["input","alphabetical","shuffle"]),boxes:z.boolean(),bankSize:z.number().min(11).max(18),
  casing:z.enum(["upper","lower","original"]),lower:z.boolean(),font:z.enum(["Arial","Verdana","monospace","OpenDyslexic"]),
  size:z.number().min(.4).max(.65),bold:z.boolean(),spacing:z.number().min(.95).max(1.25),
  margin:z.number().min(45).max(125),lines:z.boolean(),stripes:z.boolean(),
  answer:z.enum(["highlight","outline","strike","multi","contrast"])
});
export type Design=z.infer<typeof schema>;
export const initial=schema.parse(defaults);
export const split=(s:string)=>s.split(/[\n,]/).map(w=>w.trim()).filter(Boolean);
export function rules(d:Design,level:Level){
  const forward:Direction[]=["horizontal","vertical","diagonalDown","diagonalUp"];
  const legacy=d.legacy&&!d.custom;
  const directions=d.custom?d.directions:level==="easy"?forward.slice(0,2):level==="medium"||legacy?forward:Object.keys(vectors) as Direction[];
  return {directions,allowReverse:legacy&&level==="hard",allowOverlap:d.custom?d.overlap:level!=="easy",level:d.custom||legacy?undefined:level,legacy,
    blocked:d.filter?normalizeWords(["SHIT","FUCK","BITCH","DAMN","CRAP","PISS","DICK","CUNT","ASSHOLE",...split(d.blocked)]):[]};
}
export function runSearch(options:WordSearchOptions,signal:AbortSignal){
  return new Promise<{puzzle:WordSearchResult;report:ValidationReport}>((resolve,reject)=>{
    signal.throwIfAborted();
    const worker=new Worker(new URL("./words.worker.ts",import.meta.url),{type:"module"});
    const stop=()=>{clearTimeout(timer);worker.terminate();signal.removeEventListener("abort",abort)};
    const fail=(message:string)=>{stop();reject(new Error(message))};
    const abort=()=>fail("Cancelled");
    const timer=setTimeout(()=>fail("Search timed out. Increase the grid or enable more directions."),6000);
    signal.addEventListener("abort",abort);
    worker.onmessage=({data})=>{stop();if(data.error)reject(new Error(data.error));else resolve(data)};
    worker.onerror=()=>fail("Could not start generation. Refresh and try again.");
    worker.postMessage(options);
  });
}
