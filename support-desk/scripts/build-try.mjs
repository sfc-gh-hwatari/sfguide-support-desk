// Builds the browser-only sample (no Snowflake connection) and places it in ../docs/try for GitHub Pages.
//   npm run build:try
// Preview: node ../tools/serve-pages.mjs ../docs sfguide-support-desk 4412
//   then open http://localhost:4412/sfguide-support-desk/try/
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

rmSync('out', { recursive: true, force: true });
// webpack: the sample build swaps nothing, but keeps the same bundler as `npm run dev:sample`.
execSync('npx next build --webpack', { stdio: 'inherit', env: { ...process.env, NEXT_PUBLIC_SAMPLE_MODE: '1' } });
rmSync('../docs/try', { recursive: true, force: true });
mkdirSync('../docs', { recursive: true });
cpSync('out', '../docs/try', { recursive: true });
// Every screen has its own HTML, so 404.html only sends unknown paths to try/ or the pack page.
execSync('node scripts/write-404.mjs ../docs sfguide-support-desk', { stdio: 'inherit' });
writeFileSync('../docs/.nojekyll', '');
console.log('../docs/try is ready');
