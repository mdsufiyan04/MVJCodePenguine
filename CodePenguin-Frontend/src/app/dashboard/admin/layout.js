"use client";
import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeProvider";
import { getMe } from "@/lib/api";
import { ensureOrgConfig } from "@/lib/orgUtils";
import RoleGuard from "@/components/RoleGuard";
import {
  LayoutDashboard,
  ClipboardList,
  BarChart3,
  FileText,
  LogOut,
  Menu,
  X,
  FileQuestion,
  Sun,
  Moon,
} from "lucide-react";
import ThemeLogo from "@/components/ThemeLogo";
import { ChevronLeft, ChevronRight } from "lucide-react";
import styles from "../super-admin/superAdminLayout.module.css";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard/admin", icon: LayoutDashboard },
  { label: "Assessments", href: "/dashboard/admin/assessments", icon: ClipboardList },
  { label: "Question Bank", href: "/dashboard/admin/questions", icon: FileQuestion },
  { label: "Results", href: "/dashboard/admin/results", icon: FileText },
  { label: "Analytics", href: "/dashboard/admin/analytics", icon: BarChart3 },
];

export default function AdminLayout({ children }) {
  return (
    <RoleGuard allowedRoles={["admin"]}>
      <AdminLayoutInner>{children}</AdminLayoutInner>
    </RoleGuard>
  );
}

function AdminLayoutInner({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout: authLogout, organizations, updateOrganizations } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [logoUrl, setLogoUrl] = useState(() => {
    const adminOrg = organizations.find((org) => org.role === "admin");
    return adminOrg?.logo_url || null;
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [logoFetched, setLogoFetched] = useState(false);
  const [orgReady, setOrgReady] = useState(false);

  // Ensure org_config is in sessionStorage before rendering children
  useEffect(() => {
    ensureOrgConfig(organizations).then(() => setOrgReady(true));
  }, [organizations]);

  // Fetch fresh logo if not cached
  if (!logoUrl && !logoFetched) {
    setLogoFetched(true);
    getMe().then(({ ok, data }) => {
      if (ok && data.organizations) {
        const freshOrg = data.organizations.find((o) => o.role === "admin");
        if (freshOrg?.logo_url) setLogoUrl(freshOrg.logo_url);
        updateOrganizations(data.organizations);
      }
    }).catch(() => {});
  }

  function handleLogout() {
    authLogout();
    router.push("/");
  }

  function isActive(href) {
    if (href === "/dashboard/admin") return pathname === href;
    return pathname.startsWith(href);
  }

  return (
    <div className={styles.layoutWrapper}>
      <aside className={
        `${styles.sidebar} ${sidebarCollapsed ? styles.sidebarCollapsed : ''}`
      }>
        <div className={styles.sidebarHeader}>
          <button
            className={styles.collapseToggle}
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight size={22} /> : <ChevronLeft size={22} />}
          </button>
          {!sidebarCollapsed && (
            <div className={styles.sidebarLogo}>
              <ThemeLogo width={180} height={42} />
            </div>
          )}
        </div>

        <nav className={styles.nav}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? styles.navItemActive : styles.navItem}
                tabIndex={0}
              >
                <span className={styles.navIcon}>
                  <Icon size={22} />
                </span>
                {!sidebarCollapsed && item.label}
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          {user && (
            <div className={styles.userInfo}>
              <div className={styles.userAvatar}>
                {user.name ? user.name.charAt(0).toUpperCase() : "A"}
              </div>
              {!sidebarCollapsed && (
                <div className={styles.userMeta}>
                  <span className={styles.userName}>{user.name || "Admin"}</span>
                  <span className={styles.userRole}>Admin</span>
                </div>
              )}
            </div>
          )}
          {!sidebarCollapsed && (
            <>
              <div
                className={styles.themeToggleRow}
                onClick={toggleTheme}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggleTheme(); }}
                title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              >
                <div className={`${styles.toggleTrack} ${theme === "dark" ? styles.toggleTrackDark : ""}`}>
                  <div className={`${styles.toggleThumb} ${theme === "dark" ? styles.toggleThumbDark : ""}`} />
                </div>
                <span className={styles.themeLabel}>
                  {theme === "dark" ? "Dark Mode" : "Light Mode"}
                </span>
                <span className={styles.themeIcon}>
                  {theme === "dark" ? <Moon size={16} /> : <Sun size={16} />}
                </span>
              </div>
              <button className={styles.logoutBtn} onClick={handleLogout}>
                <LogOut size={16} />
                Sign Out
              </button>
            </>
          )}
        </div>
      </aside>
      {/* Content */}
      <main className={styles.content} style={{ marginLeft: sidebarCollapsed ? 72 : 260, transition: 'margin-left 0.3s' }}>
        <div className={styles.contentTopBar}>
          <div />
          {logoUrl && !sidebarCollapsed ? (
            <Image
              src={logoUrl}
              alt="Organization Logo"
              width={140}
              height={56}
              className={styles.collegeLogo}
            />
          ) : null}
        </div>
        {orgReady ? children : (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: 80 }}>
            <div style={{
              width: 32, height: 32,
              border: "3px solid var(--border-color, rgba(59,130,246,0.2))",
              borderTopColor: "#3B82F6",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }} />
          </div>
        )}
      </main>
    </div>
  );
}
