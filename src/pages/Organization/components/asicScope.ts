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
 * `asicParentId` is the structural parent of the ASIC layer: the route org
 * itself when it has children (state level), otherwise its parent (the page is
 * already on an ASIC). An unset value means there is no ASIC layer for this
 * route (root org, org with no parent, or still loading): the control hides
 * and a stale `asics` from the URL must not leave the page scope.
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
    | { id: string; has_children: boolean; parent?: { id: string } | undefined }
    | undefined,
  /** The `:id` of the route, used while the org object is still loading. */
  routeOrgId: string,
  /** Raw `asics` query param value (comma-joined external ids). */
  asics: string | undefined,
): AsicScope {
  const asicParentId = routeOrg
    ? routeOrg.has_children
      ? routeOrg.id
      : routeOrg.parent?.id
    : undefined;

  return {
    organization:
      asics && asicParentId ? asicParentId : (routeOrg?.id ?? routeOrgId),
    asicParentId,
    asics: asics && asicParentId ? asics : undefined,
  };
}
