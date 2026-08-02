import { describe, expect, it } from "vitest";
import { generateMaze, generateWordSearch, validateMaze, validateWordSearch, type WordSearchOptions } from ".";
const words = ["PLANET", "ORBIT", "COMET", "ROCKET", "GALAXY", "MOON"];
describe("word search", () => {
  it("is deterministic and valid", () => { const options: WordSearchOptions = { rows: 20, columns: 20, words, directions: ["horizontal", "vertical", "diagonalDown", "diagonalUp"], allowOverlap: true, allowReverse: true, seed: "atlas" }; const a = generateWordSearch(options); expect(a).toEqual(generateWordSearch(options)); expect(validateWordSearch(a).valid).toBe(true); });
  it("rejects impossible words", () => expect(() => generateWordSearch({ rows: 5, columns: 5, words: ["IMPOSSIBLE"], directions: ["horizontal"], allowOverlap: true, allowReverse: false, seed: "x" })).toThrow());
});
describe("maze", () => {
  it("is deterministic, connected and perfect", () => { const a = generateMaze(25, 25, "atlas"); expect(a).toEqual(generateMaze(25, 25, "atlas")); expect(validateMaze(a).valid).toBe(true); });
});
