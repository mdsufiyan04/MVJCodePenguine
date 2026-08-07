import CryptoJS from 'crypto-js';
import { SECRET_KEY } from '../constants/constants.js';

// ─── Generic encrypt / decrypt ───────────────────────────────────────────────

const encryptData = (data) => {
  return CryptoJS.AES.encrypt(JSON.stringify(data), SECRET_KEY).toString();
};

const decryptData = (encryptedData) => {
  try {
    const bytes = CryptoJS.AES.decrypt(encryptedData, SECRET_KEY);
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);
    if (!decrypted) throw new Error('Empty decryption result');
    return JSON.parse(decrypted);
  } catch (_err) {
    // Fallback: try parsing as legacy plain JSON (pre-encryption data)
    try {
      return JSON.parse(encryptedData);
    } catch (_e) {
      // Not valid JSON either — might be a raw string (e.g. old plain token)
      return encryptedData;
    }
  }
};

// ─── Safe window check (SSR guard) ──────────────────────────────────────────

const isBrowser = () => typeof window !== 'undefined';

// ─── Token (stored as plain string – no JSON wrapper needed) ────────────────

export const setToken = (token) => {
  if (!isBrowser()) return;
  try {
    localStorage.setItem('token', encryptData(token));
  } catch (error) {
    console.error('Error saving token:', error);
  }
};

export const getToken = () => {
  if (!isBrowser()) return null;
  try {
    const encrypted = localStorage.getItem('token');
    return encrypted ? decryptData(encrypted) : null;
  } catch (error) {
    console.error('Error reading token:', error);
    return null;
  }
};

// ─── User Info ──────────────────────────────────────────────────────────────

export const setUserInfo = (userInfo) => {
  if (!isBrowser()) return;
  try {
    localStorage.setItem('userInfo', encryptData(userInfo));
  } catch (error) {
    console.error('Error saving userInfo:', error);
  }
};

export const getUserInfo = () => {
  if (!isBrowser()) return null;
  try {
    const encrypted = localStorage.getItem('userInfo');
    return encrypted ? decryptData(encrypted) : null;
  } catch (error) {
    console.error('Error reading userInfo:', error);
    return null;
  }
};

// ─── Profile Info ───────────────────────────────────────────────────────────

export const setProfileInfo = (profileInfo) => {
  if (!isBrowser()) return;
  try {
    localStorage.setItem('profileInfo', encryptData(profileInfo));
  } catch (error) {
    console.error('Error saving profileInfo:', error);
  }
};

export const getProfileInfo = () => {
  if (!isBrowser()) return null;
  try {
    const encrypted = localStorage.getItem('profileInfo');
    return encrypted ? decryptData(encrypted) : null;
  } catch (error) {
    console.error('Error reading profileInfo:', error);
    return null;
  }
};

// ─── Organizations ──────────────────────────────────────────────────────────

export const setOrganizations = (organizations) => {
  if (!isBrowser()) return;
  try {
    localStorage.setItem('organizations', encryptData(organizations));
  } catch (error) {
    console.error('Error saving organizations:', error);
  }
};

export const getOrganizations = () => {
  if (!isBrowser()) return [];
  try {
    const encrypted = localStorage.getItem('organizations');
    return encrypted ? decryptData(encrypted) || [] : [];
  } catch (error) {
    console.error('Error reading organizations:', error);
    return [];
  }
};

// ─── Org Config (active org) ────────────────────────────────────────────────

export const setOrgConfig = (org) => {
  if (!isBrowser()) return;
  try {
    localStorage.setItem('org_config', encryptData(org));
    // Also keep sessionStorage in sync for backward compat
    sessionStorage.setItem('org_config', JSON.stringify(org));
  } catch (error) {
    console.error('Error saving org_config:', error);
  }
};

export const getOrgConfig = () => {
  if (!isBrowser()) return null;
  try {
    const encrypted = localStorage.getItem('org_config');
    return encrypted ? decryptData(encrypted) : null;
  } catch (error) {
    console.error('Error reading org_config:', error);
    return null;
  }
};

// ─── Permissions ────────────────────────────────────────────────────────────

export const setPermissions = (permissions) => {
  if (!isBrowser()) return;
  try {
    localStorage.setItem('permissions', encryptData(permissions));
  } catch (error) {
    console.error('Error saving permissions:', error);
  }
};

export const getPermissions = () => {
  if (!isBrowser()) return [];
  try {
    const encrypted = localStorage.getItem('permissions');
    return encrypted ? decryptData(encrypted) || [] : [];
  } catch (error) {
    console.error('Error reading permissions:', error);
    return [];
  }
};

// ─── Auth Details (convenience helper) ──────────────────────────────────────

export const getAuthDetails = () => {
  const userInfo = getUserInfo();
  const profileInfo = getProfileInfo();

  if (userInfo && profileInfo) {
    const accessToken = getToken();
    const requestData = {
      accountId: userInfo.customerId,
      connectorId: userInfo.connectorId,
      profileId: profileInfo.profileId,
      businessId:
        profileInfo.type === 'BUSINESS'
          ? profileInfo.profileId
          : profileInfo.businessProfileId,
      marketplaceId: 'IN',
    };
    return { accessToken, requestData };
  }
  return null;
};

// ─── Clear everything on logout ─────────────────────────────────────────────

export const clearAll = () => {
  if (!isBrowser()) return;
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('userInfo');
    localStorage.removeItem('profileInfo');
    localStorage.removeItem('organizations');
    localStorage.removeItem('permissions');
    localStorage.removeItem('org_config');
    // Clean up legacy keys from old (unencrypted) storage
    localStorage.removeItem('user');
    localStorage.removeItem('cp_auth_token');
    // Clean up sessionStorage org_config too
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('org_config');
    }
  } catch (error) {
    console.error('Error clearing localStorage:', error);
  }
};
