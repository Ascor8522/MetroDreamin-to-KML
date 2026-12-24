import { loadSystemFromFirestore } from "./firestore.ts";

export const urlRegex = /^https:\/\/metrodreamin\.com\/(?:view|edit)\/((?:[a-zA-Z0-9=]|%3D){40,})$/;

export function isValidURL(url: string): boolean {
	return urlRegex.test(url);
}

export function extractMapId(url: string): string {
	const match = url.match(urlRegex);
	if(!match) throw new Error(`Invalid URL: ${url}`);
	return match[1];
}

export async function getData(mapId: string): Promise<MetroDreamin> {
	const systemId = decodeURIComponent(mapId);
	const response = await fetch(`https://metrodreamin.com/view/${encodeURIComponent(systemId)}`);
	if(!response.ok) throw new Error(`Invalid response: ${response.status} ${response.statusText}`);

	const html = await response.text();
	const script = html.match(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)
		?.find(tag => /\bid\s*=\s*(?:"__NEXT_DATA__"|'__NEXT_DATA__'|__NEXT_DATA__)(?:\s|>)/i.test(tag));
	const json = script?.match(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/i)?.[1];
	if(!json) throw new Error("MetroDreamin' page did not contain map data.");

	const data = JSON.parse(json) as MetroDreamin;
	const pageProps = data.props?.pageProps;
	if(!pageProps) throw new Error("MetroDreamin' page did not contain page data.");

	const map = pageProps.fullSystem?.map;
	if(map?.systemIsTrimmed || pageProps.systemDocData?.structure === "PARTITIONED") {
		pageProps.fullSystem = await loadSystemFromFirestore(
			systemId,
			pageProps.systemDocData,
			pageProps.fullSystem,
			mergePartitionMaps,
		);
	}

	return data;
}

/** Merges the map sections stored across the system's partition documents. */
export function mergePartitionMaps(partitions: Record<string, unknown>[]): Record<string, unknown> {
	const map: Record<string, unknown> = {
		stations: {},
		lines: {},
		interchanges: {},
		lineGroups: {},
	};

	for(const partition of partitions) {
		for(const [key, value] of Object.entries(partition)) {
			if(!isRecord(value)) continue;
			map[key] = { ...(isRecord(map[key]) ? map[key] : {}), ...value };
		}
	}

	const stations = isRecord(map.stations) ? map.stations : {};
	for(const section of ["lines", "interchanges"]) {
		const entities = isRecord(map[section]) ? map[section] : {};
		for(const entity of Object.values(entities)) {
			if(!isRecord(entity)) continue;
			entity.stationIds = Array.isArray(entity.stationIds)
				? entity.stationIds.filter(id => typeof id === "string" && id in stations)
				: [];
		}
	}

	return map;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export interface MetroDreamin {
	appGip: boolean;
	buildId: string;
	gssp: boolean;
	isFallback: boolean;
	page: string;
	props: Props;
	query: Query;
	scriptLoader: unknown[];
}

export interface Props {
	__N_SSP: boolean;
	pageProps: PageProps;
}

export interface PageProps {
	fullSystem: FullSystem;
	ownerDocData: OwnerDocData;
	systemDocData: SystemDocData;
	thumbnail: string;
}

export interface FullSystem {
	map: Map;
	meta: Meta;
	lastUpdated?: number;
}

export interface Map {
	caption: string;
	interchanges: Record<number, Interchange>;
	lineGroups?: Record<number, Record<string, unknown>>;
	lines?: Record<number, Line>;
	stations?: Record<number, Station>;
	systemIsTrimmed?: boolean;
	title: string;
}

export interface Interchange {
	id: `${number}`;
	stationIds: Station["id"][];
}

export interface Line {
	color: string;
	id: `${number}`;
	name: string;
	stationIds: Station["id"][];
	mode?: Mode;
	waypointOverrides?: string[];
}

export enum Mode {
	Bus = "BUS",
	Tram = "TRAM",
}

export interface Station {
	id: `${number}`;
	info?: Info;
	lat: number;
	lng: number;
	name?: string;
	isWaypoint?: boolean;
}

export interface Info {
	areaByUsage: AreaByUsage;
	buildingArea: number;
	densityScore: number;
	numNearbyBuildings: number;
	weightedLevel?: number;
}

export interface AreaByUsage {
	civic: number;
	commercial: number;
	hotel: number;
	industrial: number;
	"other/unknown": number;
	park: number;
	residential: number;
}

export interface Meta {
	nextInterchangeId: Interchange["id"];
	nextLineId: Line["id"];
	nextStationId: Station["id"];
	systemNumStr: string;
}

export interface OwnerDocData {
	creationDate: number;
	displayName: string;
	email: string;
	lastLogin: number;
	lightMode: boolean;
	lowPerformance: boolean;
	systemsCreated: number;
	userId: string;
}

export interface SystemDocData {
	ancestors: unknown[];
	avgDist: number;
	avgSpacing: number;
	caption: string;
	centroid: Centroid;
	creationDate: number;
	descendantsCount: number;
	directDescendantsCount: number;
	geohash: string;
	isPrivate: boolean;
	keywords: string[];
	lastUpdated: number;
	level: string;
	maxDist: number;
	meta: Meta;
	numInterchanges: number;
	numLines: number;
	numStations: number;
	numWaypoints: number;
	stars: number;
	structure?: string;
	systemId: string;
	systemNumStr: string;
	title: string;
	trackLength: number;
	userId: string;
}

export interface Centroid {
	lat: number;
	lng: number;
}

export interface Query {
	systemId: string;
}
