// Copies the built site to the repo root (where GitHub Pages serves it),
// keeping js/ (nx-config.js + nx-auth.js, written by the admin panel) and
// data/ in place. admin.html and photo2code.html are untouched.
import { cpSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dist = join(here, 'dist');

if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html missing — run vite build first');
  process.exit(1);
}
rmSync(join(root, 'assets'), { recursive: true, force: true });
cpSync(join(dist, 'assets'), join(root, 'assets'), { recursive: true });
cpSync(join(dist, 'index.html'), join(root, 'index.html'));
if (existsSync(join(dist, 'images'))) {
  rmSync(join(root, 'images'), { recursive: true, force: true });
  cpSync(join(dist, 'images'), join(root, 'images'), { recursive: true });
}
console.log('deployed: index.html + assets/ + images/ copied to repo root');
