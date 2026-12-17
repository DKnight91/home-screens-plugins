// Make one installable tarball per plugin in release/<id>.tgz:
// one folder holding manifest.json + dist/bundle.js, which is what Home Screens
// expects. With BUILD_NUMBER set (CI), the version becomes <major>.<minor>.<build>
// so every push is a newer version than the last.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

rmSync('release', { recursive: true, force: true });
mkdirSync('release');
for (const name of readdirSync('plugins')) {
  const dir = join('plugins', name);
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  if (process.env.BUILD_NUMBER) {
    const [major, minor] = manifest.version.split('.');
    manifest.version = `${major}.${minor}.${process.env.BUILD_NUMBER}`;
  }
  const stage = join('release', '.stage', manifest.id);
  mkdirSync(join(stage, 'dist'), { recursive: true });
  writeFileSync(join(stage, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  cpSync(join(dir, 'dist', 'bundle.js'), join(stage, 'dist', 'bundle.js'));
  execFileSync('tar', ['-czf', join('release', `${manifest.id}.tgz`), '-C', join('release', '.stage'), manifest.id]);
  console.log(`packed ${manifest.id} ${manifest.version}`);
}
rmSync(join('release', '.stage'), { recursive: true, force: true });
