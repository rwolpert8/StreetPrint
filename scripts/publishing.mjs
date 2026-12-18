import { readFile, writeFile, rename } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { readPuzzleAsset, root, validateDefinitions, validateCatalogueReferences } from "./puzzle-config.mjs";

export const defaultWidthM = 8000;
export const stageOf = (p) => p.enabled ? "practice" : p.ready ? "ready" : "draft";

export function newDraft({ data, catalogue }, cityId, coastline = false) {
  let city = data.puzzles.find((p) => p.city.id === cityId)?.city;
  if (!city) {
    const entry = catalogue.cities.find(([id]) => id === cityId);
    if (!entry) throw new Error('Choose a city ID from npm run cities:find -- "City Country".');
    const [id, name, countryCode, regionKey, latitude, longitude] = entry;
    const [country, continent] = catalogue.countries[countryCode];
    const region = catalogue.regions[regionKey];
    city = { id, name, country, countryCode, ...(region && { region }), continent, latitude, longitude, aliases: [] };
  }
  const number = 1 + Math.max(0, ...data.puzzles.map((p) => Number(p.id.slice(6))));
  return {
    id: "study-" + String(number).padStart(3, "0"), enabled: false, city,
    map: { center: [city.latitude, city.longitude], widthM: defaultWidthM, coastline },
    hints: ["", ""], reveal: "",
  };
}

export async function inspectPuzzle(puzzle, base = root) {
  let mapError;
  try { await readPuzzleAsset(puzzle, base); }
  catch (error) { mapError = error.message; }
  const issues = mapError ? [mapError] : [];
  if (!puzzle.hints[0].trim()) issues.push("Missing broad clue");
  if (!puzzle.hints[1].trim()) issues.push("Missing specific clue");
  if (!puzzle.reveal.trim()) issues.push("Missing fun fact");
  return { puzzle, stage: stageOf(puzzle), mapError, issues };
}

function validDate(date) {
  return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date);
}

export async function readSchedule(base = root) {
  const { days } = JSON.parse(await readFile(new URL("schedule.json", base), "utf8"));
  if (!Array.isArray(days)) throw new Error("schedule.json needs a days array.");
  return days;
}

export function checkSchedule(days, puzzles, start = new Date().toISOString().slice(0, 10)) {
  if (!validDate(start)) throw new Error("Use a valid starting date in YYYY-MM-DD format.");
  const slots = new Map();
  const errors = [];
  for (const day of days) {
    const { date, puzzleId } = day ?? {};
    if (!validDate(date)) errors.push(`Invalid schedule date: ${date}`);
    else if (slots.has(date)) errors.push(`Duplicate schedule date: ${date}`);
    else slots.set(date, puzzleId);
    const puzzle = puzzles.find((p) => p.id === puzzleId);
    if (!puzzle || stageOf(puzzle) !== "ready") errors.push(`${date}: ${puzzleId} must be an existing, hidden ready puzzle.`);
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10);
    return { date, puzzleId: slots.get(date) };
  });
  return { week, errors };
}

export async function reviewProject({ data, base }, start) {
  const schedule = checkSchedule(await readSchedule(base), data.puzzles, start);
  const rows = [];
  // Read one SVG at a time so the queue can grow without retaining all the maps.
  for (const puzzle of data.puzzles) rows.push(await inspectPuzzle(puzzle, base));
  const blocked = schedule.errors.length > 0 || rows.some((r) => r.stage !== "draft" && r.issues.length);
  return { rows, ...schedule, blocked };
}

// Preserve hand formatting, then verify the entire edit against the intended JSON.
export async function savePuzzle({ data, source, catalogue, base }, puzzle) {
  const index = data.puzzles.findIndex((p) => p.id === puzzle.id);
  const puzzles = [...data.puzzles];
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  let updated;
  if (index === -1) {
    const entry = JSON.stringify(puzzle, null, 2).split("\n").map((line) => "    " + line).join(newline);
    updated = source.replace(/\s*\](\s*}\s*)$/, (_, end) =>
      (puzzles.length ? "," : "") + newline + entry + newline + "  ]" + end);
    puzzles.push(puzzle);
  } else {
    puzzles[index] = puzzle;
    let position = -1;
    updated = source.replace(/"enabled"\s*:\s*(?:true|false)(?:,\s*"ready"\s*:\s*(?:true|false))?/g,
      (match) => ++position === index ? `"enabled": ${puzzle.enabled}` + (puzzle.ready ? `,${newline}      "ready": true` : "") : match);
  }
  const expected = { ...data, puzzles };
  validateDefinitions(expected, { allowIncomplete: true });
  validateCatalogueReferences(puzzles, catalogue);
  if (!isDeepStrictEqual(JSON.parse(updated), expected)) throw new Error("Unexpected formatting. Edit puzzles.json manually.");
  const file = new URL("puzzles.json", base);
  if (await readFile(file, "utf8") !== source) throw new Error("puzzles.json changed, please retry.");
  const temp = new URL(`puzzles.json.${process.pid}.tmp`, base);
  await writeFile(temp, updated);
  await rename(temp, file);
}

export async function changeStage(project, id, stage) {
  const puzzle = project.data.puzzles.find((p) => p.id === id);
  if (!puzzle || !["draft", "ready", "practice"].includes(stage)) {
    throw new Error("Use npm run puzzles:status -- study-014 draft|ready|practice");
  }
  if (stage !== "ready" && (await readSchedule(project.base)).some((day) => day?.puzzleId === id)) {
    throw new Error(`Remove ${id} from schedule.json first.`);
  }
  if (stage !== "draft") {
    const { issues } = await inspectPuzzle(puzzle, project.base);
    if (issues.length) throw new Error(issues.join("\n"));
  }
  const next = { ...puzzle, enabled: stage === "practice" };
  if (stage === "ready") next.ready = true;
  else delete next.ready;
  await savePuzzle(project, next);
}

export async function writePractice(puzzles, base = root) {
  const practice = puzzles.filter((p) => p.enabled);
  const file = new URL("src/data/practice.generated.json", base);
  await writeFile(file, JSON.stringify(practice) + "\n");
}
