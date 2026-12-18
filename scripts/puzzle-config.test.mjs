import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, dirname, basename } from "node:path";
import { pathToFileURL } from "node:url";
import { readDefinitions, readProject, validateDefinitions, validateCatalogueReferences, readPuzzleAsset } from "./puzzle-config.mjs";
import { changeStage, checkSchedule, newDraft, reviewProject, savePuzzle, writePractice } from "./publishing.mjs";
import { renderReport } from "./publishing-report.mjs";

const definitions = await readDefinitions();
const sample = () => ({ schemaVersion: 1, puzzles: [structuredClone(definitions[0])] });

test("definitions reject invalid input before generation", () => {
  for (const mutate of [
    (p) => { p.id = "../../outside"; },
    (p) => { p.enabled = "false"; },
    (p) => { p.enabled = true; p.ready = true; },
    (p) => { p.ready = "true"; },
    (p) => { p.map.center = [100, 0]; },
    (p) => { p.map.widthM = 500; },
    (p) => { p.city.continent = "Unknown"; },
    (p) => { p.city.longitude = 181; },
    (p) => { p.city.countryCode = "USA"; },
  ]) {
    const data = sample(); mutate(data.puzzles[0]);
    assert.throws(() => validateDefinitions(data));
  }
});

test("duplicate puzzle IDs and conflicting city records are rejected", () => {
  const data = sample();
  data.puzzles.push(structuredClone(data.puzzles[0]));
  assert.throws(() => validateDefinitions(data), /duplicate/);
  data.puzzles[1].id = "study-999";
  assert.equal(validateDefinitions(data).length, 2); // Two crops of one city are allowed.
  data.puzzles[1].city.latitude += 1;
  assert.throws(() => validateDefinitions(data), /conflicting/);
});

test("strict validation requires exactly two nonempty clues for any puzzle", () => {
  for (const hints of [undefined, null, "one clue", [], ["one"], ["one", "two", "three"], ["one", "   "], ["one", 2]]) {
    const data = sample();
    data.puzzles[0].enabled = false;
    data.puzzles[0].hints = hints;
    assert.throws(() => validateDefinitions(data), /hints must contain two/);
  }
});

test("a draft can be generated before writing copy, but only reviewed puzzles reach practice", async (t) => {
  const folder = await mkdtemp(join(tmpdir(), "streetprint-publishing-"));
  t.after(async () => {
    assert.equal(dirname(resolve(folder)), resolve(tmpdir()));
    assert.ok(basename(folder).startsWith("streetprint-publishing-"));
    await rm(folder, { recursive: true, force: true });
  });
  const base = pathToFileURL(folder + "/");
  const write = (name, data) => writeFile(new URL(name, base), JSON.stringify(data, null, 2));
  const load = () => readProject(base);
  await mkdir(join(folder, "src/data"), { recursive: true });
  await mkdir(join(folder, "output/puzzles"), { recursive: true });
  await write("schedule.json", { days: [] });
  await write("puzzles.json", { schemaVersion: 1, puzzles: [] });
  await write("src/data/city-catalogue.json", {
    cities: [["gb-london", "London", "gb", "GB.ENG", 51.5, -0.12, 100000, [], 1]],
    regions: { "GB.ENG": "England" }, countries: { gb: ["United Kingdom", "Europe", "GBR"] },
  });
  const project = await load();
  assert.throws(() => newDraft(project, "bad-id"), /city ID/);
  const draft = newDraft(project, "gb-london");
  assert.deepEqual(draft.map, { center: [51.5, -0.12], widthM: 8000, coastline: false });
  assert.equal(draft.id, "study-001");
  await savePuzzle(project, draft);
  const second = newDraft(await load(), "gb-london", true);
  assert.equal(second.id, "study-002");
  assert.equal(second.map.coastline, true);
  await savePuzzle(await load(), second);
  const report = await reviewProject(await load());
  assert.equal(report.blocked, false);
  assert.equal(report.rows[0].issues.length, 4);
  const status = async (stage) => changeStage(await load(), draft.id, stage);
  await assert.rejects(status("ready"), /map or generation record/);
  const stem = "output/puzzles/" + draft.id;
  await writeFile(new URL(stem + ".svg", base), "<svg></svg>");
  await write(stem + ".json", { id: draft.id, map: draft.map, renderVersion: 1 });
  await assert.rejects(status("practice"), /Missing broad clue/);
  const { data } = await load();
  data.puzzles[0].hints = ["Broad", "Specific"];
  await write("puzzles.json", data);
  await assert.rejects(status("ready"), /Missing fun fact/);
  data.puzzles[0].reveal = "<script>example</script>";
  await write("puzzles.json", data);
  await status("ready");
  const preview = renderReport(await reviewProject(await load()));
  assert.match(preview, /&lt;script&gt;example/);
  assert.doesNotMatch(preview, /<script>/);
  const practiceIds = async () => {
    await writePractice((await load()).data.puzzles, base);
    return JSON.parse(await readFile(new URL("src/data/practice.generated.json", base))).map((p) => p.id);
  };
  assert.deepEqual(await practiceIds(), []);
  await write("schedule.json", { days: [{ date: "2027-01-01", puzzleId: draft.id }] });
  await assert.rejects(status("practice"), /schedule.json/);
  await write("schedule.json", { days: [] });
  await status("practice");
  assert.deepEqual(await practiceIds(), [draft.id]);
  await write(stem + ".json", { id: draft.id, map: { ...draft.map, widthM: 6000 }, renderVersion: 1 });
  assert.equal((await reviewProject(await load())).blocked, true);
  await assert.rejects(status("ready"), /settings changed/);
  await status("draft");
  assert.deepEqual(await practiceIds(), []);
});

test("the UTC schedule checks real dates, collisions and hidden ready IDs across year boundaries", () => {
  const puzzles = [{ id: "a", ready: true }, { id: "b", enabled: true }, { id: "c", enabled: false }];
  const day = { date: "2027-01-01", puzzleId: "a" };
  const { week, errors } = checkSchedule([day], puzzles, "2026-12-31");
  assert.deepEqual(errors, []);
  assert.deepEqual(week[1], day);
  assert.equal(week.filter((d) => !d.puzzleId).length, 6);
  assert.throws(() => checkSchedule([], puzzles, "2027-02-29"), /valid starting date/);
  assert.equal(checkSchedule([day, day], puzzles).errors.length, 1);
  assert.equal(checkSchedule([{ ...day, date: "2027-02-29" }], puzzles).errors.length, 1);
  for (const puzzleId of ["b", "c", "unknown"]) {
    assert.equal(checkSchedule([{ ...day, puzzleId }], puzzles).errors.length, 1);
  }
});

test("asset checks detect absent or stale maps but allow editorial changes", async () => {
  const folder = await mkdtemp(join(tmpdir(), "streetprint-test-"));
  const base = pathToFileURL(folder + "/");
  const puzzle = sample().puzzles[0];
  try {
    await assert.rejects(readPuzzleAsset(puzzle, base), /missing/);
    await mkdir(join(folder, "output/puzzles"), { recursive: true });
    await writeFile(join(folder, `output/puzzles/${puzzle.id}.svg`), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    await writeFile(join(folder, `output/puzzles/${puzzle.id}.json`), JSON.stringify({ id: puzzle.id, map: puzzle.map, renderVersion: 1 }));
    puzzle.reveal = "Updated editorial information.";
    puzzle.hints = ["A new broad clue.", "A new specific clue."];
    assert.match(await readPuzzleAsset(puzzle, base), /<svg/);
    puzzle.map.center[0] += 0.01;
    await assert.rejects(readPuzzleAsset(puzzle, base), /settings changed/);
  } finally {
    assert.equal(dirname(resolve(folder)), resolve(tmpdir()));
    assert.ok(basename(folder).startsWith("streetprint-test-"));
    await rm(folder, { recursive: true, force: true });
  }
});

test("enabled puzzle maps are ready, drafts do not need assets", async () => {
  for (const puzzle of definitions.filter((p) => p.enabled)) assert.match(await readPuzzleAsset(puzzle), /<svg/);
  assert.equal(validateDefinitions({ schemaVersion: 1, puzzles: [] }).length, 0);
});

test("puzzle answers reuse imported IDs rather than creating duplicate correct cities", () => {
  const puzzle = sample().puzzles[0];
  const { city } = puzzle;
  const catalogue = { cities: [[city.id, city.name, city.countryCode, "", city.latitude, city.longitude, 100000, city.aliases, 1]] };
  assert.doesNotThrow(() => validateCatalogueReferences([puzzle], catalogue));
  city.id = "new-paris";
  assert.throws(() => validateCatalogueReferences([puzzle], catalogue), /already exist/);
  city.latitude = 0; // A different, distant place with the same name is allowed.
  assert.doesNotThrow(() => validateCatalogueReferences([puzzle], catalogue));
  city.id = "geonames-unknown";
  assert.throws(() => validateCatalogueReferences([puzzle], catalogue), /unknown catalogue ID/);
  city.id = catalogue.cities[0][0];
  city.countryCode = "us";
  assert.throws(() => validateCatalogueReferences([puzzle], catalogue), /different country/);
});
