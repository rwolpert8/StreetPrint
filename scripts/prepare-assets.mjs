import { writeFile, mkdir, readdir, unlink } from "node:fs/promises";
import { readDefinitions, readPuzzleAsset, root } from "./puzzle-config.mjs";
import { checkSchedule, readSchedule, writePractice } from "./publishing.mjs";

try {
  const definitions = await readDefinitions();
  const { errors } = checkSchedule(await readSchedule(), definitions);
  if (errors.length) throw new Error(errors.join("\n"));
  // Validate the reserve without copying it into the game or retaining its SVGs.
  for (const puzzle of definitions) if (puzzle.ready) await readPuzzleAsset(puzzle);
  const puzzles = definitions.filter((puzzle) => puzzle.enabled);
  // Check every practice map before replacing any public copies.
  const assets = await Promise.all(puzzles.map(async (puzzle) => [puzzle.id, await readPuzzleAsset(puzzle)]));
  const destination = new URL("public/puzzles/", root);
  await mkdir(destination, { recursive: true });
  for (const [id, svg] of assets) {
    await writeFile(new URL(`${id}.svg`, destination), svg.replace('fill="#faf9f6"', 'fill="#ffffff"'));
  }
  const enabled = new Set(puzzles.map((puzzle) => `${puzzle.id}.svg`));
  // Only remove generated puzzle copies, never source SVGs or unrelated files.
  for (const filename of await readdir(destination)) {
    if (/^study-\d{3,}\.svg$/.test(filename) && !enabled.has(filename)) await unlink(new URL(filename, destination));
  }
  await writePractice(puzzles);
  console.log(`Prepared ${puzzles.length} practice maps from puzzles.json.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
