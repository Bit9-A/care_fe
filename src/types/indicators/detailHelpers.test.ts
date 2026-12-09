import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatCompactDecimal,
  getLatestSummaryDate,
  getStaffBucketLabelKey,
  indexSummaryByMetricKey,
  INDICATOR_GROUPS,
  isTrendMetricKey,
  METRIC_LABEL_KEYS,
  parseIndicatorDetailEntry,
  TREND_METRIC_KEYS,
} from "./detailHelpers";
import {
  IndicatorSummaryItem,
  METRIC_KEYS,
  MetricKey,
  MetricQuality,
} from "./indicators";

function makeEntry(
  key: MetricKey,
  value: Record<string, unknown>,
  quality: MetricQuality = "ok",
  date = "2026-06-15",
): IndicatorSummaryItem {
  return {
    facility: "fac-1",
    facility_name: "Hospital Central",
    geo_organization: "org-1",
    geo_organization_name: "ASIC Norte",
    date,
    key,
    value,
    quality,
  };
}

describe("INDICATOR_GROUPS and metric metadata", () => {
  test("groups partition all 11 METRIC_KEYS without duplicates", () => {
    const groupedKeys = INDICATOR_GROUPS.flatMap((group) => group.keys);
    assert.equal(groupedKeys.length, METRIC_KEYS.length);
    assert.equal(new Set(groupedKeys).size, METRIC_KEYS.length);
    for (const key of METRIC_KEYS) {
      assert.ok(groupedKeys.includes(key), `Missing metric key: ${key}`);
      assert.ok(
        METRIC_LABEL_KEYS[key].startsWith("indicator_metric_"),
        `Missing label key for ${key}`,
      );
    }

    assert.deepEqual(
      INDICATOR_GROUPS.map((g) => g.id),
      ["capacity", "clinical", "operations"],
    );
    assert.deepEqual(
      INDICATOR_GROUPS.map((g) => g.labelKey),
      [
        "indicator_group_capacity",
        "indicator_group_clinical",
        "indicator_group_operations",
      ],
    );
    assert.deepEqual(INDICATOR_GROUPS[1].keys, [
      "encounters_day",
      "token_noshow_rate",
      "encounters_top_dx",
    ]);
  });

  test("TREND_METRIC_KEYS includes all numeric metrics and excludes encounters_top_dx", () => {
    assert.equal(TREND_METRIC_KEYS.length, 10);
    assert.equal(isTrendMetricKey("encounters_top_dx"), false);
    for (const key of METRIC_KEYS) {
      if (key !== "encounters_top_dx") {
        assert.equal(isTrendMetricKey(key), true);
        assert.ok(TREND_METRIC_KEYS.includes(key));
      }
    }
  });

  test("getStaffBucketLabelKey resolves known buckets case-insensitively", () => {
    assert.equal(
      getStaffBucketLabelKey("doctor"),
      "indicator_staff_bucket_doctor",
    );
    assert.equal(
      getStaffBucketLabelKey("  NURSE "),
      "indicator_staff_bucket_nurse",
    );
    assert.equal(
      getStaffBucketLabelKey("pharmacist"),
      "indicator_staff_bucket_pharmacist",
    );
    assert.equal(getStaffBucketLabelKey("unknown_custom_role"), null);
  });

  test("formatCompactDecimal formats integers and single-decimal floats", () => {
    assert.equal(formatCompactDecimal(4), "4");
    assert.equal(formatCompactDecimal(4.56), "4.6");
    assert.equal(formatCompactDecimal(4.0), "4");
    assert.equal(formatCompactDecimal(0), "0");
  });

  test("indexSummaryByMetricKey and getLatestSummaryDate handle empty and populated results", () => {
    assert.deepEqual(indexSummaryByMetricKey(undefined), {});
    assert.equal(getLatestSummaryDate(undefined), null);
    assert.equal(getLatestSummaryDate([]), null);

    const results = [
      makeEntry("occupancy_current", { rate: 0.5 }, "ok", "2026-06-10"),
      makeEntry("staff_active", { total: 12 }, "ok", "2026-06-15"),
      makeEntry("encounters_day", { total: 20 }, "ok", "2026-06-12"),
    ];
    const indexed = indexSummaryByMetricKey(results);
    assert.equal(indexed.occupancy_current?.date, "2026-06-10");
    assert.equal(indexed.staff_active?.date, "2026-06-15");
    assert.equal(indexed.expiry_risk, undefined);
    assert.equal(getLatestSummaryDate(results), "2026-06-15");
  });
});

describe("parseIndicatorDetailEntry — all 11 metrics with valid payloads", () => {
  test("parses occupancy_current", () => {
    const parsed = parseIndicatorDetailEntry(
      "occupancy_current",
      makeEntry("occupancy_current", { rate: 0.92, occupied: 46, total: 50 }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "red");
    assert.equal(parsed.isPartial, false);
    assert.deepEqual(parsed.details, { rate: 0.92, occupied: 46, total: 50 });
  });

  test("parses occupancy_daily", () => {
    const parsed = parseIndicatorDetailEntry(
      "occupancy_daily",
      makeEntry("occupancy_daily", {
        rate: 0.78,
        mean_occupied: 39.2,
        total_beds: 50,
        numerator: 39.2,
        denominator: 50,
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "yellow");
    assert.deepEqual(parsed.details, {
      rate: 0.78,
      meanOccupied: 39.2,
      totalBeds: 50,
    });
  });

  test("parses los_median with 30d and 90d values", () => {
    const parsed = parseIndicatorDetailEntry(
      "los_median",
      makeEntry("los_median", {
        median_days_30d: 5.4,
        median_days_90d: 6.1,
        sample_size_30d: 42,
        sample_size_90d: 118,
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "green");
    assert.deepEqual(parsed.details, {
      primaryDays: 5.4,
      primaryWindow: "30d",
      medianDays30d: 5.4,
      medianDays90d: 6.1,
      sampleSize30d: 42,
      sampleSize90d: 118,
    });
  });

  test("parses los_median falling back to 90d when 30d is null", () => {
    const parsed = parseIndicatorDetailEntry(
      "los_median",
      makeEntry("los_median", {
        median_days_30d: null,
        median_days_90d: 11.2,
        sample_size_30d: 0,
        sample_size_90d: 15,
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "red");
    assert.equal(parsed.details.primaryDays, 11.2);
    assert.equal(parsed.details.primaryWindow, "90d");
    assert.equal(parsed.details.medianDays30d, null);
    assert.equal(parsed.details.medianDays90d, 11.2);
  });

  test("parses hours_coverage for 24/7 and standard schedules", () => {
    const full24 = parseIndicatorDetailEntry(
      "hours_coverage",
      makeEntry("hours_coverage", {
        hours_per_week: 168,
        is_24_hours: true,
        days_open: 7,
        days_closed: 0,
        hours_on_date: 24,
      }),
    );
    assert.equal(full24.hasData, true);
    assert.equal(full24.status, "green");
    assert.deepEqual(full24.details, {
      hoursPerWeek: 168,
      is24Hours: true,
      daysOpen: 7,
      daysClosed: 0,
      hoursOnDate: 24,
    });

    const partialHours = parseIndicatorDetailEntry(
      "hours_coverage",
      makeEntry("hours_coverage", {
        hours_per_week: 30,
        is_24_hours: false,
        days_open: 5,
        days_closed: 2,
        hours_on_date: 6,
      }),
    );
    assert.equal(partialHours.hasData, true);
    assert.equal(partialHours.status, "yellow");
    assert.equal(partialHours.details.is24Hours, false);
    assert.equal(partialHours.details.hoursPerWeek, 30);
  });

  test("parses encounters_day", () => {
    const parsed = parseIndicatorDetailEntry(
      "encounters_day",
      makeEntry("encounters_day", {
        total: 45,
        imp: 10,
        amb: 25,
        emer: 8,
        other: 2,
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "green");
    assert.deepEqual(parsed.details, {
      total: 45,
      imp: 10,
      amb: 25,
      emer: 8,
      other: 2,
    });
  });

  test("parses encounters_top_dx and caps topCodes at 5 valid items", () => {
    const parsed = parseIndicatorDetailEntry(
      "encounters_top_dx",
      makeEntry("encounters_top_dx", {
        window_days: 30,
        total: 120,
        top_codes: [
          {
            code: "J06.9",
            display: "Acute upper respiratory infection",
            count: 30,
          },
          { code: "I10", display: "Essential hypertension", count: 25 },
          { code: "", display: "", count: 10 }, // invalid: no code or display
          { code: "E11", display: "Type 2 diabetes", count: 20 },
          { code: "A09", display: "Gastroenteritis", count: 15 },
          { code: "N39.0", display: "Urinary tract infection", count: 12 },
          { code: "M54.5", display: "Low back pain", count: 8 },
        ],
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "green");
    assert.equal(parsed.details.total, 120);
    assert.equal(parsed.details.windowDays, 30);
    assert.equal(parsed.details.topCodes.length, 5);
    assert.equal(parsed.details.topCodes[0].code, "J06.9");
    assert.equal(parsed.details.topCodes[4].code, "N39.0");
  });

  test("parses token_noshow_rate", () => {
    const parsed = parseIndicatorDetailEntry(
      "token_noshow_rate",
      makeEntry("token_noshow_rate", {
        rate: 0.28,
        numerator: 14,
        denominator: 50,
        noshow: 14,
        cancelled: 6,
        window_days: 30,
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "red");
    assert.deepEqual(parsed.details, {
      rate: 0.28,
      noshow: 14,
      cancelled: 6,
      denominator: 50,
      windowDays: 30,
    });
  });

  test("parses stockout_risk preferring at_risk_by_rotation_level over total inventory by_rotation_level", () => {
    const parsed = parseIndicatorDetailEntry(
      "stockout_risk",
      makeEntry("stockout_risk", {
        horizon_days: 14,
        at_risk_count: 4,
        total_items: 80,
        rate: 0.05,
        by_rotation_level: { high: 30, medium: 25, low: 25 },
        at_risk_by_rotation_level: { HIGH: 2, medium: 1, low: 1, no_data: 0 },
        truncated: true,
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "red");
    assert.equal(parsed.isPartial, true);
    assert.deepEqual(parsed.details, {
      atRiskCount: 4,
      totalItems: 80,
      rate: 0.05,
      horizonDays: 14,
      byRotationLevel: { high: 2, medium: 1, low: 1 },
      truncated: true,
    });
  });

  test("parses stockout_risk with at_risk_count=0 keeping zero at_risk_by_rotation_level instead of total inventory", () => {
    const parsed = parseIndicatorDetailEntry(
      "stockout_risk",
      makeEntry("stockout_risk", {
        horizon_days: 14,
        at_risk_count: 0,
        total_items: 80,
        rate: 0,
        by_rotation_level: { high: 30, medium: 25, low: 25 },
        at_risk_by_rotation_level: { high: 0, medium: 0, low: 0, no_data: 0 },
        truncated: false,
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "green");
    assert.deepEqual(parsed.details.byRotationLevel, {
      high: 0,
      medium: 0,
      low: 0,
    });
  });

  test("parses stockout_risk with quality=partial and falls back to by_rotation_level only when at_risk_by_rotation_level is absent", () => {
    const parsed = parseIndicatorDetailEntry(
      "stockout_risk",
      makeEntry(
        "stockout_risk",
        {
          at_risk_count: 1,
          total_items: 20,
          by_rotation_level: { high: 1 },
          truncated: false,
        },
        "partial",
      ),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "yellow");
    assert.equal(parsed.isPartial, true);
    assert.equal(parsed.details.truncated, true);
    assert.equal(parsed.details.byRotationLevel.high, 1);
  });

  test("parses expiry_risk with valid data and truncated flag", () => {
    const parsed = parseIndicatorDetailEntry(
      "expiry_risk",
      makeEntry("expiry_risk", {
        expiry_risk_units: 140,
        items_at_risk: 6,
        total_items: 95,
        truncated: true,
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "red");
    assert.equal(parsed.isPartial, true);
    assert.deepEqual(parsed.details, {
      expiryRiskUnits: 140,
      itemsAtRisk: 6,
      totalItems: 95,
      truncated: true,
    });
  });

  test("parses resource_requests_open with top categories sorted descending", () => {
    const parsed = parseIndicatorDetailEntry(
      "resource_requests_open",
      makeEntry("resource_requests_open", {
        total: 7,
        emergency: 2,
        pending: 3,
        approved_unassigned: 2,
        by_category: {
          OXYGEN: 3,
          BLOOD: 1,
          AMBULANCE: 3,
          EMPTY: 0,
        },
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "red");
    assert.deepEqual(parsed.details, {
      total: 7,
      emergency: 2,
      pending: 3,
      approvedUnassigned: 2,
      topCategories: [
        { category: "AMBULANCE", count: 3 },
        { category: "OXYGEN", count: 3 },
        { category: "BLOOD", count: 1 },
      ],
    });
  });

  test("parses staff_active in canonical bucket order and filters zero buckets", () => {
    const parsed = parseIndicatorDetailEntry(
      "staff_active",
      makeEntry("staff_active", {
        total: 18,
        by_bucket: {
          nurse: 8,
          doctor: 5,
          volunteer: 0,
          pharmacist: 2,
          specialist: 3,
        },
      }),
    );
    assert.equal(parsed.hasData, true);
    assert.equal(parsed.status, "green");
    assert.deepEqual(parsed.details, {
      total: 18,
      byBucket: [
        { bucket: "doctor", count: 5 },
        { bucket: "nurse", count: 8 },
        { bucket: "pharmacist", count: 2 },
        { bucket: "specialist", count: 3 },
      ],
    });
  });
});

describe("parseIndicatorDetailEntry — null, no_data, error, and malformed payloads", () => {
  test("returns hasData=false and status=gray for undefined entries across all 11 metrics", () => {
    for (const key of METRIC_KEYS) {
      const parsed = parseIndicatorDetailEntry(key, undefined);
      assert.equal(parsed.hasData, false, `Expected noData for ${key}`);
      assert.equal(parsed.status, "gray", `Expected gray for ${key}`);
      assert.equal(parsed.details, null, `Expected null details for ${key}`);
    }
  });

  test("returns hasData=false and status=gray for no_data quality even if numeric fields exist", () => {
    for (const key of METRIC_KEYS) {
      const parsed = parseIndicatorDetailEntry(
        key,
        makeEntry(
          key,
          {
            rate: 0.5,
            total: 10,
            at_risk_count: 2,
            items_at_risk: 2,
            expiry_risk_units: 10,
            hours_per_week: 40,
            median_days_30d: 4,
          },
          "no_data",
        ),
      );
      assert.equal(parsed.hasData, false, `Expected noData for ${key}`);
      assert.equal(parsed.status, "gray", `Expected gray for ${key}`);
      assert.equal(parsed.details, null);
    }
  });

  test("returns hasData=false and status=gray for error payloads across all 11 metrics", () => {
    for (const key of METRIC_KEYS) {
      const parsed = parseIndicatorDetailEntry(
        key,
        makeEntry(key, { error: "upstream query failed" }, "ok"),
      );
      assert.equal(parsed.hasData, false, `Expected noData for ${key}`);
      assert.equal(parsed.status, "gray", `Expected gray for ${key}`);
      assert.equal(parsed.details, null);
    }
  });

  test("returns hasData=false and status=gray for empty or non-finite malformed values (never fakes zeros)", () => {
    for (const key of METRIC_KEYS) {
      const emptyParsed = parseIndicatorDetailEntry(key, makeEntry(key, {}));
      assert.equal(
        emptyParsed.hasData,
        false,
        `Empty payload failed for ${key}`,
      );
      assert.equal(emptyParsed.status, "gray");
      assert.equal(emptyParsed.details, null);
    }

    assert.equal(
      parseIndicatorDetailEntry(
        "occupancy_current",
        makeEntry("occupancy_current", { rate: Number.NaN }),
      ).hasData,
      false,
    );
    assert.equal(
      parseIndicatorDetailEntry(
        "occupancy_daily",
        makeEntry("occupancy_daily", { rate: Number.POSITIVE_INFINITY }),
      ).hasData,
      false,
    );
    assert.equal(
      parseIndicatorDetailEntry(
        "token_noshow_rate",
        makeEntry("token_noshow_rate", { rate: "   " }),
      ).hasData,
      false,
    );
    assert.equal(
      parseIndicatorDetailEntry(
        "encounters_day",
        makeEntry("encounters_day", { total: "not-a-number" }),
      ).hasData,
      false,
    );
    assert.equal(
      parseIndicatorDetailEntry(
        "expiry_risk",
        makeEntry("expiry_risk", {
          expiry_risk_units: null,
          items_at_risk: null,
          total_items: 0,
        }),
      ).hasData,
      false,
    );
    const expiryMissingItems = parseIndicatorDetailEntry(
      "expiry_risk",
      makeEntry("expiry_risk", {
        expiry_risk_units: 25,
        items_at_risk: null,
        total_items: 50,
      }),
    );
    assert.equal(expiryMissingItems.hasData, false);
    assert.equal(expiryMissingItems.status, "gray");
    assert.equal(expiryMissingItems.details, null);
    assert.equal(
      parseIndicatorDetailEntry(
        "los_median",
        makeEntry("los_median", {
          median_days_30d: null,
          median_days_90d: null,
          sample_size_30d: 0,
        }),
      ).hasData,
      false,
    );
  });

  test("accepts finite zero values when legitimately reported", () => {
    const zeroEncounters = parseIndicatorDetailEntry(
      "encounters_day",
      makeEntry("encounters_day", {
        total: 0,
        imp: 0,
        amb: 0,
        emer: 0,
        other: 0,
      }),
    );
    assert.equal(zeroEncounters.hasData, true);
    assert.equal(zeroEncounters.status, "yellow");
    assert.equal(zeroEncounters.details.total, 0);

    const zeroStockout = parseIndicatorDetailEntry(
      "stockout_risk",
      makeEntry("stockout_risk", { at_risk_count: 0, total_items: 50 }),
    );
    assert.equal(zeroStockout.hasData, true);
    assert.equal(zeroStockout.status, "green");
    assert.equal(zeroStockout.details.atRiskCount, 0);
  });
});
