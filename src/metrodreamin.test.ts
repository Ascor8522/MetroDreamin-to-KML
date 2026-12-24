import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractMapId, isValidURL, mergePartitionMaps } from "./metrodreamin.ts";

describe("#isValidURL", () => {

	it("should accept valid \"view\" URLs", () => {
		assert.ok(isValidURL("https://metrodreamin.com/view/Zm1JMWl2emt6c2VFU1ZicnhLRTJ2WEVvQ3R4MXwy"));
	});

	it("should accept valid \"edit\" URLs", () => {
		assert.ok(isValidURL("https://metrodreamin.com/edit/Zm1JMWl2emt6c2VFU1ZicnhLRTJ2WEVvQ3R4MXwy"));
	});

	it("should reject invalid URLs", () => {
		assert.equal(isValidURL("https://metrodreamin.com/"), false);
	});

});

describe("#extractMapId", () => {

	it("should extract the map ID from a valid URL", () => {
		assert.equal(extractMapId("https://metrodreamin.com/view/Zm1JMWl2emt6c2VFU1ZicnhLRTJ2WEVvQ3R4MXwy"), "Zm1JMWl2emt6c2VFU1ZicnhLRTJ2WEVvQ3R4MXwy");
	});

	it("should throw an error for an invalid URL", () => {
		assert.throws(() => extractMapId("https://metrodreamin.com/"));
	});

});

describe("#mergePartitionMaps", () => {

	it("should merge entity maps and remove references to missing stations", () => {
		const map = mergePartitionMaps([
			{
				stations: { "1": { id: "1", lat: 43, lng: -79 } },
				lines: { "10": { id: "10", stationIds: ["1", "2"] } },
			},
			{
				stations: { "2": { id: "2", lat: 44, lng: -78 } },
				lines: { "11": { id: "11", stationIds: ["2"] } },
				interchanges: { "7": { id: "7", stationIds: ["1", "missing"] } },
			},
		]);

		assert.deepEqual(map.stations, {
			"1": { id: "1", lat: 43, lng: -79 },
			"2": { id: "2", lat: 44, lng: -78 },
		});
		assert.deepEqual(map.lines, {
			"10": { id: "10", stationIds: ["1", "2"] },
			"11": { id: "11", stationIds: ["2"] },
		});
		assert.deepEqual(map.interchanges, {
			"7": { id: "7", stationIds: ["1"] },
		});
	});

});
