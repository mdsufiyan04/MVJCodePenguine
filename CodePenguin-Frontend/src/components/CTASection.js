"use client";
import Link from "next/link";
import { CalendarCheck, Phone, School } from "lucide-react";
import styles from "./CTASection.module.css";

export default function CTASection() {
  return (
    <section id="cta" className="section">
      <div className="container">
        <div className={styles.banner}>
          <h2 className={styles.heading}>
            Transform Your Placement Preparation Strategy Today
          </h2>
          <p className={styles.description}>
            Join institutions that are achieving measurable placement outcomes through structured, data-driven preparation.
          </p>
          <div className={styles.buttons}>
            <Link href="/request-demo" className="btn btn-cta">
              <CalendarCheck size={18} />
              Schedule Demo
            </Link>
            <Link href="/request-access" className="btn btn-outline">
              <School size={18} />
              Institutional Signup
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
