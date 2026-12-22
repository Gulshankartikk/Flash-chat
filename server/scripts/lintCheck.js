/**
 * Real syntax & basic static-integrity checker for server JavaScript files.
 * Fails non-zero on any syntax error.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const IGNORE = new Set(['node_modules', 'uploads', 'coverage', '.git']);

function collectJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsFiles(full));
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.cjs')) out.push(full);
  }
  return out;
}

const files = collectJsFiles(ROOT);
let failed = 0;

for (const file of files) {
  const res = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (res.status !== 0) {
    failed++;
    console.error(`SYNTAX ERROR: ${path.relative(ROOT, file)}\n${res.stderr}`);
  }
}

console.log(`Server lint check: ${files.length - failed}/${files.length} files passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
