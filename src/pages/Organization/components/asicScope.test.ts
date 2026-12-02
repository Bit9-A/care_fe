import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { deriveAsicScope } from "./asicScope";

/**
 * Only the fields `deriveAsicScope` reads from the route organization object
 * (`OrganizationReadSpec` shape). Built literally so the tests never depend on
 * network payloads.
 */
const routeOrg = (overrides: {
  id: string;
  has_children: boolean;
  parent?: { id: string };
}) => overrides;

describe("deriveAsicScope", () => {
  test("state-level org (has children) is its own ASIC parent", () => {
    const scope = deriveAsicScope(
      routeOrg({ id: "state-1", has_children: true }),
      "state-1",
      "asic-a",
    );
    assert.equal(scope.asicParentId, "state-1");
    // A selection widens the scope to the parent; here parent === route org.
    assert.equal(scope.organization, "state-1");
  });

  test("ASIC-level org derives the parent as the ASIC parent", () => {
    const scope = deriveAsicScope(
      routeOrg({
        id: "asic-a",
        has_children: false,
        parent: { id: "state-1" },
      }),
      "asic-a",
      "asic-b",
    );
    assert.equal(scope.asicParentId, "state-1");
    // The trap: staying on organization=asic-a with asics=asic-b is always
    // empty, so the scope must move to the shared parent.
    assert.equal(scope.organization, "state-1");
  });

  test("without a selection the scope stays on the route org", () => {
    const scope = deriveAsicScope(
      routeOrg({
        id: "asic-a",
        has_children: false,
        parent: { id: "state-1" },
      }),
      "asic-a",
      undefined,
    );
    assert.equal(scope.asicParentId, "state-1");
    assert.equal(scope.organization, "asic-a");
  });

  test("root org without children yields no control and no asics", () => {
    const scope = deriveAsicScope(
      routeOrg({ id: "venezuela", has_children: false }),
      "venezuela",
      "some-asic",
    );
    assert.equal(scope.asicParentId, undefined);
    assert.equal(scope.organization, "venezuela");
    // No parent means the ASIC layer does not apply to this route at all, so
    // even a stale `asics` param must not leave the page scope.
    assert.equal(scope.asics, undefined);
  });

  test("selection is forwarded only when a parent exists", () => {
    const withParent = deriveAsicScope(
      routeOrg({
        id: "asic-a",
        has_children: false,
        parent: { id: "state-1" },
      }),
      "asic-a",
      "asic-a,asic-b",
    );
    assert.equal(withParent.asics, "asic-a,asic-b");

    const withoutParent = deriveAsicScope(
      routeOrg({ id: "venezuela", has_children: false }),
      "venezuela",
      "asic-a",
    );
    assert.equal(withoutParent.asics, undefined);
  });

  test("loading route org (undefined) keeps today's request intact", () => {
    const scope = deriveAsicScope(undefined, "asic-a", undefined);
    assert.equal(scope.asicParentId, undefined);
    assert.equal(scope.organization, "asic-a");
    assert.equal(scope.asics, undefined);
  });

  test("empty asics string behaves like no selection", () => {
    const scope = deriveAsicScope(
      routeOrg({
        id: "asic-a",
        has_children: false,
        parent: { id: "state-1" },
      }),
      "asic-a",
      "",
    );
    assert.equal(scope.organization, "asic-a");
    assert.equal(scope.asics, undefined);
  });
});
