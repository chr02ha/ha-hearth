import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
	glossary,
	hashFile,
	hearthFile,
	homeLocales,
	pendingKeys,
	readStrings,
	relatedKeys,
	serialize
} from './translations/lib.mjs';

/*
 * Prints the keys a locale still needs (missing, outdated, empty or with
 * broken placeholders) as a JSON object of key to English text. Replace each
 * value with its translation and merge the file back with
 * translations-apply.mjs.
 *
 * --all covers every locale at once, as an object of locale to its keys;
 * locales with nothing pending are left out. --glossary also writes the
 * existing translations of the strings closest to the pending ones, as an
 * object of English text to locale to translation, to keep wording
 * consistent.
 *
 *   node scripts/translations-missing.mjs <locale> [--out file] [--glossary file]
 *   node scripts/translations-missing.mjs --all [--out file] [--glossary file]
 */

const { values: options, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		all: { type: 'boolean', default: false },
		out: { type: 'string' },
		glossary: { type: 'string' }
	}
});
const [locale] = positionals;
const locales = homeLocales().filter((name) => name !== 'en');
if (options.all ? locale : !locale || !locales.includes(locale)) {
	console.error(
		`Usage: translations-missing.mjs <locale> | --all [--out file] [--glossary file]\nLocales: ${locales.join(', ')}`
	);
	process.exit(1);
}

const english = readStrings(hearthFile('en'));
if (english.error) {
	console.error(english.error);
	process.exit(1);
}

/** @type {Record<string, Record<string, string>>} */
const pendingByLocale = {};
/** @type {Record<string, Record<string, string>>} */
const translatedByLocale = {};
for (const name of options.all ? locales : [locale]) {
	const translated = readStrings(hearthFile(name), {});
	const hashes = readStrings(hashFile(name), {});
	const failure = translated.error ?? hashes.error;
	if (failure) {
		console.error(failure);
		process.exit(1);
	}
	translatedByLocale[name] = translated.value;
	const pending = pendingKeys(english.value, translated.value, hashes.value);
	if (!options.all || Object.keys(pending).length) pendingByLocale[name] = pending;
}

const count = Object.values(pendingByLocale).reduce(
	(sum, pending) => sum + Object.keys(pending).length,
	0
);
const scope = options.all ? `${Object.keys(pendingByLocale).length} locale(s)` : locale;

if (options.glossary) {
	const pending = Object.assign({}, ...Object.values(pendingByLocale));
	const terms = glossary(english.value, relatedKeys(english.value, pending), translatedByLocale);
	writeFileSync(options.glossary, `${JSON.stringify(terms, null, '\t')}\n`);
	console.error(`${Object.keys(terms).length} related string(s) written to ${options.glossary}`);
}

const output = options.all
	? `${JSON.stringify(pendingByLocale, null, '\t')}\n`
	: serialize(pendingByLocale[locale]);
if (options.out) {
	writeFileSync(options.out, output);
	console.error(`${count} key(s) for ${scope} written to ${options.out}`);
} else {
	process.stdout.write(output);
}
