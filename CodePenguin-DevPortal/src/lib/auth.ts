import {
    setToken as setEncryptedToken,
    getToken as getEncryptedToken,
    setUserInfo,
    getUserInfo,
    setOrganizations,
    getOrganizations as getEncryptedOrgs,
    clearAll,
} from './localStorageUtils';

export const AUTH_TOKEN_KEY = "cp_auth_token"

export function setToken(token: string) {
    setEncryptedToken(token);
    // Also set as cookie for middleware if needed
    if (typeof window !== "undefined") {
        document.cookie = `${AUTH_TOKEN_KEY}=${token}; path=/; max-age=5184000; SameSite=Strict`;
    }
}

export function getToken(): string | null {
    return getEncryptedToken();
}

export function removeToken() {
    clearAll();
    if (typeof window !== "undefined") {
        document.cookie = `${AUTH_TOKEN_KEY}=; path=/; max-age=0; SameSite=Strict`;
    }
}

export function getAuthHeaders() {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
}

// ─── Convenience: save full auth payload after login ──
export function saveAuth(
    token: string,
    user: Record<string, unknown>,
    organizations: unknown[] = []
) {
    setToken(token);
    setUserInfo(user);
    setOrganizations(organizations);
}

export function getUser() {
    return getUserInfo();
}

export function getOrganizations() {
    return getEncryptedOrgs();
}

export function logout() {
    removeToken(); // removeToken already calls clearAll + clears cookie
}
