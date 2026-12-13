// Copies the built site to the repo root (where GitHub Pages serves it),
// keeping js/ (nx-config.js + nx-auth.js, written by the admin panel) and
// data/ in place. admin.html and photo2code.html are untouched.
import { cpSync, rmSync, existsSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dist = join(here, 'dist');

if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html missing — run vite build first');
  process.exit(1);
}
// Merge into assets/ (do NOT wipe): GitHub Pages caches index.html for up
// to 10 minutes, so a stale copy must keep resolving its hashed files.
cpSync(join(dist, 'assets'), join(root, 'assets'), { recursive: true });
// prune: keep the 3 newest .js/.css so old cached HTML has time to expire
for (const ext of ['.js', '.css']) {
  const group = readdirSync(join(root, 'assets'))
    .filter((n) => n.endsWith(ext))
    .map((n) => ({ n, t: statSync(join(root, 'assets', n)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  for (const f of group.slice(3)) {
    unlinkSync(join(root, 'assets', f.n));
    console.log('pruned old asset:', f.n);
  }
}
cpSync(join(dist, 'index.html'), join(root, 'index.html'));
if (existsSync(join(dist, 'images'))) {
  rmSync(join(root, 'images'), { recursive: true, force: true });
  cpSync(join(dist, 'images'), join(root, 'images'), { recursive: true });
}
console.log('deployed: index.html + assets/ + images/ copied to repo root');
