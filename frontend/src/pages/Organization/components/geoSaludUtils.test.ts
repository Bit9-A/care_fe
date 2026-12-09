import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { FacilityListRead } from "@/types/facility/facility";
import { TRAFFIC_LIGHT_META } from "@/types/indicators/thresholds";

import {
  categorizeFacilityType,
  enrichFacilityForGeoSalud,
  getMarkerVisualMeta,
  parseFacilityCoordinates,
} from "./geoSaludUtils";

function makeFacility(
  overrides: Partial<FacilityListRead> = {},
): FacilityListRead {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    name: "Hospital Central",
    facility_type: "Hospital Tipo IV",
    address: "Av. Principal",
    latitude: "7.7669",
    longitude: "-72.2250",
    features: [],
    specialties: [],
    ...overrides,
  } as FacilityListRead;
}

describe("getMarkerVisualMeta", () => {
  const hospitalItem = enrichFacilityForGeoSalud(makeFacility());

  test("returns category styling in category mode regardless of traffic light status", () => {
    const visual = getMarkerVisualMeta(hospitalItem, "category", "red");
    assert.deepEqual(visual, {
      bgClass: hospitalItem.category.bgClass,
      pinRingClass: hospitalItem.category.pinRingClass,
      labelKey: hospitalItem.category.labelKey,
    });
  });

  test("returns traffic light styling in metrics mode for every status", () => {
    for (const status of ["red", "yellow", "green", "gray"] as const) {
      const visual = getMarkerVisualMeta(hospitalItem, "metrics", status);
      const expected = TRAFFIC_LIGHT_META[status];
      assert.deepEqual(visual, {
        bgClass: expected.bgClass,
        pinRingClass: expected.pinRingClass,
        labelKey: expected.labelKey,
      });
    }
  });

  test("falls back to gray traffic light metadata when status is undefined in metrics mode", () => {
    const visual = getMarkerVisualMeta(hospitalItem, "metrics", undefined);
    assert.deepEqual(visual, {
      bgClass: TRAFFIC_LIGHT_META.gray.bgClass,
      pinRingClass: TRAFFIC_LIGHT_META.gray.pinRingClass,
      labelKey: TRAFFIC_LIGHT_META.gray.labelKey,
    });
  });
});

describe("categorizeFacilityType & parseFacilityCoordinates", () => {
  test("categorizes common Venezuelan facility types", () => {
    assert.equal(categorizeFacilityType("Hospital General").id, "hospital");
    assert.equal(categorizeFacilityType("CDI El Valle").id, "integral_care");
    assert.equal(categorizeFacilityType("Ambulatorio Urbano").id, "ambulatory");
  });

  test("rejects missing, invalid, or zero-zero coordinates", () => {
    assert.equal(parseFacilityCoordinates("0", "0"), null);
    assert.equal(parseFacilityCoordinates("", "-72.2"), null);
    assert.equal(parseFacilityCoordinates("95", "-72.2"), null);
    assert.deepEqual(parseFacilityCoordinates("7.7669", "-72.225"), {
      lat: 7.7669,
      lng: -72.225,
    });
  });
});
