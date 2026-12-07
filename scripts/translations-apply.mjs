import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import {
	applyTranslations,
	hashFile,
	hearthFile,
	homeLocales,
	isEnglishVariant,
	readStrings,
	serialize,
	writeHashes
} from './translations/lib.mjs';

/*
 * Merges a JSON object of key to translated text, usually a filled-in
 * translations-missing.mjs file, into a locale and records which English
 * text each translation was made from. Every entry must be a key English
 * has, with a non-empty value, the same {placeholders} and text that differs
 * from English; otherwise nothing is written. Pass --allow-identical when
 * some words really read the same in both languages. Variants of English
 * such as en-GB never need it.
 *
 * --all takes an object of locale to its translations, the shape
 * translations-missing.mjs --all writes, and writes nothing to any locale
 * when one entry of one locale is refused.
 *
 *   node scripts/translations-apply.mjs <locale> <file> [--allow-identical]
 *   node scripts/translations-apply.mjs --all <file> [--allow-identical]
 */

const { values: options, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		all: { type: 'boolean', default: false },
		'allow-identical': { type: 'boolean', default: false }
	}
});
const [locale, file] = options.all ? [undefined, ...positionals] : positionals;
const locales = homeLocales().filter((name) => name !== 'en');
if (!file || positionals.length > (options.all ? 1 : 2) || (locale && !locales.includes(locale))) {
	console.error(
		`Usage: translations-apply.mjs <locale> | --all <file> [--allow-identical]\nLocales: ${locales.join(', ')}`
	);
	process.exit(1);
}

/** @param {string | undefined} failure */
function stopOn(failure) {
	if (!failure) return;
	console.error(failure);
	process.exit(1);
}

const english = readStrings(hearthFile('en'));
const filled = readStrings(file);
stopOn(english.error ?? filled.error);

/** @type {Record<string, Record<string, unknown>>} */
const filledByLocale = locale
	? { [locale]: filled.value }
	: /** @type {Record<string, Record<string, unknown>>} */ (/** @type {unknown} */ (filled.value));
for (const [name, entries] of Object.entries(filledByLocale)) {
	if (!locales.includes(name)) stopOn(`${file}: ${name} is not a locale`);
	if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
		stopOn(`${file}: ${name} is not an object of key to translation`);
	}
}

const results = Object.entries(filledByLocale).map(([name, entries]) => {
	const translated = readStrings(hearthFile(name), {});
	const hashes = readStrings(hashFile(name), {});
	stopOn(translated.error ?? hashes.error);
	const allowIdentical = options['allow-identical'] || isEnglishVariant(name);
	const result = applyTranslations({
		english: english.value,
		translated: translated.value,
		hashes: hashes.value,
		filled: entries,
		allowIdentical
	});
	return { name, entries, allowIdentical, ...result };
});

const refused = results.filter((result) => result.errors.length);
if (refused.length) {
	for (const result of refused) {
		console.error(`${result.name}: ${result.errors.length} entry(s) refused:`);
		for (const error of result.errors) console.error(`  ${error}`);
		if (result.identical.length && !result.allowIdentical) {
			console.error(
				`  ${result.identical.length} value(s) are the same as English. Translate them, or rerun with --allow-identical if they are right.`
			);
		}
	}
	console.error('Nothing applied.');
	process.exit(1);
}

const englishKeys = Object.keys(english.value);
for (const result of results) {
	writeFileSync(hearthFile(result.name), serialize(result.translated));
	writeHashes(result.name, result.hashes);
	const done = englishKeys.filter((key) => Object.hasOwn(result.translated, key)).length;
	console.log(
		`Applied ${Object.keys(result.entries).length} key(s) to ${result.name}, ${result.identical.length} same as English; ${done}/${englishKeys.length} translated.`
	);
}
