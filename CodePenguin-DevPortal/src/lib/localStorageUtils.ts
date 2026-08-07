import CryptoJS from 'crypto-js';
import { SECRET_KEY } from '../constants/constants';

// ─── Encrypt ─────────────────────────────────────────
const encryptData = (data: unknown): string => {
    return CryptoJS.AES.encrypt(JSON.stringify(data), SECRET_KEY).toString();
};

// ─── Decrypt (with fallback for old unencrypted data) ─
const decryptData = (encryptedData: string): unknown => {
    try {
        const bytes = CryptoJS.AES.decrypt(encryptedData, SECRET_KEY);
        const decrypted = bytes.toString(CryptoJS.enc.Utf8);
        if (!decrypted) throw new Error('Empty decryption result');
        return JSON.parse(decrypted);
    } catch (_err) {
        try {
            return JSON.parse(encryptedData); // legacy plain JSON
        } catch (_e) {
            return encryptedData; // raw string (e.g. old token)
        }
    }
};

const isBrowser = (): boolean => typeof window !== 'undefined';

// ─── Token ───────────────────────────────────────────
export const setToken = (token: string): void => {
    if (isBrowser()) {
        localStorage.setItem('token', encryptData(token));
    }
};

export const getToken = (): string | null => {
    if (!isBrowser()) return null;
    const raw = localStorage.getItem('token');
    if (!raw) return null;
    return decryptData(raw) as string;
};

// ─── UserInfo ────────────────────────────────────────
export const setUserInfo = (userInfo: Record<string, unknown>): void => {
    if (isBrowser()) {
        localStorage.setItem('userInfo', encryptData(userInfo));
    }
};

export const getUserInfo = (): Record<string, unknown> | null => {
    if (!isBrowser()) return null;
    const raw = localStorage.getItem('userInfo');
    if (!raw) return null;
    return decryptData(raw) as Record<string, unknown>;
};

// ─── ProfileInfo ─────────────────────────────────────
export const setProfileInfo = (profileInfo: Record<string, unknown>): void => {
    if (isBrowser()) {
        localStorage.setItem('profileInfo', encryptData(profileInfo));
    }
};

export const getProfileInfo = (): Record<string, unknown> | null => {
    if (!isBrowser()) return null;
    const raw = localStorage.getItem('profileInfo');
    if (!raw) return null;
    return decryptData(raw) as Record<string, unknown>;
};

// ─── Organizations ───────────────────────────────────
export const setOrganizations = (orgs: unknown[]): void => {
    if (isBrowser()) {
        localStorage.setItem('organizations', encryptData(orgs));
    }
};

export const getOrganizations = (): unknown[] => {
    if (!isBrowser()) return [];
    const raw = localStorage.getItem('organizations');
    if (!raw) return [];
    return decryptData(raw) as unknown[];
};

// ─── Permissions ─────────────────────────────────────
export const setPermissions = (perms: unknown[]): void => {
    if (isBrowser()) {
        localStorage.setItem('permissions', encryptData(perms));
    }
};

export const getPermissions = (): unknown[] => {
    if (!isBrowser()) return [];
    const raw = localStorage.getItem('permissions');
    if (!raw) return [];
    return decryptData(raw) as unknown[];
};

// ─── Clear All (called on logout) ────────────────────
export const clearAll = (): void => {
    if (!isBrowser()) return;
    localStorage.removeItem('token');
    localStorage.removeItem('userInfo');
    localStorage.removeItem('profileInfo');
    localStorage.removeItem('organizations');
    localStorage.removeItem('permissions');
    localStorage.removeItem('user');          // legacy cleanup
    localStorage.removeItem('cp_auth_token'); // legacy cleanup
};
