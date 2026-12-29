import { it, expect } from "vitest";
import { generateMaze, mazeStats, validateMaze } from "./index";

it("ranks seeded mazes and verifies every route",()=>{
  for(const style of ["mixed","straight","branching","winding"] as const)
    for(const entrance of ["vertical","horizontal","corners","random"] as const)
      for(const [rows,cols] of [[5,5],[8,16],[25,25]]) {
        const scores = (["easy","medium","hard"] as const).map(difficulty=>{
          const maze=generateMaze(rows,cols,"cosmic-42",{style,entrance,difficulty});
          expect(validateMaze(maze).valid).toBe(true);
          return mazeStats(maze).score;
        });
        expect(scores[0]).toBeLessThan(scores[1]);
        expect(scores[1]).toBeLessThan(scores[2]);
      }
});
it("preserves legacy layouts and rejects invalid inputs and forged solutions",()=>{
  const maze=generateMaze(25,25,"cosmic-42");
  expect(maze.solution.length).toBe(345);
  maze.solution.splice(2,1);
  expect(validateMaze(maze).valid).toBe(false);
  expect(()=>generateMaze(5.5,12,"x")).toThrow();
  expect(()=>generateMaze(25,25," ")).toThrow();
});
it("repeats large mazes exactly",()=>{
  const make=()=>generateMaze(50,50,"large",{style:"mixed",entrance:"random",difficulty:"hard"});
  const maze=make();
  expect(validateMaze(maze).valid).toBe(true);
  expect(make()).toEqual(maze);
});
