import fg from 'fast-glob';
import * as fs from 'fs';
import * as path from 'path';

export function blockCollector(args = { src: '', build: '' }) {
    const srcDir = args.src || path.join(process.cwd(), 'src');
    const entries: Record<string, string> = {};

    // 💡 FIX 1: Search from the project root instead of src/, but ignore node_modules
    const jsonPaths = fg.sync('**/block.json', {
        cwd: process.cwd(),
        ignore: ['node_modules/**', 'build/**'],
        absolute: true
    });

    jsonPaths.forEach(jsonPath => {
        const blockConfig = JSON.parse(fs.readFileSync(jsonPath, { encoding: 'utf8' }));
        const entryTypes = ['editorScript', 'editorStyle', 'script', 'style', 'viewScript'];

        entryTypes.forEach(type => {
            if (type in blockConfig) {
                const definedEntries = Array.isArray(blockConfig[type])
                    ? blockConfig[type]
                    : [blockConfig[type]];

                definedEntries.forEach((entryString: string) => {
                    // Strip 'file:./' and 'build/' to get the raw file name (e.g., 'style.css')
                    const cleanPath = entryString.replace(/^file:\.\//, '');
                    const relativeTarget = cleanPath.replace(/^(?:\.\/)?build\//, '');

                    // 💡 FIX 2: Correctly point the search to the src/ directory
                    const expectedSrc = path.join(srcDir, relativeTarget);

                    const ext = path.extname(expectedSrc);
                    const baseName = path.basename(expectedSrc, ext);
                    const dirName = path.dirname(expectedSrc);

                    let sourceFile: string | null = null;

                    if (ext === '.js' || ext === '.css') {
                        const possibleExtensions = ext === '.js'
                            ? ['.tsx', '.ts', '.jsx', '.js']
                            : ['.scss', '.less', '.css'];

                        for (const possibleExt of possibleExtensions) {
                            const checkPath = path.join(dirName, baseName + possibleExt);
                            if (fs.existsSync(checkPath)) {
                                sourceFile = checkPath;
                                break;
                            }
                        }
                    } else if (fs.existsSync(expectedSrc)) {
                        sourceFile = expectedSrc;
                    }

                    if (sourceFile) {
                        const entryName = path.relative(srcDir, sourceFile).replace(/\.[^/.]+$/, "");
                        entries[entryName] = sourceFile;
                    }
                });
            }
        });
    });

    return entries;
}