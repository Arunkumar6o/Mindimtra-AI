import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const backendDir = path.join(rootDir, 'backend');
const frontendDir = path.join(rootDir, 'frontend');
const viteBin = path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js');

const isWindows = process.platform === 'win32';

if (!fs.existsSync(viteBin)) {
  console.error('[frontend] Missing dependencies. Run: npm --prefix frontend install');
  process.exit(1);
}

let shuttingDown = false;
const children = [];

function startProcess(name, command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    shell: false,
  });

  child.on('error', (err) => {
    console.error(`[${name}] failed to start: ${err.message}`);
  });

  child.on('exit', (code, signal) => {
    if (!shuttingDown && code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    } else if (!shuttingDown && signal) {
      console.error(`[${name}] exited with signal ${signal}`);
    }
  });

  children.push(child);
  return child;
}

console.log('Starting MindMitra Python Backend (port 5000) and Frontend (port 5173)...');

startProcess(
  'backend',
  isWindows ? 'python' : 'python3',
  ['-u', 'app.py'],
  backendDir
);

startProcess(
  'frontend',
  process.execPath,
  [viteBin],
  frontendDir
);

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    try {
      child.kill();
    } catch {
      // ignore already-exited processes
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
