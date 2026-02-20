#!/usr/bin/env node
import { spawnSync } from 'child_process';
import { createRequire } from 'module';
import path from 'path';

// 1. Create a require function to use Node's classic resolver
const require = createRequire(import.meta.url);

// 2. Safely find the absolute path to Vite's root directory
const vitePkgPath = require.resolve('vite/package.json');
const viteDir = path.dirname(vitePkgPath);

// 3. Manually point to the binary file
const viteBin = path.join(viteDir, 'bin', 'vite.js');

// 4. Pass the arguments and spawn the process
const args = process.argv.slice(2);
spawnSync(process.execPath, [viteBin, ...args], { stdio: 'inherit' });
