import { readDefinitions } from "./puzzle-config.mjs";
import { writePractice } from "./publishing.mjs";

// These commands also import the city list on a fresh checkout, before next dev.
await writePractice(await readDefinitions());
