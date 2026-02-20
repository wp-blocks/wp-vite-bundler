import * as path from 'path';
import * as fs from 'fs/promises';
import fg from 'fast-glob';

export const wpCopy = (args?: { srcDir?: string, buildDir?: string }) => {
    const SRC_DIR = args?.srcDir ?? path.resolve(process.cwd(), 'src');
    const BUILD_DIR = args?.buildDir ?? path.resolve(process.cwd(), 'build');

    async function copyFileIfNewer(fileRelativePath: string) {
        const srcPath = path.join(SRC_DIR, fileRelativePath);
        const destPath = path.join(BUILD_DIR, fileRelativePath);

        try {
            // Ensure the destination directory exists
            await fs.mkdir(path.dirname(destPath), { recursive: true });

            if (fileRelativePath.endsWith('block.json')) {
                const content = await fs.readFile(srcPath, 'utf8');
                const blockJson = JSON.parse(content);

                // Swap source file extensions to .js
                ['editorScript', 'script', 'viewScript'].forEach(field => {
                    if (blockJson[field]) {
                        const scripts = Array.isArray(blockJson[field]) ? blockJson[field] : [blockJson[field]];
                        blockJson[field] = scripts.map((s: string) => s.replace(/\.m?(j|t)sx?$/, '.js'));
                    }
                });

                await fs.writeFile(destPath, JSON.stringify(blockJson, null, 2));
            } else {
                try {
                    const buildStat = await fs.stat(destPath);
                    const srcStat = await fs.stat(srcPath);

                    // Copy if the source file is newer than the build file
                    if (srcStat.mtimeMs > buildStat.mtimeMs) {
                        await fs.copyFile(srcPath, destPath);
                    }
                } catch (e) {
                    // If the file doesn't exist in the build folder yet, copy it
                    await fs.copyFile(srcPath, destPath);
                }
            }
        } catch (err) {
            console.error(`🔗 wpCopy Error: Could not copy ${fileRelativePath}`, err);
        }
    }

    return {
        name: "wp-file-copy",
        async buildStart() {
            // 1. Find all block.json files first
            const blockJsonFiles = await fg('**/block.json', { cwd: SRC_DIR });

            // 2. Use a Set to store exactly which files we need to copy (avoids duplicates)
            const filesToCopy = new Set<string>(blockJsonFiles);

            for (const blockJsonFile of blockJsonFiles) {
                const blockDir = path.dirname(blockJsonFile);
                const absolutePath = path.join(SRC_DIR, blockJsonFile);

                try {
                    const content = await fs.readFile(absolutePath, 'utf8');
                    const blockJson = JSON.parse(content);

                    // 3. Look for PHP references in standard block configuration fields
                    const targetFields = ['render', 'variations'];

                    targetFields.forEach(field => {
                        if (blockJson[field]) {
                            const refs = Array.isArray(blockJson[field]) ? blockJson[field] : [blockJson[field]];

                            refs.forEach((ref: string) => {
                                if (ref.endsWith('.php')) {
                                    // Strip 'file:./' prefixes if they exist
                                    const cleanRef = ref.replace(/^file:\.\//, '');

                                    // Resolve the relative path inside the src folder
                                    // and normalize slashes for consistency
                                    const relativePhpPath = path.join(blockDir, cleanRef).replace(/\\/g, '/');
                                    filesToCopy.add(relativePhpPath);
                                }
                            });
                        }
                    });
                } catch (err) {
                    console.error(`🔗 wpCopy Error: Could not parse ${blockJsonFile}`, err);
                }
            }

            // 4. Run the copy process ONLY on the exact mapped files
            for (const file of filesToCopy) {
                await copyFileIfNewer(file);
            }

            // 5. NEW: Add static assets (images, fonts) to the copy queue
            const staticAssets = await fg('**/*.{png,jpg,jpeg,gif,svg,woff,woff2,ttf,eot}', {
                cwd: SRC_DIR,
                ignore: ['node_modules/**']
            });

            for (const asset of staticAssets) {
                filesToCopy.add(asset);
            }

            // Run the copy process ONLY on the exact mapped files and assets
            for (const file of filesToCopy) {
                await copyFileIfNewer(file);
            }
        }
    };
};
