import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const sourceDir = path.join(projectRoot, 'dist-desktop', 'win-unpacked');
const localAppData = process.env.LOCALAPPDATA;

if (!localAppData) {
  console.log('[sync-installed-app] LOCALAPPDATA not set, skipping.');
  process.exit(0);
}

const installDir = path.join(localAppData, 'Programs', 'Net Practice Timer');

if (!fs.existsSync(sourceDir)) {
  console.warn(`[sync-installed-app] Build output not found: ${sourceDir}`);
  process.exit(0);
}

if (!fs.existsSync(installDir)) {
  console.log(`[sync-installed-app] Installed app directory not found (${installDir}), skipping.`);
  process.exit(0);
}

try {
  fs.cpSync(sourceDir, installDir, { recursive: true, force: true });
  console.log(`[sync-installed-app] Updated installed app at: ${installDir}`);
} catch (err) {
  console.warn(
    `[sync-installed-app] Could not update installed app (is Net Practice Timer currently running?):`,
    err instanceof Error ? err.message : err
  );
}
