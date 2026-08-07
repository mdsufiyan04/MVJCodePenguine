"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";

/** Ensures a website string is a valid URL with a protocol prefix. */
function normalizeUrl(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
}

import {
    Building2, Briefcase, Check, Upload, AlertCircle,
    GraduationCap, ChevronDown
} from "lucide-react";
import ThemeLogo from "@/components/ThemeLogo";
import styles from "./request-access.module.css";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

const BLOCKED_DOMAINS = [
    "gmail.com", "yahoo.com", "yahoo.in", "hotmail.com", "outlook.com",
    "live.com", "aol.com", "icloud.com", "mail.com", "protonmail.com",
    "zoho.com", "yandex.com", "gmx.com", "rediffmail.com",
    "msn.com", "me.com", "inbox.com", "fastmail.com",
];

const ACCESS_OPTIONS = [
    { value: "student_practice", label: "Student Practice Module" },
    { value: "placement_mgmt", label: "Placement Management" },
    { value: "assessment_platform", label: "Assessment Platform" },
    { value: "analytics", label: "Analytics & Reports" },
];

const HIRING_OPTIONS = [
    { value: "campus", label: "Campus Hiring" },
    { value: "internship", label: "Internship" },
    { value: "lateral", label: "Lateral Hiring" },
    { value: "assessment_only", label: "Assessment Only" },
];

export default function RequestAccessPage() {
    const [orgType, setOrgType] = useState("college"); // "college" | "company"
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [submittedData, setSubmittedData] = useState(null);
    const [error, setError] = useState("");

    // Common fields
    const [common, setCommon] = useState({
        orgName: "",
        officialEmail: "",
        contactName: "",
        contactPhone: "",
        contactDesignation: "",
        city: "",
        state: "",
        country: "India",
        website: "",
        message: "",
        agreedToTerms: false,
    });

    // College-specific
    const [college, setCollege] = useState({
        institutionSubType: "",
        governanceType: "",
        orgCode: "",
        affiliatedUniversity: "",
        naacGrade: "",
        nbaAccredited: "",
        finalYearStudents: "",
        requiredAccess: [],
    });

    // Company-specific
    const [company, setCompany] = useState({
        companySubType: "",
        cinNumber: "",
        gstNumber: "",
        companySize: "",
        hiringIntent: [],
        expectedStudents: "",
    });

    // File uploads
    const [logoFile, setLogoFile] = useState(null);
    const [idProofFile, setIdProofFile] = useState(null);

    function setC(field) {
        return (e) => setCommon((p) => ({ ...p, [field]: e.target.value }));
    }
    function setCol(field) {
        return (e) => setCollege((p) => ({ ...p, [field]: e.target.value }));
    }
    function setCom(field) {
        return (e) => setCompany((p) => ({ ...p, [field]: e.target.value }));
    }

    function toggleMulti(arr, setFn, value) {
        setFn((p) => ({
            ...p,
            [arr]: p[arr].includes(value)
                ? p[arr].filter((v) => v !== value)
                : [...p[arr], value],
        }));
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setError("");

        // Client-side validations
        const domain = common.officialEmail.split("@")[1]?.toLowerCase();
        if (BLOCKED_DOMAINS.includes(domain)) {
            setError("Please use your official institutional email address.");
            return;
        }
        if (!common.agreedToTerms) {
            setError("You must agree to the Terms of Service to proceed.");
            return;
        }
        if (orgType === "college" && !college.institutionSubType) {
            setError("Please select an Institution Sub-Type.");
            return;
        }
        if (orgType === "company" && !company.companySubType) {
            setError("Please select a Company Type.");
            return;
        }

        setLoading(true);
        try {
            const form = new FormData();

            // Common
            form.append("orgName", common.orgName);
            form.append("orgType", orgType);
            form.append("officialEmail", common.officialEmail);
            form.append("contactName", common.contactName);
            form.append("contactPhone", common.contactPhone);
            form.append("contactDesignation", common.contactDesignation);
            form.append("city", common.city);
            form.append("state", common.state);
            form.append("country", common.country);
            form.append("website", normalizeUrl(common.website));
            if (common.message) form.append("message", common.message);
            form.append("agreedToTerms", "true");

            // Type-specific
            if (orgType === "college") {
                form.append("institutionSubType", college.institutionSubType);
                form.append("governanceType", college.governanceType);
                if (college.orgCode) form.append("orgCode", college.orgCode);
                if (college.affiliatedUniversity)
                    form.append("affiliatedUniversity", college.affiliatedUniversity);
                if (college.naacGrade) form.append("naacGrade", college.naacGrade);
                if (college.nbaAccredited)
                    form.append("nbaAccredited", college.nbaAccredited);
                if (college.finalYearStudents)
                    form.append("finalYearStudents", college.finalYearStudents);
                if (college.requiredAccess.length > 0)
                    form.append("requiredAccess", JSON.stringify(college.requiredAccess));
            } else {
                form.append("companySubType", company.companySubType);
                if (company.cinNumber) form.append("cinNumber", company.cinNumber);
                if (company.gstNumber) form.append("gstNumber", company.gstNumber);
                if (company.companySize) form.append("companySize", company.companySize);
                if (company.hiringIntent.length > 0)
                    form.append("hiringIntent", JSON.stringify(company.hiringIntent));
                if (company.expectedStudents)
                    form.append("expectedStudents", company.expectedStudents);
            }

            // Files
            if (logoFile) form.append("logo", logoFile);
            if (idProofFile) form.append("idProof", idProofFile);

            const res = await fetch(`${BASE_URL}/api/auth/request-org`, {
                method: "POST",
                body: form,
                // Don't set Content-Type — browser sets it with boundary for multipart
            });

            const data = await res.json();

            if (res.ok) {
                setSubmittedData(data.request);
                setSubmitted(true);
            } else {
                setError(data.message || "Something went wrong. Please try again.");
            }
        } catch (err) {
            console.error(err);
            setError("Network error. Please check your connection and try again.");
        } finally {
            setLoading(false);
        }
    }

    // ── Success Screen ──
    if (submitted) {
        return (
            <div className={styles.page}>
                <Link href="/" className={styles.logo}>
                    <ThemeLogo width={200} height={48} priority />
                </Link>
                <div className={styles.successWrap}>
                    <div className={styles.successIcon}>
                        <Check size={36} strokeWidth={2.5} />
                    </div>
                    <h1 className={styles.successTitle}>Request Submitted!</h1>
                    <p className={styles.successText}>
                        Thank you,{" "}
                        <strong style={{ color: "#fff" }}>{common.contactName}</strong>. Your
                        org access request for{" "}
                        <strong style={{ color: "#5B9FED" }}>{common.orgName}</strong> is
                        under review. We&apos;ll reach out to{" "}
                        <strong style={{ color: "#fff" }}>{common.officialEmail}</strong> once
                        it&apos;s approved.
                    </p>
                    {submittedData && (
                        <div className={styles.refBox}>
                            <span className={styles.refLabel}>Reference ID</span>
                            <span className={styles.refId}>{submittedData.id}</span>
                        </div>
                    )}
                    <Link href="/" className={styles.backBtn}>
                        ← Return to Home
                    </Link>
                </div>
            </div>
        );
    }

    // ── Main Form ──
    return (
        <div className={styles.page}>
            <Link href="/" className={styles.logo}>
                <ThemeLogo width={200} height={48} priority />
            </Link>

            <div className={styles.container}>
                {/* Left panel */}
                <div className={styles.leftPanel}>
                    <div className={styles.badge}>
                        <Building2 size={14} /> Organisation Access
                    </div>
                    <h1 className={styles.heading}>
                        Join the Code Penguin Network
                    </h1>
                    <p className={styles.description}>
                        Whether you&apos;re a college looking to run placements and assessments,
                        or a company hunting for campus talent — we&apos;ve got you covered.
                    </p>

                    <div className={styles.benefitsList}>
                        {[
                            "Dedicated organisation sub-domain & branding",
                            "Role-based dashboards for admins, faculty & students",
                            "End-to-end placement management tools",
                            "AI-powered assessment platform with 500+ questions",
                            "Real-time analytics & placement readiness insights",
                        ].map((b) => (
                            <div key={b} className={styles.benefitItem}>
                                <div className={styles.checkIcon}>
                                    <Check size={14} strokeWidth={3} />
                                </div>
                                <span>{b}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right card: form */}
                <div className={styles.card}>
                    {/* Org Type Toggle */}
                    <div className={styles.typeToggle}>
                        <button
                            type="button"
                            className={`${styles.typeBtn} ${orgType === "college" ? styles.typeBtnActive : ""}`}
                            onClick={() => setOrgType("college")}
                        >
                            <GraduationCap size={16} />
                            College / Institution
                        </button>
                        <button
                            type="button"
                            className={`${styles.typeBtn} ${orgType === "company" ? styles.typeBtnActive : ""}`}
                            onClick={() => setOrgType("company")}
                        >
                            <Briefcase size={16} />
                            Company / Partner
                        </button>
                    </div>

                    {error && (
                        <div className={styles.errorBox}>
                            <AlertCircle size={15} />
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className={styles.form}>
                        {/* ── Section: Basic Info ── */}
                        <div className={styles.sectionLabel}>Basic Information</div>

                        <div className={styles.row}>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>
                                    {orgType === "college" ? "Institution Name" : "Company Name"}{" "}
                                    <span className={styles.req}>*</span>
                                </label>
                                <input
                                    type="text"
                                    className={styles.input}
                                    placeholder={orgType === "college" ? "e.g. MVJCE" : "e.g. Infosys"}
                                    value={common.orgName}
                                    onChange={setC("orgName")}
                                    required
                                />
                            </div>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>
                                    Official Email <span className={styles.req}>*</span>
                                    <span className={styles.hint}> (no Gmail/Yahoo)</span>
                                </label>
                                <input
                                    type="email"
                                    className={styles.input}
                                    placeholder={orgType === "college" ? "tpo@college.edu.in" : "hr@company.com"}
                                    value={common.officialEmail}
                                    onChange={setC("officialEmail")}
                                    required
                                />
                            </div>
                        </div>

                        <div className={styles.row}>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>
                                    Contact Name <span className={styles.req}>*</span>
                                </label>
                                <input
                                    type="text"
                                    className={styles.input}
                                    placeholder="Dr. Ramesh Kumar"
                                    value={common.contactName}
                                    onChange={setC("contactName")}
                                    required
                                />
                            </div>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>
                                    Phone Number <span className={styles.req}>*</span>
                                </label>
                                <input
                                    type="tel"
                                    className={styles.input}
                                    placeholder="9876543210"
                                    value={common.contactPhone}
                                    onChange={setC("contactPhone")}
                                    required
                                />
                            </div>
                        </div>

                        <div className={styles.row}>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>
                                    Designation <span className={styles.req}>*</span>
                                </label>
                                <input
                                    type="text"
                                    className={styles.input}
                                    placeholder={
                                        orgType === "college"
                                            ? "Training & Placement Officer"
                                            : "Campus Relations Manager"
                                    }
                                    value={common.contactDesignation}
                                    onChange={setC("contactDesignation")}
                                    required
                                />
                            </div>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>Website</label>
                                <input
                                    type="text"
                                    className={styles.input}
                                    placeholder="codepenguin.com or https://codepenguin.com"
                                    value={common.website}
                                    onChange={setC("website")}
                                />
                            </div>
                        </div>

                        <div className={styles.row3}>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>
                                    City <span className={styles.req}>*</span>
                                </label>
                                <input
                                    type="text"
                                    className={styles.input}
                                    placeholder="Bengaluru"
                                    value={common.city}
                                    onChange={setC("city")}
                                    required
                                />
                            </div>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>
                                    State <span className={styles.req}>*</span>
                                </label>
                                <input
                                    type="text"
                                    className={styles.input}
                                    placeholder="Karnataka"
                                    value={common.state}
                                    onChange={setC("state")}
                                    required
                                />
                            </div>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>Country</label>
                                <select
                                    className={styles.select}
                                    value={common.country}
                                    onChange={setC("country")}
                                >
                                    <option value="India">India</option>
                                    <option value="United States">United States</option>
                                    <option value="United Kingdom">United Kingdom</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>
                        </div>

                        {/* ── Section: Type-specific ── */}
                        {orgType === "college" ? (
                            <>
                                <div className={styles.sectionLabel}>Institution Details</div>

                                <div className={styles.row}>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>
                                            Institution Type <span className={styles.req}>*</span>
                                        </label>
                                        <select
                                            className={styles.select}
                                            value={college.institutionSubType}
                                            onChange={setCol("institutionSubType")}
                                            required
                                        >
                                            <option value="">Select Type</option>
                                            <option value="Engineering College">Engineering College</option>
                                            <option value="University">University</option>
                                            <option value="Polytechnic">Polytechnic</option>
                                            <option value="School">School</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>
                                            Governance <span className={styles.req}>*</span>
                                        </label>
                                        <select
                                            className={styles.select}
                                            value={college.governanceType}
                                            onChange={setCol("governanceType")}
                                            required
                                        >
                                            <option value="">Select Governance</option>
                                            <option value="Private">Private</option>
                                            <option value="Government">Government</option>
                                            <option value="Autonomous">Autonomous</option>
                                        </select>
                                    </div>
                                </div>

                                <div className={styles.row}>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>AISHE / DTE Code</label>
                                        <input
                                            type="text"
                                            className={styles.input}
                                            placeholder="e.g. K010"
                                            value={college.orgCode}
                                            onChange={setCol("orgCode")}
                                        />
                                    </div>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>Affiliated University</label>
                                        <input
                                            type="text"
                                            className={styles.input}
                                            placeholder="e.g. VTU"
                                            value={college.affiliatedUniversity}
                                            onChange={setCol("affiliatedUniversity")}
                                        />
                                    </div>
                                </div>

                                <div className={styles.row3}>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>NAAC Grade</label>
                                        <select
                                            className={styles.select}
                                            value={college.naacGrade}
                                            onChange={setCol("naacGrade")}
                                        >
                                            <option value="">Select Grade</option>
                                            {["A++", "A+", "A", "B++", "B+", "B", "C", "N/A"].map((g) => (
                                                <option key={g} value={g}>{g}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>NBA Accredited</label>
                                        <select
                                            className={styles.select}
                                            value={college.nbaAccredited}
                                            onChange={setCol("nbaAccredited")}
                                        >
                                            <option value="">Select</option>
                                            <option value="true">Yes</option>
                                            <option value="false">No</option>
                                        </select>
                                    </div>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>Final Year Students</label>
                                        <input
                                            type="number"
                                            className={styles.input}
                                            placeholder="e.g. 450"
                                            value={college.finalYearStudents}
                                            onChange={setCol("finalYearStudents")}
                                            min="0"
                                        />
                                    </div>
                                </div>

                                <div className={styles.inputGroup}>
                                    <label className={styles.label}>Required Access Modules</label>
                                    <div className={styles.checkGrid}>
                                        {ACCESS_OPTIONS.map((o) => (
                                            <label key={o.value} className={styles.checkLabel}>
                                                <input
                                                    type="checkbox"
                                                    className={styles.checkbox}
                                                    checked={college.requiredAccess.includes(o.value)}
                                                    onChange={() =>
                                                        toggleMulti("requiredAccess", setCollege, o.value)
                                                    }
                                                />
                                                {o.label}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className={styles.sectionLabel}>Company Details</div>

                                <div className={styles.row}>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>
                                            Company Type <span className={styles.req}>*</span>
                                        </label>
                                        <select
                                            className={styles.select}
                                            value={company.companySubType}
                                            onChange={setCom("companySubType")}
                                            required
                                        >
                                            <option value="">Select Type</option>
                                            <option value="Hiring Company">Hiring Company</option>
                                            <option value="Training Partner">Training Partner</option>
                                            <option value="Assessment Partner">Assessment Partner</option>
                                            <option value="EdTech">EdTech</option>
                                            <option value="Startup">Startup</option>
                                            <option value="MNC">MNC</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>Company Size</label>
                                        <select
                                            className={styles.select}
                                            value={company.companySize}
                                            onChange={setCom("companySize")}
                                        >
                                            <option value="">Select Size</option>
                                            <option value="1-50">1–50 employees</option>
                                            <option value="50-200">50–200 employees</option>
                                            <option value="200+">200+ employees</option>
                                        </select>
                                    </div>
                                </div>

                                <div className={styles.row}>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>CIN Number</label>
                                        <input
                                            type="text"
                                            className={styles.input}
                                            placeholder="U72900MH2020PTC..."
                                            value={company.cinNumber}
                                            onChange={setCom("cinNumber")}
                                        />
                                    </div>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>GST Number</label>
                                        <input
                                            type="text"
                                            className={styles.input}
                                            placeholder="27AAABC1234D1Z5"
                                            value={company.gstNumber}
                                            onChange={setCom("gstNumber")}
                                        />
                                    </div>
                                </div>

                                <div className={styles.row}>
                                    <div className={styles.inputGroup}>
                                        <label className={styles.label}>Expected Students / Year</label>
                                        <input
                                            type="number"
                                            className={styles.input}
                                            placeholder="e.g. 500"
                                            value={company.expectedStudents}
                                            onChange={setCom("expectedStudents")}
                                            min="0"
                                        />
                                    </div>
                                </div>

                                <div className={styles.inputGroup}>
                                    <label className={styles.label}>Hiring Intent</label>
                                    <div className={styles.checkGrid}>
                                        {HIRING_OPTIONS.map((o) => (
                                            <label key={o.value} className={styles.checkLabel}>
                                                <input
                                                    type="checkbox"
                                                    className={styles.checkbox}
                                                    checked={company.hiringIntent.includes(o.value)}
                                                    onChange={() =>
                                                        toggleMulti("hiringIntent", setCompany, o.value)
                                                    }
                                                />
                                                {o.label}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}

                        {/* ── Section: Files ── */}
                        <div className={styles.sectionLabel}>Documents (Optional)</div>
                        <div className={styles.row}>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>Organisation Logo</label>
                                <label className={styles.fileLabel}>
                                    <Upload size={15} />
                                    {logoFile ? logoFile.name : "Upload logo (PNG / JPG)"}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className={styles.fileInput}
                                        onChange={(e) => setLogoFile(e.target.files[0] || null)}
                                    />
                                </label>
                            </div>
                            <div className={styles.inputGroup}>
                                <label className={styles.label}>
                                    {orgType === "college"
                                        ? "NAAC Cert / Affiliation Doc"
                                        : "Registration / GST Certificate"}
                                </label>
                                <label className={styles.fileLabel}>
                                    <Upload size={15} />
                                    {idProofFile ? idProofFile.name : "Upload document (PDF / image)"}
                                    <input
                                        type="file"
                                        accept="image/*,application/pdf"
                                        className={styles.fileInput}
                                        onChange={(e) => setIdProofFile(e.target.files[0] || null)}
                                    />
                                </label>
                            </div>
                        </div>

                        {/* ── Message ── */}
                        <div className={styles.inputGroup}>
                            <label className={styles.label}>Additional Message (Optional)</label>
                            <textarea
                                className={styles.textarea}
                                placeholder="Anything you'd like us to know..."
                                value={common.message}
                                onChange={setC("message")}
                                rows={3}
                            />
                        </div>

                        {/* ── Terms ── */}
                        <label className={styles.termsLabel}>
                            <input
                                type="checkbox"
                                className={styles.checkbox}
                                checked={common.agreedToTerms}
                                onChange={(e) =>
                                    setCommon((p) => ({ ...p, agreedToTerms: e.target.checked }))
                                }
                            />
                            I agree to the{" "}
                            <Link href="/terms" className={styles.termsLink}>
                                Terms of Service
                            </Link>{" "}
                            and confirm the information provided is accurate.{" "}
                            <span className={styles.req}>*</span>
                        </label>

                        <button
                            type="submit"
                            className={styles.submitBtn}
                            disabled={loading || !common.agreedToTerms}
                        >
                            {loading ? (
                                <>
                                    <span className={styles.spinner} />
                                    Submitting...
                                </>
                            ) : (
                                "Submit Request for Access"
                            )}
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
