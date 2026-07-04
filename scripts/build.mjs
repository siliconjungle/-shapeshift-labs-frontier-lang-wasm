import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
for (const file of await readdir('src')) {
  if (file.endsWith('.js') || file.endsWith('.d.ts')) await copyFile(`src/${file}`, `dist/${file}`);
}
