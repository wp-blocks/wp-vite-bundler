import * as path from 'path';
import * as fs from 'fs';
import { exec } from 'child_process';

import react from '@vitejs/plugin-react';
import fg from 'fast-glob';
import type { PluginContext as RollupPluginContext } from 'rollup';

import { wpCopy } from './copy.js';
import { external, resolveGlobals, wordpressMatch } from './resolver.js';
import { blockCollector } from "./blockCollector.js";

import { createHash } from 'crypto';
import svgr from "vite-plugin-svgr";


export const wpBlock = (configOptions = {}) => {
    const {
        name = "vite-block",
        sourceFolder = "src",
        distFolder = "build",
        externals = []
    } = configOptions as any;

    const rootPath = path.resolve(process.cwd());

    const pluginTools = {
        name: name + "-block-tools",

        config() {
            // 1. Try to get entries from block.json
            let mappedEntries = blockCollector({
                src: path.resolve(process.cwd(), sourceFolder),
                build: path.resolve(process.cwd(), distFolder)
            });

            // 2. Always include index.tsx if it exists (main block registration file)
            const indexPath = path.resolve(process.cwd(), sourceFolder, 'index.tsx');
            if (fs.existsSync(indexPath)) {
                // Use only index.tsx as the single entry point for IIFE format
                mappedEntries = { [name]: indexPath };
            }

            if (Object.keys(mappedEntries).length === 0) {
                console.log("⚠️ blockCollector found no entries in block.json. Falling back to src/ globbing...");

                // 💡 FIX 3: Add CSS/SCSS to the fallback search
                const files = fg.sync([
                    `${sourceFolder}/**/index.{ts,tsx,js,jsx}`,
                    `${sourceFolder}/index.{ts,tsx,js,jsx}`,
                    `${sourceFolder}/**/${name}.{ts,tsx,js,jsx}`,
                    `${sourceFolder}/${name}.{ts,tsx,js,jsx}`,
                    `${sourceFolder}/**/style.{scss,less,css}`,
                    `${sourceFolder}/style.{scss,less,css}`
                ], { absolute: true });

                mappedEntries = Object.fromEntries(
                    files.map((file) => {
                        const relPath = path.relative(path.resolve(process.cwd(), sourceFolder), file);
                        const entryName = relPath.slice(0, relPath.length - path.extname(file).length);
                        return [entryName, file];
                    })
                );

                // Use only the main entry for IIFE format
                if (mappedEntries['index']) {
                    mappedEntries = { [name]: mappedEntries['index'] };
                } else if (mappedEntries[name]) {
                    mappedEntries = { [name]: mappedEntries[name] };
                }
            }



            // 3. Prevent Rollup from crashing if absolutely nothing is found
            if (Object.keys(mappedEntries).length === 0) {
                throw new Error(`❌ No entry points found in block.json or ${sourceFolder}/ folder. Please create a src/index.tsx file.`);
            }

            return {
                server: {
                    host: 'localhost',
                    port: 8880,
                },
                build: {
                    outDir: distFolder,
                    minify: false,
                    rollupOptions: {
                        plugins: [],
                        input: mappedEntries, // <-- Safely populated now!
                        output: {
                            format: 'iife',
                            inlineDynamicImports: true,
                            entryFileNames: `${name}.js`,
                            chunkFileNames: '[name].[ext]',
                            assetFileNames: (assetInfo: any) => {
                                if (assetInfo.name === `${name}.css`) return "style.css";
                                return assetInfo.name;
                            },
                            globals: resolveGlobals,
                        },
                        external: (id: string) => externals.includes(id)
                            || wordpressMatch.test(id)
                            || Object.keys(external).includes(id),
                    }
                },
                define: {
                    'globalThis.SCRIPT_DEBUG': JSON.stringify(process.env.NODE_ENV !== 'production'),
                    'SCRIPT_DEBUG': JSON.stringify(process.env.NODE_ENV !== 'production'),
                }
            };
        },

        async buildStart(this: RollupPluginContext) {
            // PR #3: Watch expanded file extensions cleanly using fast-glob
            const watchPattern = `${rootPath}/**/*.{js,cjs,mjs,jsx,ts,tsx,css,scss,less,php}`;
            const files = await fg(watchPattern, { ignore: ['**/node_modules/**', `**/${distFolder}/**`] });

            files.forEach(file => {
                this.addWatchFile(file);
            });
        },

        async generateBundle(this: RollupPluginContext, _options: any, bundle: any) {
            const allDependencies = new Set<string>();
            let mainChunkCode = '';

            // Collect all dependencies from all entry points
            for (const fileName in bundle) {
                const chunk = bundle[fileName];

                if (chunk.type === 'chunk' && chunk.isEntry) {
                    // Extract dependencies from this chunk
                    const wpDependencies = chunk.imports
                        .filter((id: string) => id.startsWith('@wordpress/') || id === 'react' || id === 'react-dom' || id === 'lodash')
                        .map((id: string) => {
                            if (id === 'react' || id === 'react-dom') return 'wp-element';
                            if (id === 'lodash') return 'lodash';
                            return `wp-${id.split('/')[1]}`;
                        });

                    // Add to global dependencies set
                    wpDependencies.forEach((dep: string) => allDependencies.add(dep));

                    // Use the main chunk code for hash generation
                    if (fileName.includes(name) || fileName === 'index.js') {
                        mainChunkCode = chunk.code;
                    }
                }
            }

            // Generate only one asset file for the main entry point
            if (allDependencies.size > 0 && mainChunkCode) {
                const hash = createHash('md5').update(mainChunkCode).digest('hex').substring(0, 16);
                const phpContent = `<?php return array('dependencies' => array("${Array.from(allDependencies).join('","')}"), 'version' => '${hash}');`;

                this.emitFile({
                    type: 'asset',
                    fileName: `${name}.asset.php`,
                    source: phpContent
                });
            }
        },

        closeBundle() {
            exec('npx make-pot --silent', (error, stdout, _stderr) => {
                if (error) {
                    console.error(`⚠️ make-pot error: ${error.message}`);
                    return;
                }
                if (stdout) console.log(`🌐 i18n: ${stdout.trim()}`);
            });
        },
    };

    const pluginReact = react({
        jsxRuntime: "classic",
        jsxImportSource: "@wordpress/element"
    });

    return [
        pluginTools,
        pluginReact,
        svgr({ include: "**/*.svg?react" }),
        wpCopy(), // Assuming defaults targets: ['**/*.php', 'block.json']
    ]
};
