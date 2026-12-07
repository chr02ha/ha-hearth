<script lang="ts">
	import type { CardEditorProps } from '../types';
	import type { FloorplanCard } from './descriptor';
	import FormRenderer from '../../edit/FormRenderer.svelte';
	import { EditorForm } from '../../edit/form.svelte';
	import { dumpYaml, parseYaml } from '../../yamlText';

	let { initial, onchange }: CardEditorProps<FloorplanCard> = $props();

	function readFloors(item: FloorplanCard | undefined) {
		const floors =
			item?.floors ??
			(item?.image ? [{ name: item.title, image: item.image, hotspots: item.hotspots }] : []);
		return dumpYaml(floors);
	}

	function writeFloors(raw: string | boolean) {
		const parsed = parseYaml(String(raw));
		if (parsed.issue || !Array.isArray(parsed.value)) return undefined;
		return parsed.value;
	}

	// svelte-ignore state_referenced_locally
	const form = new EditorForm(initial, [
		{ key: 'title', kind: 'text', label: 'hearth_title' },
		{
			key: 'floors',
			kind: 'code',
			label: 'hearth_card_image_label',
			language: 'yaml',
			expectMapping: false,
			required: true,
			placeholder: `- name: Parter\n  image: hearth-images/parter.png\n  hotspots:\n    - entity: light.hol\n      x: 50\n      y: 32`,
			read: readFloors,
			write: writeFloors,
			invalid: 'hearth_fix_marked_fields'
		}
	]);
</script>

<FormRenderer {form} {onchange} />
