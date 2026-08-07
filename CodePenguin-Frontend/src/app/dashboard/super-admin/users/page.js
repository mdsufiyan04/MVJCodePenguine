"use client";
import { useState, useRef } from "react";
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  X,
  Download,
  Loader2,
  FolderPlus,
} from "lucide-react";
import { bulkUploadStudents, getStudentBulkUploadSampleURL } from "@/lib/api";
import { useTheme } from "@/context/ThemeProvider";
import styles from "../superAdmin.module.css";

export default function UsersPage() {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);
  const inputRef = useRef(null);

  // Auto-dismiss toasts
  if (toast) {
    setTimeout(() => setToast(null), 5000);
  }

  function handleDrag(e) {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    setError(null);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) validateAndSet(droppedFile);
  }

  function handleFileChange(e) {
    setError(null);
    const selected = e.target.files[0];
    if (selected) validateAndSet(selected);
  }

  function validateAndSet(f) {
    if (!f.name.endsWith(".csv")) {
      setError("Please upload a CSV file.");
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setError("File size must be under 5 MB.");
      return;
    }
    setFile(f);
    setResults(null);
  }

  async function handleUpload() {
    if (!file) return;

    setUploading(true);
    setError(null);
    setResults(null);

    try {
      const { ok, data } = await bulkUploadStudents(file);

      if (ok) {
        setResults(data.results);
        setToast({
          type: "success",
          message: `${data.results.success}/${data.results.total} students added successfully.`,
        });
      } else {
        setError(data?.message || "Upload failed. Please try again.");
        setToast({
          type: "error",
          message: data?.message || "Upload failed.",
        });
      }
    } catch (err) {
      setError("Network error. Please check your connection and try again.");
      setToast({ type: "error", message: "Network error during upload." });
    } finally {
      setUploading(false);
    }
  }

  function handleClear() {
    setFile(null);
    setResults(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleDownloadSample() {
    window.open(getStudentBulkUploadSampleURL(), "_blank");
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  return (
    <div className={styles.page}>
      {/* Toast */}
      {toast && (
        <div
          className={`${styles.toast} ${
            toast.type === "success" ? styles.toastSuccess : styles.toastError
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 size={18} />
          ) : (
            <AlertCircle size={18} />
          )}
          {toast.message}
        </div>
      )}

      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>User Mapping</h1>
        <p className={styles.pageSubtitle}>
          Upload a CSV file to bulk-add student records to your organization.
        </p>
      </div>

      {/* Upload Section */}
      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>CSV Upload</h2>
          <div style={{ display: "flex", gap: 10 }}>
            <button
              className={styles.secondaryBtn}
              onClick={handleDownloadSample}
            >
              <Download size={16} />
              Download Sample CSV
            </button>
            {file && !results && (
              <button
                className={styles.primaryBtn}
                onClick={handleUpload}
                disabled={uploading}
              >
                {uploading ? (
                  <>
                    <Loader2
                      size={16}
                      className={styles.spinner}
                    />
                    Uploading…
                  </>
                ) : (
                  <>
                    <Upload size={16} />
                    Upload File
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Drop zone */}
        <div
          className={`${styles.uploadZone} ${
            dragActive ? styles.uploadZoneActive : ""
          }`}
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          onClick={() => !uploading && inputRef.current?.click()}
          style={uploading ? { pointerEvents: "none", opacity: 0.6 } : {}}
        >
          {uploading ? (
            <>
              <Loader2
                size={48}
                className={`${styles.uploadIcon} ${styles.spinner}`}
              />
              <p className={styles.uploadTitle}>Uploading {file.name}…</p>
              <p className={styles.uploadSubtitle}>
                Processing your CSV file. Please wait.
              </p>
            </>
          ) : (
            <>
              <FileSpreadsheet size={48} className={styles.uploadIcon} />
              <p className={styles.uploadTitle}>
                {file ? file.name : "Drop your CSV file here"}
              </p>
              <p className={styles.uploadSubtitle}>
                {file
                  ? `${formatSize(file.size)} • Click to change`
                  : "or click to browse • Supports .csv files (max 5 MB)"}
              </p>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept=".csv"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
        </div>

        {/* Error */}
        {error && (
          <div
            style={{
              marginTop: 16,
              display: "flex",
              alignItems: "center",
              gap: 8,
              color: "#F87171",
              fontSize: "0.9rem",
            }}
          >
            <AlertCircle size={16} />
            {error}
          </div>
        )}

        {/* Upload Results Summary */}
        {results && (
          <div style={{ marginTop: 20 }}>
            <div className={styles.uploadSuccess}>
              <CheckCircle2 size={22} className={styles.uploadSuccessIcon} />
              <div>
                <p className={styles.uploadSuccessText}>
                  Upload complete — {results.success}/{results.total} students
                  added
                </p>
                <p className={styles.uploadFileName}>
                  {file.name} • {formatSize(file.size)}
                </p>
              </div>
              <button
                onClick={handleClear}
                style={{
                  marginLeft: "auto",
                  background: "none",
                  border: "none",
                  color: "#64748B",
                  cursor: "pointer",
                  padding: 4,
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Auto-created classes */}
            {results.classesCreated && results.classesCreated.length > 0 && (
              <div
                style={{
                  marginTop: 14,
                  padding: "14px 16px",
                  background: "rgba(59, 130, 246, 0.06)",
                  border: "1px solid rgba(59, 130, 246, 0.12)",
                  borderRadius: 10,
                  fontSize: "0.85rem",
                  color: "#94A3B8",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 8,
                    color: "#60A5FA",
                    fontWeight: 600,
                  }}
                >
                  <FolderPlus size={14} />
                  Classes Auto-Created
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {results.classesCreated.map((cls, i) => (
                    <span key={i} className={styles.badgeBlue}>
                      {cls.name} — {cls.department}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Error rows */}
            {results.errors && results.errors.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <h3
                  style={{
                    fontSize: "0.9rem",
                    fontWeight: 600,
                    color: "#F87171",
                    marginBottom: 10,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <AlertCircle size={14} />
                  {results.errors.length} Failed Row
                  {results.errors.length > 1 ? "s" : ""}
                </h3>
                <div style={{ overflowX: "auto" }}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Line</th>
                        <th>USN</th>
                        <th>Email</th>
                        <th>Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.errors.map((err, i) => (
                        <tr key={i}>
                          <td>{err.line}</td>
                          <td style={{ fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>
                            {err.usn || "—"}
                          </td>
                          <td>{err.email || "—"}</td>
                          <td style={{ color: "#F87171" }}>
                            {(err.reasons || []).join(", ")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CSV Format Guide */}
      <div className={styles.sectionCard}>
        <h2 className={styles.sectionTitle} style={{ marginBottom: 16 }}>
          CSV Format Guide
        </h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Column</th>
              <th>Required</th>
              <th>Example</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>usn</td>
              <td>
                <span className={styles.badgeGreen}>Yes</span>
              </td>
              <td>1MJ22CS001</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>full_name</td>
              <td>
                <span className={styles.badgeGreen}>Yes</span>
              </td>
              <td>Rahul Kumar</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>email</td>
              <td>
                <span className={styles.badgeGreen}>Yes</span>
              </td>
              <td>rahul@mvjce.edu.in</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>
                phone_number
              </td>
              <td>
                <span className={styles.badgeOrange}>Optional</span>
              </td>
              <td>919876543210</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>department</td>
              <td>
                <span className={styles.badgeGreen}>Yes</span>
              </td>
              <td>CSE</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>semester</td>
              <td>
                <span className={styles.badgeGreen}>Yes</span>
              </td>
              <td>7</td>
            </tr>
            <tr>
              <td style={{ fontWeight: 600, color: isLight ? "#1a202c" : "#E2E8F0" }}>section</td>
              <td>
                <span className={styles.badgeGreen}>Yes</span>
              </td>
              <td>A</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
