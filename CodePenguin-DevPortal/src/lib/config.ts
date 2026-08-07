// NEXT_PUBLIC_API_URL holds the bare origin, e.g. https://beta-api.codepenguin.tech
// All backend routes are mounted under /api, so we append it once here.
export const API_BASE_URL = `${process.env.NEXT_PUBLIC_API_URL}/api`

// Alias for admin pages — same base
export const ADMIN_BASE_URL = API_BASE_URL
