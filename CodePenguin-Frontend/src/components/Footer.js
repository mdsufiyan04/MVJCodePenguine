"use client";
import Link from "next/link";
import { Mail } from "lucide-react";
import ThemeLogo from "@/components/ThemeLogo";
import styles from "./Footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.columns}>
          <div className={styles.brand}>
            <div className={styles.logo}>
              <ThemeLogo width={250} height={60} />
            </div>
            <p className={styles.brandDesc}>
              A centralized placement preparation and assessment platform built for engineering institutions.
            </p>
          </div>

          <div className={styles.col}>
            <h4>Modules</h4>
            <Link href="#features">Role-Based Prep</Link>
            <Link href="#features">Question Engine</Link>
            <Link href="#features">Coding Evaluation</Link>
            <Link href="#features">Company Prep</Link>
            <Link href="#features">Analytics</Link>
          </div>

          <div className={styles.col}>
            <h4>Contact</h4>
            <a href="mailto:support@codepenguin.tech" className={styles.emailLink}>
              <Mail size={16} />
              support@codepenguin.tech
            </a>
          </div>
        </div>

        <div className={styles.bottom}>
          <p>&copy; {new Date().getFullYear()} CodePenguin. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
