/**
 * Sets the "version" in the block.json of every custom block (src/Blocks/*) to the
 * timestamp of its last change, in the format yyyymmddhhmmss (local time).
 *
 * WordPress uses this version to cache-bust the block's CSS and JS, so run this after
 * changing a block (npm run version:blocks).
 *
 * The timestamp is
 * - the newest modification time of the block's uncommitted files, if there are any, or
 * - the time of the last commit which changed the block.
 * block.json itself is ignored in both cases, so that running the script doesn't change the result.
 *
 * Note: the CSS build rewrites the compiled CSS of all blocks, so the modification time of an
 * uncommitted file can be later than its last real change. That is harmless for cache-busting.
 *
 * Use --dry-run to only show what would change.
 *
 * Also runs at the end of the gulp block styles task (gulpfile.mjs) and of the webpack build of the
 * block scripts (webpack.config.js).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const themeRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const blocksRoot = join(themeRoot, 'src/Blocks');

const git = (...args) => execFileSync('git', ['-C', themeRoot, ...args], { encoding: 'utf8' });

const pad = (number) => String(number).padStart(2, '0');
const format = (date) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;

export const updateBlockVersions = ({ dryRun = false } = {}) => {
	// A theme without custom blocks has nothing to do
	if (!existsSync(blocksRoot)) {
		return;
	}

	const repoRoot = git('rev-parse', '--show-toplevel').trim();
	const blocks = readdirSync(blocksRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory() && existsSync(join(blocksRoot, entry.name, 'block.json')));

	for (const { name } of blocks) {
		const blockDir = join(blocksRoot, name);
		const blockJson = join(blockDir, 'block.json');
		const blockPath = relative(repoRoot, blockDir);
		const blockJsonPath = relative(repoRoot, blockJson);

		// Uncommitted files of the block (-z: paths are not quoted; untracked files are listed one by one)
		const changedFiles = git('status', '--porcelain', '-z', '--untracked-files=all', '--', blockDir)
			.split('\0')
			.filter(Boolean)
			.map((line) => line.slice(3))
			.filter((file) => file !== blockJsonPath && existsSync(join(repoRoot, file)));

		let timestamp;
		let source;

		if (changedFiles.length) {
			timestamp = new Date(Math.max(...changedFiles.map((file) => statSync(join(repoRoot, file)).mtimeMs)));
			source = 'uncommitted changes';
		} else {
			const seconds = parseInt(git('log', '-1', '--format=%ct', '--', blockPath, `:(exclude)${blockJsonPath}`).trim(), 10);
			if (!seconds) {
				console.warn(`${name}: no commits found, skipped`);
				continue;
			}
			timestamp = new Date(seconds * 1000);
			source = 'last commit';
		}

		const version = format(timestamp);
		const content = readFileSync(blockJson, 'utf8');
		const current = content.match(/"version":\s*"([^"]*)"/)?.[1];

		if (current === version) {
			console.log(`${name}: ${version} (unchanged)`);
			continue;
		}

		// Replace only the value, so that the formatting of the file stays as it is
		writeFileSync(blockJson, dryRun ? content : content.replace(/("version":\s*")[^"]*(")/, `$1${version}$2`));
		console.log(`${name}: ${current ?? '(none)'} -> ${version} (${source})${dryRun ? ' [dry run]' : ''}`);
	}
};

// Run directly: node .build/scripts/block-versions.js [--dry-run]
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	updateBlockVersions({ dryRun: process.argv.includes('--dry-run') });
}
