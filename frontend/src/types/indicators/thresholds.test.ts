import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  IndicatorRollupResponse,
  IndicatorSummaryResponse,
} from "./indicators";
import {
  evaluateMetricTrafficLight,
  extractMetricNumericValue,
  formatRollupKpiValue,
  getWorstTrafficLight,
  groupSummaryByFacility,
  HEADLINE_METRIC_KEYS,
  INDICATOR_THRESHOLDS,
  sortFacilityIndicatorCards,
  TRAFFIC_LIGHT_SEVERITY,
} from "./thresholds";

describe("extractMetricNumericValue", () => {
  test("extracts primary numeric field for each metric shape", () => {
    assert.equal(
      extractMetricNumericValue("occupancy_current", {
        rate: 0.82,
        occupied: 41,
        total: 50,
      }),
      0.82,
    );
    assert.equal(
      extractMetricNumericValue("stockout_risk", {
        at_risk_count: 3,
        total_items: 40,
      }),
      3,
    );
    assert.equal(
      extractMetricNumericValue("hours_coverage", {
        hours_per_week: 168,
        hours_on_date: 24,
      }),
      168,
    );
    assert.equal(
      extractMetricNumericValue("los_median", {
        median_days_30d: null,
        weighted_mean_days_30d: 6.5,
      }),
      6.5,
    );
  });

  test("returns null for error payloads, null primary fields, or non-numeric values", () => {
    assert.equal(
      extractMetricNumericValue("occupancy_current", { error: "boom" }),
      null,
    );
    assert.equal(
      extractMetricNumericValue("occupancy_current", {
        rate: null,
        occupied: 0,
        total: 0,
      }),
      null,
    );
    assert.equal(extractMetricNumericValue("encounters_day", undefined), null);
    assert.equal(
      extractMetricNumericValue("token_noshow_rate", { rate: "not-a-number" }),
      null,
    );
    assert.equal(
      extractMetricNumericValue("occupancy_current", { rate: "" }),
      null,
    );
    assert.equal(
      extractMetricNumericValue("occupancy_current", { rate: "   " }),
      null,
    );
    assert.equal(
      extractMetricNumericValue("stockout_risk", { at_risk_count: [] }),
      null,
    );
    assert.equal(
      extractMetricNumericValue("hours_coverage", { hours_per_week: true }),
      null,
    );
  });

  test("prioritizes mean_hours_per_week over summed hours_per_week for hours_coverage rollups", () => {
    assert.equal(
      extractMetricNumericValue("hours_coverage", {
        hours_per_week: 320,
        mean_hours_per_week: 32,
      }),
      32,
    );
    assert.equal(
      evaluateMetricTrafficLight(
        "hours_coverage",
        {
          hours_per_week: 320,
          mean_hours_per_week: 32,
        },
        "ok",
      ),
      "yellow",
    );
  });

  test("treats empty string, whitespace, and empty array metric values as gray", () => {
    assert.equal(
      evaluateMetricTrafficLight("occupancy_current", { rate: "" }, "ok"),
      "gray",
    );
    assert.equal(
      evaluateMetricTrafficLight("occupancy_current", { rate: "   " }, "ok"),
      "gray",
    );
    assert.equal(
      evaluateMetricTrafficLight("stockout_risk", { at_risk_count: [] }, "ok"),
      "gray",
    );
  });
});

describe("evaluateMetricTrafficLight", () => {
  test("always returns gray for no_data, error payloads, or missing primary values", () => {
    assert.equal(
      evaluateMetricTrafficLight(
        "occupancy_current",
        { rate: 0.99, occupied: 99, total: 100 },
        "no_data",
      ),
      "gray",
    );
    assert.equal(
      evaluateMetricTrafficLight(
        "stockout_risk",
        { error: "Inventory timeout" },
        "partial",
      ),
      "gray",
    );
    assert.equal(
      evaluateMetricTrafficLight(
        "occupancy_current",
        { rate: null, occupied: 0, total: 0 },
        "ok",
      ),
      "gray",
    );
    assert.equal(
      evaluateMetricTrafficLight("hours_coverage", {}, "ok"),
      "gray",
    );
  });

  test("evaluates high-is-worse threshold boundaries accurately", () => {
    // occupancy_current: yellow >= 0.75, red >= 0.9
    assert.equal(
      evaluateMetricTrafficLight("occupancy_current", { rate: 0.74 }, "ok"),
      "green",
    );
    assert.equal(
      evaluateMetricTrafficLight("occupancy_current", { rate: 0.75 }, "ok"),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight("occupancy_current", { rate: 0.899 }, "ok"),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight("occupancy_current", { rate: 0.9 }, "ok"),
      "red",
    );

    // stockout_risk: yellow >= 1, red >= 3
    assert.equal(
      evaluateMetricTrafficLight("stockout_risk", { at_risk_count: 0 }, "ok"),
      "green",
    );
    assert.equal(
      evaluateMetricTrafficLight("stockout_risk", { at_risk_count: 1 }, "ok"),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight("stockout_risk", { at_risk_count: 2 }, "ok"),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight(
        "stockout_risk",
        { at_risk_count: 3 },
        "partial",
      ),
      "red",
    );

    // token_noshow_rate: yellow >= 0.15, red >= 0.25
    assert.equal(
      evaluateMetricTrafficLight("token_noshow_rate", { rate: 0.14 }, "ok"),
      "green",
    );
    assert.equal(
      evaluateMetricTrafficLight("token_noshow_rate", { rate: 0.15 }, "ok"),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight("token_noshow_rate", { rate: 0.25 }, "ok"),
      "red",
    );

    // los_median: yellow >= 7, red >= 10
    assert.equal(
      evaluateMetricTrafficLight("los_median", { median_days_30d: 6.9 }, "ok"),
      "green",
    );
    assert.equal(
      evaluateMetricTrafficLight("los_median", { median_days_30d: 7 }, "ok"),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight("los_median", { median_days_30d: 10 }, "ok"),
      "red",
    );

    // expiry_risk & resource_requests_open: yellow >= 1, red >= 5
    assert.equal(
      evaluateMetricTrafficLight("expiry_risk", { items_at_risk: 0 }, "ok"),
      "green",
    );
    assert.equal(
      evaluateMetricTrafficLight("expiry_risk", { items_at_risk: 4 }, "ok"),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight("expiry_risk", { items_at_risk: 5 }, "ok"),
      "red",
    );
    assert.equal(
      evaluateMetricTrafficLight("resource_requests_open", { total: 5 }, "ok"),
      "red",
    );
  });

  test("evaluates low-is-worse threshold boundaries accurately", () => {
    // hours_coverage: red < 24, yellow < 40, green >= 40
    assert.equal(
      evaluateMetricTrafficLight(
        "hours_coverage",
        { hours_per_week: 23.5 },
        "ok",
      ),
      "red",
    );
    assert.equal(
      evaluateMetricTrafficLight(
        "hours_coverage",
        { hours_per_week: 24 },
        "ok",
      ),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight(
        "hours_coverage",
        { hours_per_week: 39.9 },
        "partial",
      ),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight(
        "hours_coverage",
        { hours_per_week: 40 },
        "ok",
      ),
      "green",
    );

    // staff_active: red < 2, yellow < 5, green >= 5
    assert.equal(
      evaluateMetricTrafficLight("staff_active", { total: 1 }, "ok"),
      "red",
    );
    assert.equal(
      evaluateMetricTrafficLight("staff_active", { total: 2 }, "ok"),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight("staff_active", { total: 5 }, "ok"),
      "green",
    );

    // encounters_day: yellow < 1 (no red band), green >= 1
    assert.equal(
      evaluateMetricTrafficLight("encounters_day", { total: 0 }, "ok"),
      "yellow",
    );
    assert.equal(
      evaluateMetricTrafficLight("encounters_day", { total: 1 }, "ok"),
      "green",
    );
  });

  test("defines thresholds for all headline metrics", () => {
    for (const key of HEADLINE_METRIC_KEYS) {
      assert.ok(INDICATOR_THRESHOLDS[key]);
    }
  });
});

describe("getWorstTrafficLight", () => {
  test("rolls up statuses using severity priority red > yellow > green > gray", () => {
    assert.equal(getWorstTrafficLight([]), "gray");
    assert.equal(getWorstTrafficLight(["gray", "gray"]), "gray");
    assert.equal(getWorstTrafficLight(["gray", "green"]), "green");
    assert.equal(getWorstTrafficLight(["green", "yellow", "gray"]), "yellow");
    assert.equal(
      getWorstTrafficLight(["green", "yellow", "red", "gray"]),
      "red",
    );
    assert.equal(
      TRAFFIC_LIGHT_SEVERITY.red > TRAFFIC_LIGHT_SEVERITY.yellow,
      true,
    );
    assert.equal(
      TRAFFIC_LIGHT_SEVERITY.yellow > TRAFFIC_LIGHT_SEVERITY.green,
      true,
    );
    assert.equal(
      TRAFFIC_LIGHT_SEVERITY.green > TRAFFIC_LIGHT_SEVERITY.gray,
      true,
    );
  });
});

describe("groupSummaryByFacility & sortFacilityIndicatorCards", () => {
  const sampleSummary: IndicatorSummaryResponse = {
    as_of: "2026-12-08",
    count: 5,
    facilities_count: 4,
    facilities: [
      {
        facility: "fac-zero",
        facility_name: "Ambulatorio Sin Datos",
        geo_organization: "org-1",
        geo_organization_name: "ASIC Norte",
      },
      {
        facility: "fac-green",
        facility_name: "CDI Verde",
        geo_organization: "org-1",
        geo_organization_name: "ASIC Norte",
      },
      {
        facility: "fac-red-b",
        facility_name: "Hospital Zeta",
        geo_organization: "org-1",
        geo_organization_name: "ASIC Norte",
      },
      {
        facility: "fac-red-a",
        facility_name: "Hospital Alfa",
        geo_organization: "org-1",
        geo_organization_name: "ASIC Norte",
      },
    ],
    results: [
      {
        facility: "fac-green",
        facility_name: "CDI Verde",
        geo_organization: "org-1",
        geo_organization_name: "ASIC Norte",
        date: "2026-12-08",
        key: "occupancy_current",
        value: { rate: 0.4, occupied: 4, total: 10 },
        quality: "ok",
      },
      {
        facility: "fac-red-b",
        facility_name: "Hospital Zeta",
        geo_organization: "org-1",
        geo_organization_name: "ASIC Norte",
        date: "2026-12-07",
        key: "occupancy_current",
        value: { rate: 0.95, occupied: 19, total: 20 },
        quality: "ok",
      },
      {
        facility: "fac-red-b",
        facility_name: "Hospital Zeta",
        geo_organization: "org-1",
        geo_organization_name: "ASIC Norte",
        date: "2026-12-08",
        key: "stockout_risk",
        value: { at_risk_count: 0, total_items: 10 },
        quality: "ok",
      },
      {
        facility: "fac-red-a",
        facility_name: "Hospital Alfa",
        geo_organization: "org-1",
        geo_organization_name: "ASIC Norte",
        date: "2026-12-08",
        key: "stockout_risk",
        value: { at_risk_count: 4, total_items: 12 },
        quality: "ok",
      },
      {
        facility: "fac-green",
        facility_name: "CDI Verde",
        geo_organization: "org-1",
        geo_organization_name: "ASIC Norte",
        date: "2026-12-08",
        key: "stockout_risk",
        value: { at_risk_count: 10, total_items: 10 },
        quality: "no_data",
      },
    ],
  };

  test("preserves zero-snapshot facilities with gray status and sorts severity desc then name asc", () => {
    const grouped = groupSummaryByFacility(sampleSummary);
    assert.deepEqual(
      grouped.map((c) => [c.facility, c.worstStatus]),
      [
        ["fac-red-a", "red"],
        ["fac-red-b", "red"],
        ["fac-green", "green"],
        ["fac-zero", "gray"],
      ],
    );

    const zeroCard = grouped.find((c) => c.facility === "fac-zero");
    assert.ok(zeroCard);
    assert.equal(zeroCard.latestDate, null);
    assert.deepEqual(zeroCard.metrics, {});

    const redBCard = grouped.find((c) => c.facility === "fac-red-b");
    assert.equal(redBCard?.latestDate, "2026-12-08");
  });

  test("sorts alphabetically by name without mutating input array", () => {
    const bySeverity = groupSummaryByFacility(sampleSummary, "severity");
    const byName = sortFacilityIndicatorCards(bySeverity, "name");

    assert.deepEqual(
      byName.map((c) => c.facility_name),
      ["Ambulatorio Sin Datos", "CDI Verde", "Hospital Alfa", "Hospital Zeta"],
    );
    // Original array remains sorted by severity.
    assert.equal(bySeverity[0].facility, "fac-red-a");
  });

  test("scopes worstStatus strictly to provided headline keys when scopeKeys is supplied", () => {
    const summaryWithHiddenRed: IndicatorSummaryResponse = {
      as_of: "2026-12-08",
      count: 2,
      facilities_count: 1,
      facilities: [
        {
          facility: "fac-1",
          facility_name: "Hospital Uno",
          geo_organization: "org-1",
          geo_organization_name: "ASIC Norte",
        },
      ],
      results: [
        {
          facility: "fac-1",
          facility_name: "Hospital Uno",
          geo_organization: "org-1",
          geo_organization_name: "ASIC Norte",
          date: "2026-12-08",
          key: "occupancy_current",
          value: { rate: 0.4, occupied: 4, total: 10 },
          quality: "ok",
        },
        {
          facility: "fac-1",
          facility_name: "Hospital Uno",
          geo_organization: "org-1",
          geo_organization_name: "ASIC Norte",
          date: "2026-12-08",
          key: "staff_active",
          value: { total: 1 },
          quality: "ok",
        },
      ],
    };

    const scoped = groupSummaryByFacility(
      summaryWithHiddenRed,
      "severity",
      HEADLINE_METRIC_KEYS,
    );
    assert.equal(scoped[0].worstStatus, "green");
  });
});

describe("formatRollupKpiValue", () => {
  test("returns gray no-data instead of fake 0 when reporting_facilities is 0 even with quality partial", () => {
    const partialZeroReporting: IndicatorRollupResponse = {
      org: "org-1",
      org_name: "ASIC Norte",
      key: "stockout_risk",
      from: "2026-11-09",
      to: "2026-12-08",
      total_facilities: 4,
      points: [
        {
          date: "2026-12-08",
          value: {
            at_risk_count: 0,
            total_items: 0,
            numerator: 0,
            denominator: 0,
            rate: null,
          },
          quality: "partial",
          reporting_facilities: 0,
          no_data_facilities: 4,
        },
      ],
    };

    const formatted = formatRollupKpiValue(
      "stockout_risk",
      partialZeroReporting,
    );
    assert.deepEqual(formatted, {
      primary: null,
      secondary: null,
      status: "gray",
      reporting: 0,
      total: 4,
    });

    const partialZeroEncounters: IndicatorRollupResponse = {
      ...partialZeroReporting,
      key: "encounters_day",
      points: [
        {
          date: "2026-12-08",
          value: { imp: 0, amb: 0, emer: 0, other: 0, total: 0 },
          quality: "partial",
          reporting_facilities: 0,
          no_data_facilities: 4,
        },
      ],
    };

    assert.equal(
      formatRollupKpiValue("encounters_day", partialZeroEncounters).primary,
      null,
    );
    assert.equal(
      formatRollupKpiValue("encounters_day", partialZeroEncounters).status,
      "gray",
    );
  });

  test("formats valid rollup points accurately", () => {
    const rollup: IndicatorRollupResponse = {
      org: "org-1",
      org_name: "ASIC Norte",
      key: "occupancy_current",
      from: "2026-11-09",
      to: "2026-12-08",
      total_facilities: 3,
      points: [
        {
          date: "2026-12-08",
          value: {
            rate: 0.8,
            occupied: 40,
            total: 50,
            numerator: 40,
            denominator: 50,
          },
          quality: "ok",
          reporting_facilities: 3,
          no_data_facilities: 0,
        },
      ],
    };

    assert.deepEqual(formatRollupKpiValue("occupancy_current", rollup), {
      primary: "80%",
      secondary: "40/50",
      status: "yellow",
      reporting: 3,
      total: 3,
    });
  });
});
