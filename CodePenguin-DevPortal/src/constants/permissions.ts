/**
 * Route-to-feature mapping for DevPortal permission enforcement.
 * Maps each route prefix to the feature name required to access it.
 */
export const ROUTE_FEATURE_MAP: Record<string, string> = {
    "/dashboard": "dashboard",
    "/developers": "developers",
    "/demo-requests": "demo_requests",
    "/org-requests": "org_requests",
    "/organizations": "organizations",
    "/subjects": "subjects",
    "/question-builder": "question_builder",
    "/questions": "question_bank",
    "/assessments": "assessments",
}

/** Routes that only super_admins can access (never granted to junior devs) */
export const ADMIN_ONLY_ROUTES = ["/developers"]

/** Routes accessible to all authenticated users regardless of permissions */
export const ALWAYS_ACCESSIBLE_ROUTES = ["/dashboard"]
