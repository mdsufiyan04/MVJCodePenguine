"use client";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeProvider";
import {
  LayoutDashboard,
  ClipboardList,
  BookOpen,
  TrendingUp,
  FileText,
  CalendarDays,
  Trophy,
  Bell,
  User,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
} from "lucide-react";
import ThemeLogo from "@/components/ThemeLogo";
import styles from "./developerLayout.module.css";

const NAV_SECTIONS = [
  {
    label: "Main",
    items: [
      { label: "Dashboard", href: "/dashboard/developer", icon: LayoutDashboard },
      { label: "My Assessments", href: "/dashboard/developer/assessments", icon: ClipboardList },
      { label: "Preparation", href: "/dashboard/developer/preparation", icon: BookOpen },
    ],
  },
  {
    label: "Insights",
    items: [
      { label: "Progress & Analytics", href: "/dashboard/developer/progress", icon: TrendingUp },
      { label: "Results", href: "/dashboard/developer/results", icon: FileText },
      { label: "Leaderboard", href: "/dashboard/developer/leaderboard", icon: Trophy },
    ],
  },
  {
    label: "More",
    items: [
      { label: "Calendar", href: "/dashboard/developer/calendar", icon: CalendarDays },
      { label: "Notifications", href: "/dashboard/developer/notifications", icon: Bell },
      { label: "Profile", href: "/dashboard/developer/profile", icon: User },
    ],
  },
];

export default function DeveloperLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout: authLogout, isAuthenticated, loading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Auth guard
  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: "var(--bg-primary, #0B0F1A)" }}>
        <div style={{ width: 36, height: 36, border: "3px solid rgba(59,130,246,0.2)", borderTopColor: "#3B82F6", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
      </div>
    );
  }

  if (!isAuthenticated) {
    router.replace("/auth");
    return null;
  }

  function handleLogout() {
    authLogout();
    router.push("/");
  }

  function isActive(href) {
    if (href === "/dashboard/developer") return pathname === href;
    return pathname.startsWith(href);
  }

  const sidebarClass = [
    styles.sidebar,
    collapsed ? styles.sidebarCollapsed : "",
    sidebarOpen ? styles.sidebarOpen : "",
  ].filter(Boolean).join(" ");

  const contentClass = [
    styles.content,
    collapsed ? styles.contentCollapsed : "",
  ].filter(Boolean).join(" ");

  // ── Assessment Take Mode: hide sidebar, show only the test page ──
  const isTakeMode = pathname.includes("/take");
  if (isTakeMode) {
    return <>{children}</>;
  }

  return (
    <div className={styles.layoutWrapper}>
      {/* Mobile toggle */}
      <button
        className={styles.mobileToggle}
        onClick={() => setSidebarOpen(!sidebarOpen)}
      >
        {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* Overlay for mobile */}
      {sidebarOpen && (
        <div
          className={`${styles.overlay} ${styles.overlayVisible}`}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={sidebarClass}>
        <div className={styles.sidebarHeader}>
          <div className={styles.sidebarLogo}>
            <ThemeLogo width={180} height={42} />
          </div>
          <div className={styles.logoMini}>CP</div>
          <button
            className={styles.collapseBtn}
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
          </button>
        </div>

        <nav className={styles.nav}>
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <div className={styles.navSectionLabel}>{section.label}</div>
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={active ? styles.navItemActive : styles.navItem}
                    onClick={() => setSidebarOpen(false)}
                  >
                    <span className={styles.navIcon}>
                      <Icon size={18} />
                    </span>
                    <span className={styles.navLabel}>{item.label}</span>
                    <span className={styles.tooltip}>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          {user && (
            <div className={styles.userInfo}>
              <div className={styles.userAvatar}>
                {user.name ? user.name.charAt(0).toUpperCase() : "D"}
              </div>
              <div className={styles.userMeta}>
                <span className={styles.userName}>{user.name || "Developer"}</span>
                <span className={styles.userRole}>Developer</span>
              </div>
            </div>
          )}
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
            <span className={styles.logoutLabel}>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Content */}
      <main className={contentClass}>
        {children}
      </main>
    </div>
  );
}
