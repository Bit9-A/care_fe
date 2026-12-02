/**
 * ASIC filter scope derivation, shared by the GeoSalud map page and the
 * organization facility list page so both send identical queries.
 *
 * The `asics` param (comma-separated Organization external ids, OR/union over
 * org subtrees) only works while every selected ASIC is inside the
 * `organization` scope. Facilities cache their own ancestors, so
 * `organization=<asic_a>&asics=<asic_b>` (siblings) is always empty. The pages
 * therefore widen the scope to the ASIC parent whenever a selection exists.
 *
 * `asicParentId` is derived by organization LEVEL, not by `has_children`:
 * this fork seeds Venezuela (0) → state (1) → ASIC (2), so the ASIC layer is
 * the children of level 1 and the siblings of level 2. `has_children` cannot
 * express that — the country (level 0) also has children, and offering them
 * would list whole states as if they were ASICS. If a deeper administrative
 * layer is ever introduced between state and ASIC, these level numbers would
 * need the structural `govt_org_type="asic"` metadata marker instead.
 *
 * An unset `asicParentId` means there is no ASIC layer for this route (country
 * level, a deeper level, an orphan, or still loading): the control hides and a
 * stale `asics` from the URL must not leave the page scope.
 */
export interface AsicScope {
  /** Value for the `organization` query param. Page context, never user-edited. */
  organization: string;
  /** Parent whose `govt` children feed the ASIC options list. `undefined` hides the control. */
  asicParentId?: string;
  /** Sanitized `asics` param: only present when a selection and a parent exist. */
  asics?: string;
}

export function deriveAsicScope(
  routeOrg:
    | {
        id: string;
        level_cache: number;
        parent?: { id: string } | undefined;
      }
    | undefined,
  /** The `:id` of the route (the leaf org), used while the org is loading. */
  routeOrgId: string,
  /** Raw `asics` query param value (comma-joined external ids). */
  asics: string | undefined,
): AsicScope {
  const asicParentId =
    routeOrg?.level_cache === 1
      ? routeOrg.id
      : routeOrg?.level_cache === 2
        ? routeOrg.parent?.id
        : undefined;

  return {
    organization:
      asics && asicParentId ? asicParentId : (routeOrg?.id ?? routeOrgId),
    asicParentId,
    asics: asics && asicParentId ? asics : undefined,
  };
}
