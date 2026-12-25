import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const distDir = join(process.cwd(), 'dist');

copyFileSync(join(distDir, 'index.html'), join(distDir, '404.html'));
// A real page, not the 404 fallback, so the landing page loads with status 200: Google's
// sign-in setup and search engines treat a 404 as a missing page.
mkdirSync(join(distDir, 'landing'), { recursive: true });
copyFileSync(join(distDir, 'index.html'), join(distDir, 'landing', 'index.html'));
writeFileSync(join(distDir, '.nojekyll'), '');

console.log('Prepared dist for GitHub Pages (404.html, landing/, .nojekyll).');
