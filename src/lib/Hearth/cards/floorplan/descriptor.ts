import type { CardDescriptor } from '../types';
import Card from './Card.svelte';
import { floorplanCard as definition, type FloorplanCard } from '../../model/cards/floorplan';
export type { FloorplanCard } from '../../model/cards/floorplan';

export const floorplanCard: CardDescriptor<FloorplanCard> = {
	...definition,
	component: Card,
	editor: () => import('./Editor.svelte')
};
