"use client";
import { createContext, useContext, useState, useEffect } from "react";
import {
  getToken,
  setToken,
  getUserInfo,
  setUserInfo,
  getOrganizations as getOrgs,
  setOrganizations as saveOrgs,
  clearAll,
} from "@/lib/localStorageUtils";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [loading, setLoading] = useState(true);

  // Hydrate from localStorage on mount
  useEffect(() => {
    if (typeof window === "undefined") return;

    const token = getToken();
    const storedUser = getUserInfo();
    const storedOrgs = getOrgs();

    if (token && storedUser) {
      setUser(storedUser);
      setOrganizations(storedOrgs || []);
    } else if (token && !storedUser) {
      // Token exists but user data is corrupted — clear everything
      clearAll();
    }
    setLoading(false);
  }, []);

  function login(token, userData, orgsData = []) {
    setToken(token);
    setUserInfo(userData);
    saveOrgs(orgsData);
    setUser(userData);
    setOrganizations(orgsData);
  }

  function logout() {
    clearAll();
    setUser(null);
    setOrganizations([]);
  }

  function updateOrganizations(orgsData) {
    saveOrgs(orgsData);
    setOrganizations(orgsData);
  }

  // Derive role from organizations
  const role = getUserRole(organizations);
  const isAuthenticated = !!user && !!getToken();

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        organizations,
        isAuthenticated,
        loading,
        login,
        logout,
        updateOrganizations,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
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
 * Returns the dashboard path for a given role.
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
