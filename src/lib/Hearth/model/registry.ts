import type { CardDefinition, CardGroup, WidgetDefinition } from './types';
import type { OverviewCard, RailWidget } from '../types';
import { cameraCard } from './cards/camera';
import { chartCard } from './cards/chart';
import { climateCard } from './cards/climate';
import { conditionalMediaCard } from './cards/conditional_media';
import { daysSinceCard } from './cards/days_since';
import { entitiesCard } from './cards/entities';
import { gaugeCard } from './cards/gauge';
import { headerCard } from './cards/header';
import { iframeCard } from './cards/iframe';
import { imageCard } from './cards/image';
import { floorplanCard } from './cards/floorplan';
import { mediaCard } from './cards/media';
import { scenesCard } from './cards/scenes';
import { temperatureCard } from './cards/temperature';
import { templateCard } from './cards/template';
import { todoCard } from './cards/todo';
import { vacuumCard } from './cards/vacuum';
export const CARD_DEFINITIONS = [
	cameraCard,
	chartCard,
	climateCard,
	conditionalMediaCard,
	daysSinceCard,
	entitiesCard,
	gaugeCard,
	headerCard,
	iframeCard,
	imageCard,
	floorplanCard,
	mediaCard,
	scenesCard,
	temperatureCard,
	templateCard,
	todoCard,
	vacuumCard
] as const;
import { calendarWidget } from './widgets/calendar';
import { chartWidget } from './widgets/chart';
import { iframeWidget } from './widgets/iframe';
import { notificationsWidget } from './widgets/notifications';
import { templateWidget } from './widgets/template';
import { timerWidget } from './widgets/timer';
import { clockWidget } from './widgets/clock';
import { energyWidget } from './widgets/energy';
import { entityWidget } from './widgets/entity';
import { labelWidget } from './widgets/label';
import { navWidget } from './widgets/nav';
import { progressWidget } from './widgets/progress';
import { searchWidget } from './widgets/search';
import { spacerWidget } from './widgets/spacer';
import { statusWidget } from './widgets/status';
import { weatherWidget } from './widgets/weather';
export const WIDGET_DEFINITIONS = [
	calendarWidget,
	chartWidget,
	iframeWidget,
	notificationsWidget,
	templateWidget,
	timerWidget,
	clockWidget,
	energyWidget,
	entityWidget,
	labelWidget,
	navWidget,
	progressWidget,
	searchWidget,
	spacerWidget,
	statusWidget,
	weatherWidget
] as const;

/** The add-card gallery's headings, in order. */
export const CARD_GROUPS: { id: CardGroup; label: string }[] = [
	{ id: 'devices', label: 'hearth_card_group_devices' },
	{ id: 'information', label: 'hearth_card_group_information' },
	{ id: 'media', label: 'hearth_card_group_media' }
];

export function cardDefinition(type: string): CardDefinition<any> | undefined {
	return CARD_DEFINITIONS.find((item) => item.type === type);
}
export function widgetDefinition(type: string): WidgetDefinition<any> | undefined {
	return WIDGET_DEFINITIONS.find((item) => item.type === type);
}

type MissingCard = Exclude<OverviewCard['type'], (typeof CARD_DEFINITIONS)[number]['type']>;
type MissingWidget = Exclude<RailWidget['type'], (typeof WIDGET_DEFINITIONS)[number]['type']>;
const complete: [MissingCard | MissingWidget] extends [never] ? true : never = true;
void complete;
