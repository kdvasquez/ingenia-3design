// Writes the API address into src/app/api-base.ts before a production build.
// Usage (on the host's build step):  API_URL=https://ingenia-api.onrender.com node scripts/set-api-base.mjs
// Without API_URL the site calls /api on its own address.
import { writeFileSync } from 'node:fs';

const raw = (process.env.API_URL ?? '').trim().replace(/\/+$/, '');
if (raw && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(raw)) {
  console.error(`API_URL must look like https://api.example.com (no path), got: ${raw}`);
  process.exit(1);
}
const file = new URL('../src/app/api-base.ts', import.meta.url);
writeFileSync(
  file,
  `// Written by scripts/set-api-base.mjs during the production build.\nexport const API_BASE = '${raw}';\n`,
);
console.log(raw ? `API address set to ${raw}` : 'API address: same as the site (/api)');
