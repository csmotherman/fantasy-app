// Checks data/league.json: games against official standings, brackets against recorded champions. Exits 1 on a mismatch.
import { readFileSync } from "node:fs";
import { build } from "../src/engine.js";
import config from "../config.js";
const E = build(JSON.parse(readFileSync(process.argv[2] || new URL("../data/league.json", import.meta.url))), config), v = E.validate();
console.log(`Checked ${v.checked.seasons} seasons, ${v.checked.teams} team seasons, ${v.checked.games} games`);
for (const x of v.issues) console.log("PROBLEM", x.s ?? "", x.t);
for (const x of v.warn) console.log("note", x.s ?? "", x.t);
console.log(v.issues.length ? `${v.issues.length} problems` : "Everything that can be checked reconciles");
process.exit(v.issues.length ? 1 : 0);
