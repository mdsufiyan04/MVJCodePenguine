"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useResponsive } from "@/context/ResponsiveProvider";
import ThemeToggle from "@/components/ThemeToggle";
import ThemeLogo from "@/components/ThemeLogo";
import styles from "./Navbar.module.css";

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { width, isMobile, isTablet } = useResponsive();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 120);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Auto-close mobile menu when resizing to desktop
  useEffect(() => {
    if (!isMobile && !isTablet) {
      setMobileOpen(false);
    }
  }, [isMobile, isTablet]);

  const logoWidth = width <= 768 ? 175 : 240;
  const logoHeight = width <= 768 ? 48 : 68;


  return (
    <nav className={`${styles.navbar} ${scrolled ? styles.scrolled : ""}`}>
      <div className={`container ${styles.inner}`}>
        <Link href="/" className={styles.logo}>
          <ThemeLogo width={logoWidth} height={logoHeight} priority />
        </Link>

        <div className={`${styles.links} ${mobileOpen ? styles.open : ""}`}>
          <a href="#features" className={styles.navLink} onClick={() => setMobileOpen(false)}>Features</a>
          <a href="#how-it-works" className={styles.navLink} onClick={() => setMobileOpen(false)}>How It Works</a>
          
          <ThemeToggle />

          <Link 
            href="/request-demo" 
            className="btn btn-cta" 
            onClick={() => setMobileOpen(false)}
          >
            Request Demo
          </Link>
          
          <Link 
            href="/auth" 
            className="btn btn-cta" 
            onClick={() => setMobileOpen(false)}
          >
            Login
          </Link>
        </div>

        <button
          className={styles.hamburger}
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
    </nav>
  );
}
