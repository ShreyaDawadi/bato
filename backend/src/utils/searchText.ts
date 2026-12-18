/** Same clean-up as stop_aliases.normalized_alias: lower case, single spaces. */
export function normalizeSearchText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/** In LIKE, % and _ are wildcards; escape them so they match literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
