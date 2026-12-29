import {generateWordSearch,validateWordSearch,type WordSearchOptions} from "@puzzle-press/puzzle-engine";
self.onmessage=({data}:{data:WordSearchOptions})=>{
  try {
    const puzzle=generateWordSearch(data);
    const report=validateWordSearch(puzzle);
    if(!report.valid) throw new Error("Puzzle verification failed. Try another seed.");
    self.postMessage({puzzle,report});
  } catch(e){self.postMessage({error:e instanceof Error?e.message:"Generation failed."});}
};
