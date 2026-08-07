"use client";
import { TrendingUp } from "lucide-react";

export default function MyProgressPage() {
  return (
    <div style={containerStyle}>
      <div style={cardStyle}>
        <div style={iconWrapStyle}>
          <TrendingUp size={48} style={{ color: "#EC4899" }} />
        </div>
        <h1 style={headingStyle}>My Progress</h1>
        <p style={subtitleStyle}>Coming Soon</p>
        <p style={descStyle}>
          Track your learning journey with detailed analytics and progress charts. This feature is coming soon!
        </p>
        <div style={badgeStyle}>🚀 Under Development</div>
      </div>
    </div>
  );
}

const containerStyle = { display: "flex", justifyContent: "center", alignItems: "center", minHeight: "70vh", padding: "40px 20px" };
const cardStyle = { textAlign: "center", maxWidth: 480, padding: "48px 40px", background: "var(--card-bg, #fff)", border: "1px solid var(--border-color, #e2e8f0)", borderRadius: 16, boxShadow: "0 4px 24px rgba(0,0,0,0.06)" };
const iconWrapStyle = { width: 88, height: 88, borderRadius: "50%", background: "rgba(236,72,153,0.08)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" };
const headingStyle = { fontSize: "1.5rem", fontWeight: 700, color: "var(--text-primary, #1e293b)", margin: "0 0 8px" };
const subtitleStyle = { fontSize: "1.1rem", fontWeight: 600, color: "#EC4899", margin: "0 0 12px" };
const descStyle = { fontSize: "0.9rem", color: "var(--text-secondary, #64748b)", lineHeight: 1.6, margin: "0 0 20px" };
const badgeStyle = { display: "inline-block", padding: "8px 20px", background: "rgba(236,72,153,0.08)", color: "#EC4899", borderRadius: 100, fontSize: "0.82rem", fontWeight: 600 };
