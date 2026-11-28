// Validates the built-in word library: format, duplicates, and quiz-friendly examples.
import { readFileSync, readdirSync } from "node:fs";
const dir = "src/data/library";
const files = readdirSync(dir).filter((f) => /^words\d+\.ts$/.test(f)).sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5)));
const starter = [...readFileSync("src/data/starterWords.ts", "utf8").matchAll(/word: "([^"]+)"/g)].map((m) => m[1]);
const seen = new Map(starter.map((w) => [w, "starterWords"]));
let total = starter.length, errors = 0, weak = [];
for (const f of files) {
  const text = readFileSync(`${dir}/${f}`, "utf8");
  const body = text.slice(text.indexOf("`") + 1, text.lastIndexOf("`"));
  body.split("\n").map((l) => l.trim().replace(/\s*\|\s*$/, "")).filter(Boolean).forEach((line, i) => {
    const p = line.split(" | ");
    const where = `${f}:${i + 1}`;
    if (p.length < 15 || p.length > 16) { console.log(`${where} has ${p.length} fields: ${line.slice(0, 60)}`); errors++; return; }
    if (p.some((x) => x.includes("|"))) { console.log(`${where} stray "|" in a field`); errors++; }
    const word = p[0];
    if (seen.has(word)) { console.log(`${where} duplicate "${word}" (also in ${seen.get(word)})`); errors++; }
    seen.set(word, f);
    if (!["b", "i", "u"].includes(p[3])) { console.log(`${where} bad level ${p[3]}`); errors++; }
    if (!"MEPSFTCGLW".includes(p[4]) || p[4].length !== 1) { console.log(`${where} bad category ${p[4]}`); errors++; }
    if (p[15] && p[15].split(" > ").length !== 3) { console.log(`${where} bad mistake: ${p[15]}`); errors++; }
    const stem = word.toLowerCase().split(" ")[0].slice(0, Math.max(4, word.split(" ")[0].length - 2));
    const hits = p.slice(10, 15).filter((s) => new RegExp(`\\b${stem}`, "i").test(s)).length;
    if (hits < 3) weak.push(`${word}(${hits})`);
    total++;
  });
}
console.log(`${total} words, ${errors} errors`);
if (weak.length) console.log(`Examples not containing the word (fewer than 3 of 5): ${weak.join(", ")}`);
process.exit(errors ? 1 : 0);
