import {it,expect} from "vitest";
import {generateWordSearch as make,validateWordSearch as check,type WordSearchOptions} from "./index";
const base:WordSearchOptions={words:["CAT","DOG","SUN","FOX"],seed:"58",rows:20,columns:20,directions:["horizontal","vertical"],allowReverse:false,allowOverlap:false};
it("repairs seed 58 and rejects incomplete coordinates",()=>{
 const p=make(base);
 expect(p.extras).toHaveLength(0);
 expect(check(p).valid).toBe(true);
 p.placements[0].cells.pop();
 expect(check(p).valid).toBe(false);
});
it("reports embedded words, preserves original phrases and respects direction",()=>{
 const p=make({...base,words:["Cat","Cat Fish"],directions:["left"]});
 expect(p.originals).toEqual(["Cat","Cat Fish"]);
 expect(p.extras.some(x=>x.word==="CAT")).toBe(true);
 expect(p.placements.every(x=>x.start.column>x.end.column)).toBe(true);
 expect(check(p).valid).toBe(true);
});
it("guards invalid dimensions, capacity, seed and blocked words",()=>{
 for(const patch of [{rows:4},{columns:41},{rows:12.5},{seed:" "},{blocked:["CAT"]},{columns:5,rows:5,words:"CAT DOG FOX HEN OWL BAT PIG COW ANT".split(" ")}])
   expect(()=>make({...base,...patch})).toThrow();
});
it("keeps direction presets repeatable at full size",()=>{
 const options:WordSearchOptions={...base,rows:40,columns:40,allowOverlap:true,level:"hard",directions:["left","nw","sw","up","horizontal","vertical","diagonalUp","diagonalDown"]};
 const p=make(options);
 expect(check(p).valid).toBe(true);
 expect(make(options)).toEqual(p);
});
