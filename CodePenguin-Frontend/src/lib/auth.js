import {
  setToken,
  getToken,
  setUserInfo,
  getUserInfo,
  setOrganizations,
  getOrganizations as getOrgs,
  clearAll,
} from './localStorageUtils';

export function saveAuth(token, user, organizations = []) {
  setToken(token);
  setUserInfo(user);
  setOrganizations(organizations);
}

export { getToken };

export function getUser() {
  return getUserInfo();
}

export function getOrganizations() {
  return getOrgs();
}

export function logout() {
  clearAll();
}

export function isAuthenticated() {
  return !!getToken();
}

/**
 * Returns the highest-priority role from the organizations array.
 * Priority: super_admin > admin > student
 * If no organizations → developer (global user)
 */
export function getUserRole(organizations = []) {
  if (!organizations || organizations.length === 0) return "developer";
  if (organizations.some((o) => o.role === "super_admin")) return "super_admin";
  if (organizations.some((o) => o.role === "admin")) return "admin";
  return "student";
}

/**
 * Returns the correct dashboard path based on role.
 */
export function getDashboardPath(organizations = []) {
  const role = getUserRole(organizations);
  const map = {
    super_admin: "/dashboard/super-admin",
    admin: "/dashboard/admin",
    student: "/dashboard/student",
    developer: "/dashboard/developer",
  };
  return map[role] || "/dashboard/developer";
}
