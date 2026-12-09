import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { deriveAsicScope } from "./asicScope";

/**
 * Only the fields `deriveAsicScope` reads from the route organization object
 * (`OrganizationReadSpec` shape). Built literally so the tests never depend on
 * network payloads. Names mirror the seeded hierarchy: Venezuela level 0,
 * Táchira level 1, ASIC level 2.
 */
const routeOrg = (overrides: {
  id: string;
  level_cache: number;
  parent?: { id: string };
}) => overrides;

describe("deriveAsicScope", () => {
  test("state-level org (level 1) is its own ASIC parent", () => {
    const scope = deriveAsicScope(
      routeOrg({ id: "tachira", level_cache: 1 }),
      "tachira",
      "asic-a",
    );
    assert.equal(scope.asicParentId, "tachira");
    // A selection widens the scope to the parent; here parent === route org.
    assert.equal(scope.organization, "tachira");
  });

  test("ASIC-level org (level 2) derives its parent as the ASIC parent", () => {
    const scope = deriveAsicScope(
      routeOrg({ id: "asic-a", level_cache: 2, parent: { id: "tachira" } }),
      "asic-a",
      "asic-b",
    );
    assert.equal(scope.asicParentId, "tachira");
    // The trap: staying on organization=asic-a with asics=asic-b is always
    // empty, so the scope must move to the shared parent.
    assert.equal(scope.organization, "tachira");
  });

  test("country level (0) has no ASIC control even with children", () => {
    // Venezuela is level 0 and has children (Táchira). Deriving by
    // has_children wrongly offered Táchira as if it were an ASIC; only the
    // level number identifies the ASIC layer.
    const scope = deriveAsicScope(
      routeOrg({ id: "venezuela", level_cache: 0 }),
      "venezuela",
      "some-asic",
    );
    assert.equal(scope.asicParentId, undefined);
    assert.equal(scope.organization, "venezuela");
    // A stale `asics` must never leave the country-level page scope.
    assert.equal(scope.asics, undefined);
  });

  test("levels deeper than the ASIC layer (3+) have no control", () => {
    const scope = deriveAsicScope(
      routeOrg({ id: "micro-red", level_cache: 3, parent: { id: "asic-a" } }),
      "micro-red",
      "asic-a",
    );
    assert.equal(scope.asicParentId, undefined);
    assert.equal(scope.organization, "micro-red");
    assert.equal(scope.asics, undefined);
  });

  test("level 2 org without a parent yields no control", () => {
    const scope = deriveAsicScope(
      routeOrg({ id: "orphan-asic", level_cache: 2 }),
      "orphan-asic",
      "asic-b",
    );
    assert.equal(scope.asicParentId, undefined);
    assert.equal(scope.organization, "orphan-asic");
    assert.equal(scope.asics, undefined);
  });

  test("without a selection the scope stays on the route org", () => {
    const scope = deriveAsicScope(
      routeOrg({ id: "asic-a", level_cache: 2, parent: { id: "tachira" } }),
      "asic-a",
      undefined,
    );
    assert.equal(scope.asicParentId, "tachira");
    assert.equal(scope.organization, "asic-a");
    assert.equal(scope.asics, undefined);
  });

  test("selection is forwarded only when a parent exists", () => {
    const withParent = deriveAsicScope(
      routeOrg({ id: "asic-a", level_cache: 2, parent: { id: "tachira" } }),
      "asic-a",
      "asic-a,asic-b",
    );
    assert.equal(withParent.asics, "asic-a,asic-b");

    const country = deriveAsicScope(
      routeOrg({ id: "venezuela", level_cache: 0 }),
      "venezuela",
      "asic-a",
    );
    assert.equal(country.asics, undefined);
  });

  test("loading route org (undefined) keeps today's request intact", () => {
    const scope = deriveAsicScope(undefined, "asic-a", undefined);
    assert.equal(scope.asicParentId, undefined);
    assert.equal(scope.organization, "asic-a");
    assert.equal(scope.asics, undefined);
  });

  test("empty asics string behaves like no selection", () => {
    const scope = deriveAsicScope(
      routeOrg({ id: "tachira", level_cache: 1 }),
      "tachira",
      "",
    );
    assert.equal(scope.organization, "tachira");
    assert.equal(scope.asics, undefined);
  });
});
