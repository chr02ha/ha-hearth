// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

const scripts = resolve(import.meta.dirname, '..');
let root: string;

const write = (path: string, value: object) => {
	mkdirSync(join(root, path, '..'), { recursive: true });
	writeFileSync(join(root, path), JSON.stringify(value));
};
const read = (path: string) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const run = (script: string, ...args: string[]) =>
	spawnSync('node', [join(scripts, script), ...args], {
		env: { ...process.env, TRANSLATIONS_ROOT: root },
		encoding: 'utf8'
	});

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'translations-'));
	for (const locale of ['en', 'en-GB', 'de', 'fr']) write(`static/translations/${locale}.json`, {});
	write('static/translations/hearth/en.json', {
		hearth_sidebar: 'Sidebar',
		hearth_sidebar_width: 'Sidebar width'
	});
	write('static/translations/hearth/de.json', { hearth_sidebar: 'Seitenleiste' });
	execFileSync(
		'node',
		[
			join(scripts, 'translations-apply.mjs'),
			'de',
			join(root, 'static/translations/hearth/de.json')
		],
		{
			env: { ...process.env, TRANSLATIONS_ROOT: root }
		}
	);
});

describe('translations-missing --all', () => {
	it('writes the pending keys of every locale and a glossary of related strings', () => {
		const out = join(root, 'pending.json');
		const terms = join(root, 'glossary.json');
		expect(run('translations-missing.mjs', '--all', '--out', out, '--glossary', terms).status).toBe(
			0
		);
		expect(read('pending.json')).toEqual({
			de: { hearth_sidebar_width: 'Sidebar width' },
			'en-GB': { hearth_sidebar: 'Sidebar', hearth_sidebar_width: 'Sidebar width' },
			fr: { hearth_sidebar: 'Sidebar', hearth_sidebar_width: 'Sidebar width' }
		});
		expect(read('glossary.json')).toEqual({});
	});

	it('lists what one locale already calls a related string', () => {
		const terms = join(root, 'glossary.json');
		run('translations-missing.mjs', 'de', '--out', join(root, 'de.json'), '--glossary', terms);
		expect(read('glossary.json')).toEqual({ Sidebar: { de: 'Seitenleiste' } });
	});
});

describe('translations-apply --all', () => {
	it('applies every locale and takes identical text for a variant of English', () => {
		write('filled.json', {
			de: { hearth_sidebar_width: 'Breite der Seitenleiste' },
			'en-GB': { hearth_sidebar: 'Sidebar', hearth_sidebar_width: 'Sidebar width' }
		});
		expect(run('translations-apply.mjs', '--all', join(root, 'filled.json')).status).toBe(0);
		expect(read('static/translations/hearth/de.json')).toEqual({
			hearth_sidebar: 'Seitenleiste',
			hearth_sidebar_width: 'Breite der Seitenleiste'
		});
		expect(Object.keys(read('scripts/translations/hashes/en-GB.json'))).toEqual([
			'hearth_sidebar',
			'hearth_sidebar_width'
		]);
		expect(run('translations-missing.mjs', '--all').stdout).toBe(
			`${JSON.stringify({ fr: { hearth_sidebar: 'Sidebar', hearth_sidebar_width: 'Sidebar width' } }, null, '\t')}\n`
		);
	});

	it('writes nothing when one locale has a refused entry or is unknown', () => {
		write('filled.json', {
			de: { hearth_sidebar_width: 'Breite der Seitenleiste' },
			fr: { hearth_sidebar: 'Sidebar' }
		});
		const refused = run('translations-apply.mjs', '--all', join(root, 'filled.json'));
		expect(refused.status).toBe(1);
		expect(refused.stderr).toContain('fr: 1 entry(s) refused');
		expect(read('static/translations/hearth/de.json')).toEqual({ hearth_sidebar: 'Seitenleiste' });

		write('filled.json', { de: { hearth_sidebar_width: 'Breite' }, xx: {} });
		const unknown = run('translations-apply.mjs', '--all', join(root, 'filled.json'));
		expect(unknown.status).toBe(1);
		expect(unknown.stderr).toContain('xx is not a locale');
		expect(read('static/translations/hearth/de.json')).toEqual({ hearth_sidebar: 'Seitenleiste' });
	});
});
