import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readProject, root, renderVersion } from "./puzzle-config.mjs";
import { changeStage, defaultWidthM, newDraft, reviewProject, savePuzzle } from "./publishing.mjs";
import { writeReport } from "./publishing-report.mjs";

try {
  const [command = "list", id, ...options] = process.argv.slice(2);
  const project = await readProject();
  const definitions = project.data.puzzles;
  if (["list", "check", "report"].includes(command)) {
    const report = await reviewProject(project, id);
    for (const { puzzle, stage, issues } of report.rows) {
      const size = puzzle.map.widthM / 1000 + " km" + (puzzle.map.widthM !== defaultWidthM ? "*" : "");
      console.log(`${puzzle.id}  ${stage.padEnd(8)}  ${size.padEnd(7)} ${puzzle.city.name}, ${puzzle.city.country}  ${issues.join(" | ") || (stage === "draft" ? "Awaiting review" : "OK")}`);
    }
    console.log(`* Different from the ${defaultWidthM / 1000} km default. Draft issues and open dates are informational.`);
    console.log("Open dates (UTC):", report.week.filter((d) => !d.puzzleId).map((d) => d.date).join(", ") || "none");
    for (const error of report.errors) console.error(error);
    if (command === "report") console.log("Review:", await writeReport(report));
    if (report.blocked) process.exitCode = 1;
  } else if (command === "new") {
    if (options.length && (options.length !== 1 || options[0] !== "--coastline")) throw new Error("Only --coastline is supported for new drafts.");
    const puzzle = newDraft(project, id, options.length === 1);
    await savePuzzle(project, puzzle);
    console.log(`Created ${puzzle.id} for ${puzzle.city.name}. Review the map settings, hints and reveal in puzzles.json, then run npm run puzzles:generate -- ${puzzle.id}`);
  } else if (command === "status") {
    if (options.length !== 1) throw new Error("Choose one status: draft, ready or practice.");
    await changeStage(project, id, options[0]);
    console.log(`${id} is now ${options[0]}. Run npm run assets to refresh practice and npm run puzzles:report to refresh the report.`);
  } else if (command === "generate") {
    const puzzle = definitions.find((p) => p.id === id);
    if (!puzzle) throw new Error(`Choose a puzzle ID from puzzles.json. Example: npm run puzzles:generate -- study-006`);
    // Only these options are forwarded. Generation settings come from puzzles.json.
    for (let i = 0; i < options.length; i++) {
      if (options[i] === "--reuse-graph") continue;
      if (options[i] === "--overpass-url" && /^https?:\/\//.test(options[i + 1] ?? "")) { i++; continue; }
      throw new Error(`Unknown or incomplete option: ${options[i]}`);
    }
    const python = fileURLToPath(new URL(process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python", root));
    if (!existsSync(python)) throw new Error("Python environment missing. Follow the setup steps in docs/GENERATING-PUZZLES.md.");
    const child = spawn(python, ["scripts/generate-puzzle.py", ...options], { cwd: fileURLToPath(root), stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
    child.stdin.on("error", () => {}); // A failed interpreter can close stdin early.
    child.stdin.end(JSON.stringify({ puzzle, renderVersion }));
    child.on("error", (error) => { console.error(error.message); process.exitCode = 1; });
    child.on("exit", (code) => { process.exitCode = code ?? 1; });
  } else throw new Error("Choose puzzles:list, puzzles:new, puzzles:generate, puzzles:report, puzzles:status or puzzles:check.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
