import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const frontendDist = resolve(__dirname, '..', '..', 'frontend', 'dist');
const desktopWeb = resolve(__dirname, '..', 'web');

if (!existsSync(frontendDist)) {
  console.error(`Missing frontend build at: ${frontendDist}`);
  console.error('Run "npm run build" in ../frontend first.');
  process.exit(1);
}

rmSync(desktopWeb, { recursive: true, force: true });
cpSync(frontendDist, desktopWeb, { recursive: true });
console.log(`Copied frontend build to ${desktopWeb}`);
