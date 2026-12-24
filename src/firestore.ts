import type { FullSystem, Map, Meta, SystemDocData } from "./metrodreamin.ts";

const FIREBASE_PROJECT_ID = "metrodreamin";
// This is the public client key from MetroDreamin's Firebase configuration;
// Firestore security rules, not this key, determine which documents are readable.
const FIREBASE_API_KEY = "AIzaSyBIMlulR8OTOoF-57DHty1NuXM0kqVoL5c";
const FIRESTORE_DOCUMENTS_URL = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;


/** Merges the map sections stored across the system's partition documents. */
export async function loadSystemFromFirestore(
	systemId: string,
	bootstrapDoc: SystemDocData,
	bootstrapFullSystem: FullSystem,
	reduce: (partitions: Record<string, unknown>[]) => Record<string, unknown>,
): Promise<FullSystem> {
	const systemPath = `systems/${systemId}`;
	const systemDocument = await getFirestoreDocument(systemPath);
	const system = decodeFirestoreFields(systemDocument.fields);
	const structure = system.structure ?? bootstrapDoc.structure;
	let map: Record<string, unknown>;

	if(structure === "PARTITIONED") {
		const partitions = await listFirestoreDocuments(`${systemPath}/partitions`);
		if(partitions.length === 0) throw new Error(`No Firestore partitions found for system ${systemId}`);

		map = reduce(partitions.map(document => decodeFirestoreFields(document.fields)));
	} else if(structure === "INDIVIDUAL" || structure === undefined) {
		const sections = ["lines", "stations", "interchanges", "lineGroups"];
		const loadedSections = await Promise.all(sections.map(async section => {
			const documents = await listFirestoreDocuments(`${systemPath}/${section}`);
			const entities: Record<string, Record<string, unknown>> = {};
			for(const document of documents) {
				const entity = decodeFirestoreFields(document.fields);
				const id = String(entity.id ?? document.name.split("/").at(-1));
				entities[id] = entity;
			}
			return [section, entities] as const;
		}));
		map = Object.fromEntries(loadedSections);
		map = reduce([map]);
	} else {
		throw new Error(`Unsupported MetroDreamin system structure: ${String(structure)}`);
	}

	return {
		map: {
			...map,
			title: typeof system.title === "string" ? system.title : bootstrapDoc.title,
			caption: typeof system.caption === "string" ? system.caption : bootstrapDoc.caption,
		} as unknown as Map,
		lastUpdated: typeof system.lastUpdated === "number" ? system.lastUpdated : bootstrapFullSystem.lastUpdated,
		meta: (isRecord(system.meta) ? system.meta : bootstrapFullSystem.meta) as Meta,
	};
}

export function decodeFirestoreValue(value: FirestoreValue): unknown {
	if("nullValue" in value) return null;
	if(typeof value.stringValue === "string") return value.stringValue;
	if(typeof value.integerValue === "string") return Number(value.integerValue);
	if(typeof value.doubleValue === "number" || typeof value.doubleValue === "string") return Number(value.doubleValue);
	if(typeof value.booleanValue === "boolean") return value.booleanValue;
	if(typeof value.timestampValue === "string") return value.timestampValue;
	if(typeof value.bytesValue === "string") return value.bytesValue;
	if(typeof value.referenceValue === "string") return value.referenceValue;
	if(value.mapValue) return decodeFirestoreFields(value.mapValue.fields);
	if(value.arrayValue) return (value.arrayValue.values ?? []).map(decodeFirestoreValue);
	if(value.geoPointValue) {
		return {
			latitude: value.geoPointValue.latitude,
			longitude: value.geoPointValue.longitude,
		};
	}

	return undefined;
}

function decodeFirestoreFields(fields: Record<string, FirestoreValue> = {}): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(fields).map(([key, value]) => [key, decodeFirestoreValue(value)]),
	);
}

async function getFirestoreDocument(path: string): Promise<FirestoreDocument> {
	return firestoreRequest<FirestoreDocument>(path);
}

async function listFirestoreDocuments(collectionPath: string): Promise<FirestoreDocument[]> {
	const documents: FirestoreDocument[] = [];
	let pageToken: string | undefined;

	do {
		const params: Record<string, string> = { pageSize: "1000" };
		if(pageToken) params.pageToken = pageToken;
		const page = await firestoreRequest<FirestoreListResponse>(collectionPath, params);
		documents.push(...(page.documents ?? []));
		pageToken = page.nextPageToken;
	} while(pageToken);

	return documents;
}

async function firestoreRequest<T>(path: string, params: Record<string, string> = {}): Promise<T> {
	const url = new URL(`${FIRESTORE_DOCUMENTS_URL}/${encodeFirestorePath(path)}`);
	url.searchParams.set("key", FIREBASE_API_KEY);
	for(const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

	const response = await fetch(url);
	const body = await response.text();
	if(!response.ok) {
		let detail = body;
		try {
			detail = JSON.parse(body).error?.message ?? body;
		} catch {
			// Keep the response text when the service didn't return JSON.
		}
		throw new Error(`Firestore request failed (${response.status}): ${detail}`);
	}

	return JSON.parse(body) as T;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function encodeFirestorePath(path: string): string {
	return path.split("/").map(encodeURIComponent).join("/");
}

export interface FirestoreValue {
	stringValue?: string;
	integerValue?: string;
	doubleValue?: number | string;
	booleanValue?: boolean;
	mapValue?: { fields?: Record<string, FirestoreValue>; };
	arrayValue?: { values?: FirestoreValue[]; };
	nullValue?: null | string;
	timestampValue?: string;
	bytesValue?: string;
	referenceValue?: string;
	geoPointValue?: { latitude?: number; longitude?: number; };
	[key: string]: unknown;
}

export interface FirestoreDocument {
	name: string;
	fields?: Record<string, FirestoreValue>;
}

export interface FirestoreListResponse {
	documents?: FirestoreDocument[];
	nextPageToken?: string;
}
