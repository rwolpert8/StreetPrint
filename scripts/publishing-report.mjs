import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { root } from "./puzzle-config.mjs";
import { defaultWidthM } from "./publishing.mjs";

const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function card({ puzzle, stage, issues, mapError }) {
  const { id, city, map, hints, reveal } = puzzle;
  const km = map.widthM / 1000;
  const image = mapError ? `<div class="missing">Map needs generation</div>` :
    `<a href="../puzzles/${id}.svg"><img loading="lazy" src="../puzzles/${id}.svg" alt="Open full map of ${escape(city.name)}"></a>`;
  const canApprove = stage === "draft" && !issues.length;
  return `<article id="${id}">${image}<div class="copy">
    <small>${id} · ${km} × ${km} km${map.widthM !== defaultWidthM ? " · Alternate size" : ""}</small>
    <h3>${escape(city.name)}, ${escape(city.country)}</h3>
    <b>After 2 misses</b><p>${escape(hints[0]) || "—"}</p>
    <b>After 4 misses</b><p>${escape(hints[1]) || "—"}</p>
    <b>Did you know?</b><p>${escape(reveal) || "—"}</p>
    ${issues.length ? `<div class="warning">${issues.map(escape).join("<br>")}</div>` : ""}
    ${canApprove ? `<small>After visual review</small><code>npm run puzzles:status -- ${id} ready</code>` : ""}
  </div></article>`;
}

export function renderReport({ rows, errors, week }) {
  const stages = [["draft", "Drafts"], ["ready", "Ready for daily"], ["practice", "Practice"]];
  const groups = stages.map(([stage, title]) => ({ stage, title, items: rows.filter((row) => row.stage === stage) }));
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>StreetPrint · Publishing</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:36px 5vw;max-width:1230px;background:#eff5fb;color:#172f4a;font:16px/1.5 system-ui}
header,nav,.week,article{display:flex;gap:12px;align-items:center}header{justify-content:space-between;flex-wrap:wrap}
h1,h2,h3,p{margin:0 0 12px;line-height:1.4}h1{font-size:clamp(30px,4vw,46px);letter-spacing:-.04em}
h2{margin-top:36px}h3{font-size:24px}a{color:#1557a6}nav{flex-wrap:wrap}nav a,code{padding:9px 14px;border-radius:8px;background:#dcecff;text-decoration:none;font-weight:600}
nav a:hover{background:#c5defe}small,b{font-size:13px;color:#416182}small{font-weight:600}b{color:#17569e}
.week{display:grid;grid-template-columns:repeat(auto-fit,minmax(116px,1fr));gap:8px}
.week div{padding:14px;border-radius:10px;background:white}.week span{display:block;color:#667b91}
article{background:white;overflow:hidden;border-radius:18px;margin-bottom:22px;border:1px solid #dae5f2;scroll-margin-top:16px}
article>a,.missing{width:48%;flex:none}img{width:100%;aspect-ratio:1;display:block}
.copy{padding:26px;min-width:0;overflow-wrap:anywhere}.missing{padding:50px;text-align:center;color:#58728b}
.warning{background:#fff0db;color:#873e07;padding:12px;border-radius:8px;margin:10px 0}
code{display:block;font-size:13px;margin-top:6px}footer{margin-top:36px}
@media(max-width:740px){article{display:block}article>a,.missing{width:100%}.copy{padding:18px}}
</style>
<header><div><b>STREETPRINT &nbsp; / &nbsp; LOCAL REVIEW</b><h1>Puzzle publishing</h1></div>
<nav>${groups.map(({ stage, title, items }) => `<a href="#${stage}">${title} · ${items.length}</a>`).join("")}</nav></header>
<p>Check framing, water, street detail and both clues. Open a map for a closer look. New drafts cover ${defaultWidthM / 1000} × ${defaultWidthM / 1000} km.</p>
<h2>Schedule preview <small>UTC · Planning only</small></h2>
<div class="week">${week.map(({ date, puzzleId }) => `<div><small>${date}</small>${rows.some((r) => r.puzzle.id === puzzleId && r.stage === "ready" && !r.issues.length) ? `<br><a href="#${puzzleId}">${puzzleId}</a>` : `<span>${puzzleId ? "Blocked" : "Open"}</span>`}</div>`).join("")}</div>
${errors.map((error) => `<div class="warning">${escape(error)}</div>`).join("")}
${groups.map(({ stage, title, items }) => `<section id="${stage}"><h2>${title} · ${items.length}</h2>${items.map(card).join("") || "<p>No puzzles here yet.</p>"}</section>`).join("")}
<footer>Refresh with <strong>npm run puzzles:report</strong> · Maps <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · Cities <a href="https://www.geonames.org/">GeoNames</a></footer></html>`;
}

export async function writeReport(report, base = root) {
  const dir = new URL("output/publishing/", base);
  await mkdir(dir, { recursive: true });
  const file = new URL("index.html", dir);
  await writeFile(file, renderReport(report));
  return fileURLToPath(file);
}
