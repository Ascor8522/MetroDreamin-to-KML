import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeFirestoreValue } from "./firestore.ts";

describe("#decodeFirestoreValue", () => {

	it("should decode nested Firestore maps, arrays, and scalar values", () => {
		assert.deepEqual(decodeFirestoreValue({
			mapValue: {
				fields: {
					id: { stringValue: "42" },
					lat: { doubleValue: 43.2 },
					active: { booleanValue: true },
					stationIds: { arrayValue: { values: [{ stringValue: "1" }, { stringValue: "2" }] } },
					nothing: { nullValue: null },
				},
			},
		}), {
			id: "42",
			lat: 43.2,
			active: true,
			stationIds: ["1", "2"],
			nothing: null,
		});
	});

});
