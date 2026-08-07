"use client";
import { useState } from "react";
import { Plus, Send, Mail, AlertCircle, CheckCircle2, Building } from "lucide-react";
import { inviteAdmin } from "@/lib/api";
import { getOrganizations } from "@/lib/auth";
import { useTheme } from "@/context/ThemeProvider";
import styles from "../superAdmin.module.css";

const DEPARTMENTS = [
  { value: "CSE", label: "Computer Science & Engineering" },
  { value: "ISE", label: "Information Science & Engineering" },
  { value: "CS_DESIGN", label: "CS — Design" },
  { value: "CS_DATA_SCIENCE", label: "CS — Data Science" },
  { value: "AI_ML", label: "AI & Machine Learning" },
  { value: "ECE", label: "Electronics & Communication" },
  { value: "EEE", label: "Electrical & Electronics" },
  { value: "MECH", label: "Mechanical Engineering" },
  { value: "IOT", label: "Internet of Things" },
];

export default function AdminsPage() {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [showModal, setShowModal] = useState(false);
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState(null);

  function getOrgId() {
    const orgs = getOrganizations();
    const superAdminOrg = orgs.find((o) => o.role === "super_admin");
    return superAdminOrg?.id;
  }

  async function handleInvite(e) {
    e.preventDefault();
    if (!email.trim() || !department) return;

    const orgId = getOrgId();
    if (!orgId) {
      setToast({ type: "error", message: "Organization not found. Please log out and log back in." });
      return;
    }

    setSending(true);
    try {
      const { ok, data } = await inviteAdmin(orgId, { email: email.trim(), department });
      if (ok) {
        setToast({ type: "success", message: `Invite sent to ${email.trim()}` });
        setEmail("");
        setDepartment("");
        setShowModal(false);
      } else {
        setToast({ type: "error", message: data?.message || "Failed to send invite." });
      }
    } catch (err) {
      setToast({ type: "error", message: "Network error. Please try again." });
    } finally {
      setSending(false);
    }
  }

  // Auto-dismiss toasts
  if (toast) {
    setTimeout(() => setToast(null), 4000);
  }

  return (
    <div className={styles.page}>
      {/* Toast */}
      {toast && (
        <div className={`${styles.toast} ${toast.type === "success" ? styles.toastSuccess : styles.toastError}`}>
          {toast.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          {toast.message}
        </div>
      )}

      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Admins</h1>
        <p className={styles.pageSubtitle}>Invite and manage organization administrators.</p>
      </div>

      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Invite Admin</h2>
          <button className={styles.primaryBtn} onClick={() => setShowModal(true)}>
            <Plus size={16} />
            Invite Admin
          </button>
        </div>

        <div className={styles.inviteInfo}>
          <p>When you invite an admin, they'll receive a styled email with an <strong>"Accept Invitation"</strong> button. The link expires in 7 days.</p>
          <p>The invited person clicks the link → enters their name → gets the <strong>Admin</strong> role and is logged in immediately.</p>
        </div>
      </div>

      {/* Invite Admin Modal */}
      {showModal && (
        <div className={styles.modalOverlay} onClick={() => setShowModal(false)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.modalTitle}>Invite New Admin</h3>
            <p style={{ fontSize: "0.85rem", color: "#64748B", marginBottom: 24, marginTop: -16 }}>
              Enter the email and department. The system will send a secure invite link.
            </p>

            <form onSubmit={handleInvite}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>
                  <Mail size={12} style={{ display: "inline", verticalAlign: "-1px", marginRight: 4 }} />
                  Email Address *
                </label>
                <input
                  type="email"
                  className={styles.formInput}
                  placeholder="faculty@mvjce.edu.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>
                  <Building size={12} style={{ display: "inline", verticalAlign: "-1px", marginRight: 4 }} />
                  Department *
                </label>
                <select
                  className={styles.formSelect}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  required
                >
                  <option value="" disabled>Select department</option>
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept.value} value={dept.value}>{dept.label}</option>
                  ))}
                </select>
              </div>

              <div style={{ padding: "12px 16px", background: "rgba(59, 130, 246, 0.06)", border: "1px solid rgba(59, 130, 246, 0.12)", borderRadius: 8, marginBottom: 20, fontSize: "0.82rem", color: isLight ? "#4a5568" : "#94A3B8", lineHeight: 1.6 }}>
                <strong style={{ color: "#60A5FA" }}>What happens next:</strong><br />
                • A styled email is sent with an invite link<br />
                • The invitee clicks "Accept Invitation"<br />
                • They confirm their name and get the <strong style={{ color: isLight ? "#1a202c" : "#E2E8F0" }}>Admin</strong> role<br />
                • Link expires in 7 days
              </div>

              <div className={styles.modalActions}>
                <button type="button" className={styles.secondaryBtn} onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className={styles.primaryBtn} disabled={sending}>
                  <Send size={15} />
                  {sending ? "Sending…" : "Send Invite"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
