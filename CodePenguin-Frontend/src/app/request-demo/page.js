"use client";
import { useState } from "react";
import Link from "next/link";
import styles from "./request-demo.module.css";
import { Check } from "lucide-react";
import { submitDemoRequest } from "@/lib/api";
import ThemeLogo from "@/components/ThemeLogo";

const BLOCKED_DOMAINS = [
  "gmail.com", "yahoo.com", "yahoo.in", "hotmail.com", "outlook.com",
  "live.com", "aol.com", "icloud.com", "mail.com", "protonmail.com",
  "zoho.com", "yandex.com", "gmx.com", "rediffmail.com",
  "msn.com", "me.com", "inbox.com", "fastmail.com",
];

export default function RequestDemoPage() {
  const [formData, setFormData] = useState({
    businessEmail: "",
    firstName: "",
    lastName: "",
    companyName: "",
    jobTitle: "",
    companySize: "",
    country: "",
    solutionInterest: "",
  });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    // Client-side blocked domain validation
    const emailDomain = formData.businessEmail.split("@")[1]?.toLowerCase();
    if (BLOCKED_DOMAINS.includes(emailDomain)) {
      setError("Please use your business or institutional email address.");
      setLoading(false);
      return;
    }

    try {
      const { ok, data } = await submitDemoRequest(formData);

      if (ok) {
        setSubmitted(true);
      } else {
        setError(data.message || "Something went wrong. Please try again.");
      }
    } catch (err) {
      console.error("Error submitting form:", err);
      setError("Error submitting form. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className={styles.page}>
        <div className={`${styles.card} ${styles.successCard}`}>
          <div className={styles.checkIcon} style={{ width: "64px", height: "64px", margin: "0 auto 24px" }}>
            <Check size={32} />
          </div>
          <h1 className={styles.successTitle}>Request Received!</h1>
          <p className={styles.successText}>
            Thank you for your interest in Code Penguin. Our team will contact you shortly to schedule your personalized demo.
          </p>
          <div className={styles.backLink}>
            <Link href="/">Return to Home</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Link href="/" className={styles.logo}>
        <ThemeLogo width={200} height={48} priority />
      </Link>
      <div className={styles.container}>
        {/* Left Section: Information Panel */}
        <div className={styles.leftPanel}>
          <h1 className={styles.heading}>See Code Penguin in Action</h1>
          <p className={styles.description}>
            Discover how our centralized assessment and placement platform empowers institutions to manage evaluations, monitor performance, and enhance student outcomes through intelligent automation and structured workflows.
          </p>

          <div className={styles.benefitsList}>
            <div className={styles.benefitItem}>
              <div className={styles.checkIcon}>
                <Check size={16} strokeWidth={3} />
              </div>
              <span>End-to-end assessment creation and management for institutions</span>
            </div>
            <div className={styles.benefitItem}>
              <div className={styles.checkIcon}>
                <Check size={16} strokeWidth={3} />
              </div>
              <span>Secure proctored and non-proctored examination modes</span>
            </div>
            <div className={styles.benefitItem}>
              <div className={styles.checkIcon}>
                <Check size={16} strokeWidth={3} />
              </div>
              <span>Role-based dashboards for administrators, faculty, and students</span>
            </div>
            <div className={styles.benefitItem}>
              <div className={styles.checkIcon}>
                <Check size={16} strokeWidth={3} />
              </div>
              <span>Real-time performance tracking and placement readiness insights</span>
            </div>
          </div>
        </div>

        {/* Right Section: Form Card */}
        <div className={styles.card}>
          <form onSubmit={handleSubmit} className={styles.form}>
            {/* Error Message */}
            {error && (
              <div style={{
                padding: "10px 14px",
                borderRadius: "8px",
                backgroundColor: "rgba(239, 68, 68, 0.1)",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                color: "#ef4444",
                fontSize: "13px",
                marginBottom: "16px",
              }}>
                {error}
              </div>
            )}

            {/* Business Email */}
            <div className={styles.inputGroup}>
              <label className={styles.label}>
                Business Email <span className={styles.required}>*</span>
              </label>
              <input
                type="email"
                name="businessEmail"
                value={formData.businessEmail}
                onChange={handleChange}
                className={styles.input}
                placeholder="name@company.com"
                required
              />
            </div>

            {/* Name Row */}
            <div className={styles.row}>
              <div className={styles.inputGroup}>
                <label className={styles.label}>
                  First Name <span className={styles.required}>*</span>
                </label>
                <input
                  type="text"
                  name="firstName"
                  value={formData.firstName}
                  onChange={handleChange}
                  className={styles.input}
                  placeholder="Jane"
                  required
                />
              </div>
              <div className={styles.inputGroup}>
                <label className={styles.label}>
                  Last Name <span className={styles.required}>*</span>
                </label>
                <input
                  type="text"
                  name="lastName"
                  value={formData.lastName}
                  onChange={handleChange}
                  className={styles.input}
                  placeholder="Doe"
                  required
                />
              </div>
            </div>

            {/* Company Row */}
            <div className={styles.row}>
              <div className={styles.inputGroup}>
                <label className={styles.label}>
                  Company Name <span className={styles.required}>*</span>
                </label>
                <input
                  type="text"
                  name="companyName"
                  value={formData.companyName}
                  onChange={handleChange}
                  className={styles.input}
                  placeholder="Acme Corp"
                  required
                />
              </div>
              <div className={styles.inputGroup}>
                <label className={styles.label}>
                  Job Title <span className={styles.required}>*</span>
                </label>
                <input
                  type="text"
                  name="jobTitle"
                  value={formData.jobTitle}
                  onChange={handleChange}
                  className={styles.input}
                  placeholder="e.g. Director"
                  required
                />
              </div>
            </div>

            {/* Company Size */}
            <div className={styles.inputGroup}>
              <label className={styles.label}>
                Company Size <span className={styles.required}>*</span>
              </label>
              <select
                name="companySize"
                value={formData.companySize}
                onChange={handleChange}
                className={styles.select}
                required
              >
                <option value="" disabled>Select Company Size</option>
                <option value="1-10 employees">1–10 employees</option>
                <option value="11-50 employees">11–50 employees</option>
                <option value="51-200 employees">51–200 employees</option>
                <option value="201-500 employees">201–500 employees</option>
                <option value="500+ employees">500+ employees</option>
              </select>
            </div>

            {/* Country */}
            <div className={styles.inputGroup}>
              <label className={styles.label}>
                Country <span className={styles.required}>*</span>
              </label>
              <select
                name="country"
                value={formData.country}
                onChange={handleChange}
                className={styles.select}
                required
              >
                <option value="" disabled>Select Country</option>
                <option value="United States">United States</option>
                <option value="India">India</option>
                <option value="United Kingdom">United Kingdom</option>
                <option value="Canada">Canada</option>
                <option value="Australia">Australia</option>
                <option value="Germany">Germany</option>
                <option value="France">France</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {/* Solution Interest */}
            <div className={styles.inputGroup}>
              <label className={styles.label}>
                Which solutions are you interested in? <span className={styles.required}>*</span>
              </label>
              <select
                name="solutionInterest"
                value={formData.solutionInterest}
                onChange={handleChange}
                className={styles.select}
                required
              >
                <option value="" disabled>Select Solution</option>
                <option value="Hiring solutions for my organization">Hiring solutions for my organization</option>
                <option value="Assessment platform for institutions">Assessment platform for institutions</option>
                <option value="Learning solutions for students">Learning solutions for students</option>
              </select>
            </div>

            <button
              type="submit"
              className={styles.submitBtn}
              disabled={loading}
            >
              {loading ? "Submitting..." : "Schedule a Demo"}
            </button>
          </form>

          <div className={styles.backLink}>
            <Link href="/">← Back to Home</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
