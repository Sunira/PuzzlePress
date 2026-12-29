import { describe, expect, it } from "vitest";
import { buildQRCodePayload, generateMaze, generateQRCode, generateWordSearch, validateMaze, validateQRCode, validateWordSearch, type QRCodeOptions, type WordSearchOptions } from ".";
const words = ["PLANET", "ORBIT", "COMET", "ROCKET", "GALAXY", "MOON"];
describe("word search", () => {
  it("keeps phrase spacing in the list while placing only letters", () => {
    const options: WordSearchOptions = {
      rows: 12, columns: 12, words: [" New  York ", "MOON", "NewYork", " "],
      directions: ["horizontal"], allowOverlap: true, allowReverse: false, seed: "atlas"
    };
    const puzzle = generateWordSearch(options);
    expect(puzzle.displayWords).toEqual(["NEW YORK", "MOON"]);
    expect(puzzle.grid).toEqual(generateWordSearch({ ...options, words: ["NEWYORK", "MOON"] }).grid);
    expect(validateWordSearch(puzzle).valid).toBe(true);
  });
  it("is deterministic and valid", () => { const options: WordSearchOptions = { rows: 20, columns: 20, words, directions: ["horizontal", "vertical", "diagonalDown", "diagonalUp"], allowOverlap: true, allowReverse: true, seed: "atlas" }; const a = generateWordSearch(options); expect(a).toEqual(generateWordSearch(options)); expect(validateWordSearch(a).valid).toBe(true); });
  it("rejects impossible words", () => expect(() => generateWordSearch({ rows: 5, columns: 5, words: ["IMPOSSIBLE"], directions: ["horizontal"], allowOverlap: true, allowReverse: false, seed: "x" })).toThrow());
});
describe("maze", () => {
  it("is deterministic, connected and perfect", () => { const a = generateMaze(25, 25, "atlas"); expect(a).toEqual(generateMaze(25, 25, "atlas")); expect(validateMaze(a).valid).toBe(true); });
});
describe("QR codes", () => {
  const options: QRCodeOptions = { payloadType:"url", url:"https://sunira.dev/puzzles", contactName:"", contactCompany:"", contactTitle:"", contactPhone:"", contactEmail:"", contactWebsite:"", contactAddress:"", smsPhone:"", smsMessage:"", emailTo:"", emailSubject:"", emailBody:"", foreground:"#111827", background:"#ffffff", errorCorrection:"H", icon:"link", iconColor:"#111827", iconSize:14 };
  it("creates a deterministic, validated QR matrix", () => { const first = generateQRCode(options); expect(first).toEqual(generateQRCode(options)); expect(first.modules).toHaveLength(first.moduleCount); expect(validateQRCode(first).valid).toBe(true); });
  it("supports the airplane center icon", () => expect(validateQRCode(generateQRCode({...options,icon:"plane"})).valid).toBe(true));
  it("encodes required vCard name and organization fields", () => { const payload=buildQRCodePayload({...options,payloadType:"vcard",contactName:"Taylor Morgan",contactCompany:"Morgan Studio",contactTitle:"Designer",contactEmail:"taylor@example.com",url:""}); expect(payload).toContain("FN:Taylor Morgan\r\nN:;Taylor Morgan;;;\r\nORG:Morgan Studio\r\nTITLE:Designer"); });
  it("uses RFC 6068 encoding for email subjects and bodies", () => { const payload=buildQRCodePayload({...options,payloadType:"email",emailTo:"hello@example.com",emailSubject:"Hello there",emailBody:"First line\nSecond line + more"}); expect(payload).toBe("mailto:hello@example.com?subject=Hello%20there&body=First%20line%0D%0ASecond%20line%20%2B%20more"); expect(payload).not.toContain("+"); });
  it("rejects unsafe icon settings", () => expect(()=>generateQRCode({...options,errorCorrection:"Q"})).toThrow("Central icons require high error correction"));
});
