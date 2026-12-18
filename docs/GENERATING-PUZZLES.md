# Generate StreetPrint puzzles yourself

These commands run locally. They do not call Codex or an AI API and do not use
your Codex usage allowance. New maps download public OpenStreetMap data; the
game itself serves saved SVGs and needs no map API key.

## Your normal workflow

Open PowerShell in the project folder. This example uses London. Substitute
the city ID from the search and the puzzle ID printed by `puzzles:new`.

1. **Start an 8 × 8 km draft.**

   ```powershell
   npm run cities:find -- "London United Kingdom"
   npm run puzzles:new -- gb-london
   ```

   Add `--coastline` after the city ID for a coastal crop. Inland water is
   always included. The command appends the next puzzle number to
   [puzzles.json](../puzzles.json) and reuses the city details for repeat crops.
   Check the map centre and fill in the two blank `hints` and the `reveal`.
   You can generate before the text is finished.

2. **Generate one map and review your queue.**

   ```powershell
   npm run puzzles:generate -- study-014
   npm run puzzles:report
   Start-Process output/publishing/index.html
   ```

   Inspect water, streets and framing at desktop and phone widths. Click a
   map to see it full size. Check that the second clue is more specific and
   that the fact is accurate. Rerun the report and refresh after editing text.
   Regenerate the SVG only when you change the crop or coastline setting.
   The individual HTML beside each SVG is a snapshot from generation time.

3. **Choose one destination after review.**

   | Goal | Command |
   | --- | --- |
   | Reserve for a future daily puzzle | `npm run puzzles:status -- study-014 ready` |
   | Show in practice | `npm run puzzles:status -- study-014 practice` |
   | Return to editing | `npm run puzzles:status -- study-014 draft` |

   Marking a puzzle ready or playable confirms your visual review. Both require
   a current map, two nonempty clues and a fun fact. After changing practice,
   run `npm run assets` and refresh a running game, or start with `npm run dev`.
   Changing a map invalidates that puzzle's saved rounds. Nothing deploys automatically.

4. **Check before committing.** Run `npm run puzzles:check`. It checks map
   settings, text and the schedule. Drafts may have empty text slots or missing
   maps. All definitions still need valid IDs, cities, map settings and field types.
   Asterisks identify older or experimental map sizes. Open dates are informational.

## Plan a week

The report shows seven UTC dates starting today. Use
`npm run puzzles:report -- 2026-12-28` to preview a different week.
To reserve a day, add a row to [schedule.json](../schedule.json) after marking
the puzzle ready. For example, once study-014 exists and is ready, use

```json
{
  "days": [
    { "date": "2026-12-28", "puzzleId": "study-014" }
  ]
}
```

Each date must exist and appear once. Only hidden ready puzzles qualify.
Remove a reservation before moving its puzzle to practice or draft.
Commit schedule changes with the definitions and maps. This calendar is for
planning. The game still runs in practice mode.

The practice build includes only enabled puzzle definitions and maps.
A public Git repository still lets anyone read committed answers and dates.
Keep future puzzles in a private checkout if spoilers matter.

## What to put in the definition

The file has `"schemaVersion": 1` and a `"puzzles"` array. Each puzzle looks like:

```json
{
  "id": "study-006",
  "enabled": false,
  "city": {
    "id": "us-boston",
    "name": "Boston",
    "country": "United States",
    "countryCode": "us",
    "continent": "North America",
    "latitude": 42.3601,
    "longitude": -71.0589,
    "aliases": []
  },
  "map": {
    "center": [42.3601, -71.0589],
    "widthM": 8000,
    "coastline": true
  },
  "hints": [
    "This city is in New England, in the northeastern United States.",
    "Its Freedom Trail links historic sites associated with the American Revolution."
  ],
  "reveal": "Boston’s Back Bay really was a bay. Much of the neighborhood stands on former tidal water that was filled in during the 1800s."
}
```

- **id:** unique puzzle number, `study-006` or higher. Keep existing IDs stable.
- **enabled** determines practice visibility. A hidden puzzle is a draft unless
  it has `"ready": true`. Use the status command to set these flags together.
- **city.id:** stable city identifier, such as `us-boston` or `geonames-4140963`.
  Look it up with `npm run cities:find -- "City Country"` and reuse the returned ID.
  Use the same ID when
  another puzzle shows the same city; use different IDs for different cities
  with the same name. See [the city catalogue guide](CITY-CATALOGUE.md) for coverage
  and adding cities that are absent from the imported snapshot.
- **city.name / country:** text displayed in search and the answer.
- **city.countryCode:** lowercase two-letter ISO country code, used for flags and
  country feedback, such as `us`, `fr`, `jp`, or `au`.
- **city.continent:** exactly `Africa`, `Asia`, `Europe`, `North America`,
  `South America`, or `Oceania`. This determines continent feedback.
- **city.latitude / longitude:** the city's reference point for distance and
  direction clues. Choose and verify it deliberately.
- **city.aliases:** alternative names such as `["NYC", "New York"]`; use `[]`
  when there are none. Optional `city.region` helps distinguish same-name cities.
- **map.center:** `[latitude, longitude]` of the map crop. This can differ from
  the city reference point—for example, our NYC crop focuses on Midtown.
- **map.widthM** is the square width in metres. New puzzles default to `8000`.
  The supported range is 1000–20000. The game's scale caption follows this value.
- **map.coastline:** `true` adds coastal fill where coastline crosses the crop.
  Use it for coastal cities. Inland water is always requested either way.
- **hints:** exactly two nonempty strings, in order. The first appears after two
  incorrect guesses and should give broad geographic context. The second appears
  after four incorrect guesses and should name a distinctive landmark or cultural
  feature. Avoid the answer's city name and keep the final fun fact separate.
  Record references in [CITY-CLUES.md](CITY-CLUES.md). Copy the hints when making
  another crop of the same city. Editing clues needs no map regeneration and does
  not reset saved progress.
- **reveal:** a short, fact-checked city fun fact, displayed under **Did you know?** after a win or loss. Write only the fact; the game adds the heading. Keep the source in [CITY-FACTS.md](CITY-FACTS.md) so it is easy to check later. Editing this text does not require regenerating the map and does not reset saved progress.

JSON needs double quotes and commas between entries, with no trailing comma
after the last entry. It does not accept comments. Latitude comes first in
`map.center`; southern latitudes and western longitudes are negative.

If you create multiple crops of one city, copy identical `city` details into each
entry and change only the puzzle ID, map, and reveal. Conflicting city definitions
are rejected. An enabled puzzle city overrides a matching extra search entry.

## Files and regeneration

Generation produces these files in `output/puzzles/`:

- `study-006.svg`: the map, with attribution but no city name inside it.
- `study-006.json`: generation record used to detect outdated map settings.
- `study-006.html`: a local review page that intentionally reveals the city.

Commit `puzzles.json` and generated SVG/JSON/HTML files when saving your work.
The first five maps were imported from the earlier experiments; their old
galleries remain available. Their new review HTML is created on regeneration.
`public/puzzles/`, `src/data/practice.generated.json` and `output/publishing/`
are generated locally and ignored by Git.
Do not hand-edit SVGs or generation records. New definitions use only
`output/puzzles/`; `experiments/cities.json` remains for the old comparison tools.

Editing the city description, aliases, reference coordinates, or reveal does
not require redrawing the map. Editing its centre, width, or coastline option
does: the asset check will tell you which generation command to run. After
editing an enabled puzzle, regenerate before running `npm run assets` or building.
While editing with a dev server running, refresh after generation and asset copying.

To reuse a downloaded street graph:

```powershell
npm run puzzles:generate -- study-006 --reuse-graph
```

The new workflow keys saved graphs by puzzle ID, centre, and width, so a changed
crop cannot accidentally reuse the old graph. It downloads a graph when no match
exists. Water requests also use OSMnx's cache. Reusing files does not guarantee
fresh OSM data: generation time is not the source data's snapshot date.

## Troubleshooting

- **Busy server, timeout, or HTTP 502:** wait, then rerun the same command. The
  script requests one city at a time and retains existing outputs if downloading
  fails. An alternate public endpoint can be selected explicitly:

  ```powershell
  npm run puzzles:generate -- study-006 --reuse-graph --overpass-url https://overpass.private.coffee/api
  ```

  Alternate servers can also be unavailable. Avoid repeatedly launching jobs
  in parallel; downloaded responses are cached separately per endpoint.
- **No mapped water:** generation continues with streets only and prints a
  notice. Check whether the crop should contain water; this is not proof that
  real-world water is absent. Other API errors still stop generation.
- **Incomplete coastline:** inspect the crop/data rather than accepting a guessed
  fill. Try adjusting the crop. Turning coastline off can help diagnose the
  issue but may omit the sea. Fully offshore crops are not supported by the
  local coastline approach.
- **Missing/stale map:** follow the exact `puzzles:generate` command in the error,
  or disable that draft until you are ready to include it.
- **Duplicate or invalid definition:** `npm run puzzles:check` reports the ID and
  offending field. This runs locally without downloading any map data.

## Setup on another computer

Install Node.js 22+ and Python (the existing dependency lock was made with Python
3.13 on Windows), then run from the repository folder:

```powershell
npm ci
python -m venv .venv
python -m pip --python .venv/Scripts/python.exe install -r requirements-lock.txt
```

The generation command uses `.venv/Scripts/python.exe` on Windows and
`.venv/bin/python` on macOS/Linux. Commands above are written for PowerShell.
For frontend-only use, `npm ci` and `npm run dev` are enough; Python is needed
only when generating new maps.
