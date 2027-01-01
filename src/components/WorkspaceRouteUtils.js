import { isRouteAllowedForRole } from "./school/engine.ts";

export function resolveGuardedSchoolRoute(requestedPage, userRole) {
  if (userRole === "student") return "school:portal";
  return isRouteAllowedForRole(requestedPage, userRole)
    ? requestedPage
    : "school:overview";
}
