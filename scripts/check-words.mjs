// Validates the built-in word library: format, duplicates, and quiz-friendly examples.
import { readFileSync, readdirSync } from "node:fs";
import { buildSync } from "esbuild";
const dir = "src/data/library";
const files = readdirSync(dir).filter((f) => /^words\d+\.ts$/.test(f)).sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5)));
const seen = new Map();
let total = 0, errors = 0, weak = [];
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
    if (!["b", "i", "u", "a"].includes(p[3])) { console.log(`${where} bad level ${p[3]}`); errors++; }
    if (!"MEPSFTCGLW".includes(p[4]) || p[4].length !== 1) { console.log(`${where} bad category ${p[4]}`); errors++; }
    if (p[15] && p[15].split(" > ").length !== 3) { console.log(`${where} bad mistake: ${p[15]}`); errors++; }
    const stem = word.toLowerCase().split(" ")[0].slice(0, Math.max(4, word.split(" ")[0].length - 2));
    const hits = p.slice(10, 15).filter((s) => new RegExp(`\\b${stem}`, "i").test(s)).length;
    if (hits < 3) weak.push(`${word}(${hits})`);
    total++;
  });
}
// Build the real quizzes (the same code the app uses) and check every question.
const built = buildSync({ entryPoints: [`${dir}/index.ts`], bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent" });
const { WORD_LIBRARY } = await import("data:text/javascript;base64," + Buffer.from(built.outputFiles[0].text).toString("base64"));
let questions = 0;
for (const w of WORD_LIBRARY) {
  for (const q of w.quiz) {
    questions++;
    const opts = q.options.map((o) => o.toLowerCase());
    if (new Set(opts).size !== opts.length) { console.log(`quiz for "${w.word}" repeats an option: ${q.options.join(" / ")}`); errors++; }
    if (q.options.length < 4) { console.log(`quiz for "${w.word}" has only ${q.options.length} options: ${q.question}`); errors++; }
    if (q.answerIndex < 0 || q.answerIndex >= q.options.length) { console.log(`quiz for "${w.word}" has no correct option: ${q.question}`); errors++; }
  }
}
console.log(`${total} words, ${questions} quiz questions, ${errors} errors`);
if (weak.length) console.log(`Examples not containing the word (fewer than 3 of 5): ${weak.join(", ")}`);
process.exit(errors ? 1 : 0);
