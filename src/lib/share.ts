import type { Puzzle } from "../data/puzzle";
import { geography, judge, MAX_GUESSES, type Feedback, type Round } from "./game";

const squares: Record<Feedback, string> = {
  different: "🟥", continent: "🟨", country: "🟦", correct: "🟩",
};
const arrows: Record<string, string> = {
  N: "⬆️", NE: "↗️", E: "➡️", SE: "↘️", S: "⬇️", SW: "↙️", W: "⬅️", NW: "↖️",
};

// Only the public number, outcome and geographic feedback belong in the message.
export function formatPracticeResult(round: Round, { number, target }: Pick<Puzzle, "number" | "target">) {
  if (round.status === "playing") return null;
  const score = round.status === "won" ? round.guesses.length : "X";
  const rows = round.guesses.map((guess) => {
    const feedback = judge(guess, target);
    if (feedback === "correct") return `${squares.correct} 🎯`;
    const { direction } = geography(guess, target);
    return `${squares[feedback]} ${direction ? arrows[direction] : "—"}`;
  });
  return `🌍 StreetPrint — Practice #${number}\n${score}/${MAX_GUESSES}\n\n${rows.join("\n")}`;
}

type ShareBrowser = {
  share?: Navigator["share"];
  canShare?: Navigator["canShare"];
  clipboard?: Pick<Clipboard, "writeText">;
};

export function supportsShare(browser: ShareBrowser, text: string) {
  return typeof browser.share === "function" && (browser.canShare?.({ text }) ?? true);
}

export async function sendResult(browser: ShareBrowser, action: "copy" | "share", text: string) {
  try {
    if (action === "copy") {
      if (!browser.clipboard?.writeText) return "manual";
      await browser.clipboard.writeText(text);
      return "copied";
    }
    if (!browser.share) return "manual";
    await browser.share({ text });
    return "idle";
  } catch (error) {
    // Dismissing the share sheet should never overwrite the clipboard.
    if (action === "share" && error instanceof Error && error.name === "AbortError") return "idle";
    return "manual";
  }
}
