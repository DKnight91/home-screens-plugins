// Build every plugin under plugins/ (or the ones named on the command line).
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const names = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync('plugins');
for (const name of names) {
  console.log(`\n=== building ${name}`);
  execFileSync('npx', ['vite', 'build'], { stdio: 'inherit', env: { ...process.env, PLUGIN: name } });
}
