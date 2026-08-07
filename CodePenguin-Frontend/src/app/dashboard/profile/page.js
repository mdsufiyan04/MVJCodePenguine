"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { getUser, getToken, logout } from "@/lib/auth";
import { LogOut, ArrowLeft, Mail, Hash, GitBranch, Calendar, User, Pencil } from "lucide-react";
import ThemeLogo from "@/components/ThemeLogo";
import styles from "./profile.module.css";

export default function ProfilePage() {
  const [user, setUser] = useState(null);
  const router = useRouter();

  useEffect(() => {
    const token = getToken();
    const userData = getUser();
    if (!token) {
      router.push("/auth");
      return;
    }
    setUser(userData);
  }, [router]);

  function handleLogout() {
    logout();
    router.push("/");
  }

  if (!user) {
    return (
      <div className={styles.loading}>
        <div className={styles.spinner} />
      </div>
    );
  }

  return (
    <div className={styles.profilePage}>
      <nav className={styles.topBar}>
        <div className={styles.topBarInner}>
          <div className={styles.logo}>
            <ThemeLogo width={250} height={60} />
          </div>
          <div className={styles.actions}>
            <button onClick={() => router.push("/dashboard")} className={styles.backBtn}>
              <ArrowLeft size={18} />
              Dashboard
            </button>
            <button onClick={handleLogout} className={styles.logoutBtn} title="Logout">
              <LogOut size={18} />
            </button>
            <Image
              src="/college-resources/college_logo.png"
              alt="College Logo"
              width={120}
              height={60}
              className={styles.collegeLogo}
            />
          </div>
        </div>
      </nav>

      <main className={styles.main}>
        <div className={styles.container}>
          <div className={styles.profileHeader}>
            <div className={styles.avatarLarge}>
              {user.name ? user.name.charAt(0).toUpperCase() : "U"}
            </div>
            <h1>{user.name || "Student"}</h1>
            <p className={styles.subtitle}>Student Profile</p>
          </div>

          <div className={styles.detailsCard}>
            <h2>Personal Information</h2>
            <div className={styles.detailGrid}>
              <div className={styles.detailItem}>
                <div className={styles.detailIcon}>
                  <User size={18} />
                </div>
                <div>
                  <span className={styles.detailLabel}>Full Name</span>
                  <span className={styles.detailValue}>{user.name || "—"}</span>
                </div>
              </div>

              <div className={styles.detailItem}>
                <div className={styles.detailIcon}>
                  <Mail size={18} />
                </div>
                <div>
                  <span className={styles.detailLabel}>Email</span>
                  <span className={styles.detailValue}>{user.email || "—"}</span>
                </div>
              </div>

              <div className={styles.detailItem}>
                <div className={styles.detailIcon}>
                  <Hash size={18} />
                </div>
                <div>
                  <span className={styles.detailLabel}>USN</span>
                  <span className={styles.detailValue}>{user.usn || "—"}</span>
                </div>
              </div>

              <div className={styles.detailItem}>
                <div className={styles.detailIcon}>
                  <GitBranch size={18} />
                </div>
                <div>
                  <span className={styles.detailLabel}>Branch</span>
                  <span className={styles.detailValue}>{user.branch || "—"}</span>
                </div>
              </div>

              <div className={styles.detailItem}>
                <div className={styles.detailIcon}>
                  <Calendar size={18} />
                </div>
                <div>
                  <span className={styles.detailLabel}>Year</span>
                  <span className={styles.detailValue}>{user.year ? `Year ${user.year}` : "—"}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => router.push("/auth/complete-profile")}
              className={styles.editBtn}
            >
              <Pencil size={16} />
              Edit Profile
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
