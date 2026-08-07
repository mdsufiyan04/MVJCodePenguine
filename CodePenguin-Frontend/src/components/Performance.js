"use client";
import { Users, Lock, ShieldCheck, FlaskConical, Clock, Server } from "lucide-react";
import styles from "./Performance.module.css";

const highlights = [
  { icon: <Users size={22} />, label: "500+ Concurrent Users" },
  { icon: <Lock size={22} />, label: "Encrypted Authentication" },
  { icon: <ShieldCheck size={22} />, label: "Role-Based Access Control" },
  { icon: <FlaskConical size={22} />, label: "Sandboxed Code Execution" },
  { icon: <Clock size={22} />, label: "99% Uptime" },
  { icon: <Server size={22} />, label: "Scalable Architecture" },
];

export default function Performance() {
  return (
    <section id="performance" className="section section-alt">
      <div className="container">
        <h2 className="section-title">
          Performance &amp; Security
        </h2>
        <p className="section-subtitle">
          Enterprise-grade infrastructure built for institutional trust.
        </p>

        <div className={styles.grid}>
          {highlights.map((h, i) => (
            <div key={i} className={styles.item}>
              <div className={styles.itemIcon}>{h.icon}</div>
              <span className={styles.itemLabel}>{h.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
