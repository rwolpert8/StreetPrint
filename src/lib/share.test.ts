import assert from "node:assert/strict";
import test from "node:test";
import type { City } from "../data/cities";
import { emptyRound, submitGuess } from "./game";
import { restoreRound } from "./progress";
import { formatPracticeResult, sendResult, supportsShare } from "./share";

const target: City = {
  id: "target", name: "Hidden city", country: "Hidden country", countryCode: "aa",
  continent: "Africa", latitude: 0, longitude: 0, aliases: [],
};
const puzzle = { id: "study-014", number: "014", signature: "hidden", target };
const guess = (latitude: number, longitude: number): City => ({
  ...target, id: `${latitude}/${longitude}`, name: "Guessed city", latitude, longitude,
});
const play = (...guesses: City[]) => guesses.reduce((round, city) => submitGuess(round, city, target), emptyRound);

test("only completed rounds produce a result, including a first-guess win", () => {
  assert.equal(formatPracticeResult(emptyRound, puzzle), null);
  assert.equal(formatPracticeResult(play(guess(1, 0)), puzzle), null);
  assert.equal(formatPracticeResult(play(target), puzzle), "🌍 StreetPrint — Practice #014\n1/6\n\n🟩 🎯");
});

test("feedback is chronological, spoiler-free and identical after restoring progress", () => {
  const guesses: City[] = [
    { ...guess(-1, -1), continent: "Europe", countryCode: "bb" },
    { ...guess(-1, 0), countryCode: "cc" },
    guess(1, -1), target,
  ];
  const expected = "🌍 StreetPrint — Practice #014\n4/6\n\n🟥 ↗️\n🟨 ⬆️\n🟦 ↘️\n🟩 🎯";
  assert.equal(formatPracticeResult(play(...guesses), puzzle), expected);
  const saved = JSON.stringify({
    version: 1, signature: puzzle.signature, updatedAt: new Date().toISOString(), guessIds: guesses.map((g) => g.id),
  });
  const restored = restoreRound(saved, puzzle, guesses);
  assert.ok(restored);
  assert.equal(formatPracticeResult(restored, puzzle), expected);
});

test("a loss shows X/6 and preserves all six directions, including unavailable bearings", () => {
  const round = play(guess(0, -1), guess(1, 0), guess(1, 1), guess(0, 1), guess(-1, 1), guess(0, 180));
  assert.equal(formatPracticeResult(round, puzzle),
    "🌍 StreetPrint — Practice #014\nX/6\n\n🟦 ➡️\n🟦 ⬇️\n🟦 ↙️\n🟦 ⬅️\n🟦 ↖️\n🟦 —");
  assert.match(formatPracticeResult(play(...round.guesses.slice(0, 5), target), puzzle)!, /6\/6[\s\S]*🟩 🎯$/);
});

test("native share and copy receive the same plain text and only run on request", async () => {
  const text = formatPracticeResult(play(target), puzzle)!;
  const calls: unknown[] = [];
  const browser = {
    share: async (data?: ShareData) => { calls.push(data); },
    clipboard: { writeText: async (value: string) => { calls.push(value); } },
  };
  assert.equal(supportsShare({}, text), false);
  assert.equal(supportsShare(browser, text), true);
  assert.equal(supportsShare({ ...browser, canShare: () => false }, text), false);
  assert.deepEqual(calls, []);
  assert.equal(await sendResult(browser, "share", text), "idle");
  assert.equal(await sendResult(browser, "copy", text), "copied");
  assert.deepEqual(calls, [{ text }, text]);
});

test("cancelling native share is quiet, while blocked APIs offer manual copying", async () => {
  const cancelled = async () => { throw new DOMException("Cancelled", "AbortError"); };
  const denied = async () => { throw new DOMException("Denied", "NotAllowedError"); };
  let copied = false;
  const clipboard = { writeText: async () => { copied = true; } };
  assert.equal(await sendResult({ share: cancelled, clipboard }, "share", "text"), "idle");
  assert.equal(copied, false);
  assert.equal(await sendResult({ share: denied }, "share", "text"), "manual");
  assert.equal(await sendResult({ clipboard: { writeText: denied } }, "copy", "text"), "manual");
  assert.equal(await sendResult({}, "copy", "text"), "manual");
});
