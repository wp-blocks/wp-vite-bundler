import fg from 'fast-glob';
import fs from 'fs';
import path from 'path';

export function getBlockEntries(sourceDir: string = 'src'): Record<string, string> {
    const blockFiles = fg.sync(`${sourceDir}/**/block.json`);
    const entries: Record<string, string> = {};

    blockFiles.forEach(blockPath => {
        const blockDir = path.dirname(blockPath);
        const blockConfig = JSON.parse(fs.readFileSync(blockPath, 'utf-8'));

        // Gather standard WordPress script attributes
        const scripts = [
            blockConfig.editorScript,
            blockConfig.script,
            blockConfig.viewScript
        ].flat().filter(Boolean);

        scripts.forEach(script => {
            // Remove 'file:./' prefixes often found in block.json
            const cleanScript = script.replace('file:./', '');
            const sourceFile = path.resolve(blockDir, cleanScript);

            // Convert to a JS/TS source extension for Vite to compile
            const sourceFileTsx = sourceFile.replace(/\.js$/, '.tsx').replace(/\.jsx$/, '.tsx');

            const entryName = path.relative(sourceDir, sourceFile).replace(/\.[^/.]+$/, "");

            // Only add if the source file actually exists
            if (fs.existsSync(sourceFileTsx)) {
                entries[entryName] = sourceFileTsx;
            } else if (fs.existsSync(sourceFile)) {
                entries[entryName] = sourceFile;
            }
        });
    });

    return entries;
}
