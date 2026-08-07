"use client";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useInView } from "react-intersection-observer";
import { ArrowRight } from "lucide-react";
import styles from "./Solution.module.css";

/* ─── Theme Hook ─── */
function useThemeMode() {
  const [isLight, setIsLight] = useState(false);
  useEffect(() => {
    const check = () => setIsLight(document.documentElement.dataset.theme === "light");
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  return isLight;
}

/* ═══════════════════════════════════════════
   SATELLITE DATA
   ═══════════════════════════════════════════ */
const satellites = [
  { id: 1, name: "Question Banks",      color: "#10b981", badge: "500+",          angle: 300, description: "500+ curated questions across all topics and difficulty levels.",   emoji: "📚" },
  { id: 2, name: "Company Profiles",    color: "#f59e0b", badge: "50+ Companies", angle: 0,   description: "Detailed hiring patterns and processes for 50+ top companies.",      emoji: "🏢" },
  { id: 3, name: "Analytics Dashboard", color: "#a78bfa", badge: "Real-time",     angle: 60,  description: "Real-time performance insights and progress tracking dashboards.",    emoji: "📊" },
  { id: 4, name: "Readiness Scoring",   color: "#34d399", badge: "92% Ready",     angle: 120, description: "Comprehensive AI-driven readiness assessment for placements.",        emoji: "🎯" },
  { id: 5, name: "Role-Based Tracks",   color: "#06b6d4", badge: "5 Roles",       angle: 180, description: "Specialized prep tracks for SDE, QA, Analyst, PM and more.",         emoji: "🛤️" },
  { id: 6, name: "Mock Tests",          color: "#ec4899", badge: "Timed",         angle: 240, description: "Realistic timed mock assessments to build exam confidence.",          emoji: "⏱️" },
];

/* ═══════════════════════════════════════════
   CONNECTOR LINE
   ═══════════════════════════════════════════ */
const ConnectorLine = ({ x1, y1, x2, y2, color, id, isVisible, isActive }) => {
  const gradId = `lg-${id}`;
  return (
    <g>
      <defs>
        <linearGradient id={gradId} x1={x1} y1={y1} x2={x2} y2={y2} gradientUnits="userSpaceOnUse">
          <stop offset="0%"   stopColor="#5B9FED"  stopOpacity="0.2" />
          <stop offset="50%"  stopColor={color}    stopOpacity={isActive ? 0.95 : 0.55} />
          <stop offset="100%" stopColor={color}    stopOpacity="0.1" />
        </linearGradient>
      </defs>
      {/* Active glow line */}
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2}
        stroke={color}
        strokeWidth={5}
        initial={{ opacity: 0 }}
        animate={{ opacity: isActive ? 0.18 : 0 }}
        transition={{ duration: 0.6 }}
      />
      {/* Dashed gradient line */}
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2}
        stroke={`url(#${gradId})`}
        strokeWidth={isActive ? 2.2 : 1.5}
        strokeDasharray="6 4"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={isVisible ? { pathLength: 1, opacity: 0.75 } : { pathLength: 0, opacity: 0 }}
        transition={{
          pathLength: { duration: 0.7, delay: 0.5 + id * 0.08 },
          opacity:    { duration: 0.4, delay: 0.5 + id * 0.08 },
        }}
      />
    </g>
  );
};

/* ═══════════════════════════════════════════
   SATELLITE NODE — auto-highlight, no hover
   ═══════════════════════════════════════════ */
const SatelliteNode = ({ satellite, cx, cy, radius, isVisible, isLight, isActive }) => {
  const rad  = (satellite.angle * Math.PI) / 180;
  const nx   = Math.round((cx + radius * Math.cos(rad)) * 100) / 100;
  const ny   = Math.round((cy + radius * Math.sin(rad)) * 100) / 100;
  const nodeR  = 30;
  const badgeW = Math.max(satellite.badge.length * 7.5 + 20, 40);
  const badgeH = 18;

  return (
    <>
      <ConnectorLine x1={cx} y1={cy} x2={nx} y2={ny}
        color={satellite.color} id={satellite.id}
        isVisible={isVisible} isActive={isActive}
      />
      <motion.g
        initial={{ scale: 0, opacity: 0 }}
        animate={isVisible ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
        transition={{ duration: 0.5, delay: 0.6 + satellite.id * 0.09, type: "spring", stiffness: 200, damping: 20 }}
      >
        {/* Soft glow ring — fades in when active, fades out when not */}
        <motion.circle cx={nx} cy={ny} r={nodeR + 14}
          fill={satellite.color}
          initial={{ opacity: 0, scale: 1 }}
          animate={{ opacity: isActive ? 0.22 : 0, scale: isActive ? 1.08 : 1 }}
          transition={{ duration: 0.7, ease: "easeInOut" }}
          style={{ filter: "blur(6px)" }}
        />
        {/* Outer pulse ring — only when active */}
        <motion.circle cx={nx} cy={ny} r={nodeR + 20}
          fill="none"
          stroke={satellite.color}
          strokeWidth="1"
          initial={{ opacity: 0, scale: 1 }}
          animate={{
            opacity: isActive ? [0.4, 0, 0.4] : 0,
            scale:   isActive ? [1, 1.12, 1] : 1,
          }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        />
        {/* Main circle */}
        <motion.circle cx={nx} cy={ny} r={nodeR}
          fill={isLight ? "#ffffff" : "#1a2035"}
          stroke={satellite.color}
          initial={{ strokeWidth: 1.8 }}
          animate={{ strokeWidth: isActive ? 2.8 : 1.8 }}
          transition={{ duration: 0.5 }}
          style={{ filter: isActive ? `drop-shadow(0 0 10px ${satellite.color}70)` : "none" }}
        />
        {/* Emoji */}
        <text x={nx} y={ny} fontSize="20" textAnchor="middle" dominantBaseline="central" style={{ userSelect: "none" }}>
          {satellite.emoji}
        </text>
        {/* Badge */}
        <g>
          <rect
            x={nx - badgeW / 2}
            y={ny - nodeR - badgeH - 5}
            width={badgeW}
            height={badgeH}
            rx={badgeH / 2}
            fill={satellite.color}
          />
          <text
            x={nx}
            y={ny - nodeR - badgeH / 2 - 5}
            fontSize="8.5"
            fill="#fff"
            textAnchor="middle"
            dominantBaseline="central"
            fontWeight="700"
            fontFamily="system-ui,sans-serif"
          >
            {satellite.badge}
          </text>
        </g>
        {/* Label */}
        <text
          x={nx} y={ny + nodeR + 16}
          fontSize="10.5" fill={satellite.color}
          textAnchor="middle" fontWeight="600"
          fontFamily="system-ui,sans-serif"
          opacity={isActive ? 1 : 0.72}
        >
          {satellite.name}
        </text>
      </motion.g>
    </>
  );
};

/* ═══════════════════════════════════════════
   FIXED DESCRIPTION PANEL — no tooltip, no popup
   ═══════════════════════════════════════════ */
const DescriptionPanel = ({ satellite, isLight }) => {
  return (
    <div style={{
      height: 72,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      marginTop: 8,
    }}>
      <AnimatePresence mode="wait">
        <motion.div
          key={satellite.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.45, ease: "easeInOut" }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "12px 20px",
            borderRadius: 14,
            background: isLight
              ? "rgba(255,255,255,0.75)"
              : "rgba(255,255,255,0.04)",
            border: `1px solid ${satellite.color}35`,
            boxShadow: isLight
              ? `0 4px 20px rgba(0,0,0,0.07), 0 0 0 1px ${satellite.color}18`
              : `0 0 20px ${satellite.color}12`,
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            maxWidth: 480,
            width: "100%",
          }}
        >
          {/* Colour accent bar */}
          <div style={{
            width: 4, height: 40, borderRadius: 3,
            background: satellite.color, flexShrink: 0,
          }} />
          <div>
            <div style={{
              fontSize: 13, fontWeight: 700, color: satellite.color,
              fontFamily: "system-ui, sans-serif", marginBottom: 4, lineHeight: 1.2,
            }}>
              {satellite.emoji} {satellite.name}
            </div>
            <div style={{
              fontSize: 12.5, color: isLight ? "#4a5568" : "#94a3b8",
              fontFamily: "system-ui, sans-serif", lineHeight: 1.5,
            }}>
              {satellite.description}
            </div>
          </div>
          {/* Dot indicators — one dot per satellite, filled for active */}
          <div style={{ display: "flex", gap: 5, marginLeft: "auto", flexShrink: 0 }}>
            {satellites.map(s => (
              <div key={s.id} style={{
                width: 6, height: 6, borderRadius: "50%",
                background: s.id === satellite.id ? satellite.color : (isLight ? "rgba(0,0,0,0.15)" : "rgba(255,255,255,0.18)"),
                transition: "background 0.4s",
              }} />
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

/* ═══════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════ */
export default function Solution() {
  const isLight = useThemeMode();
  const { ref, inView } = useInView({ threshold: 0.25, triggerOnce: true });
  const [cyclingWord, setCyclingWord] = useState("structured");
  const [activeIdx, setActiveIdx] = useState(0);

  /* Cycle through heading words */
  const words = ["structured", "intelligent", "data-driven", "adaptive"];
  useEffect(() => {
    const interval = setInterval(() => {
      setCyclingWord(prev => {
        const i = words.indexOf(prev);
        return words[(i + 1) % words.length];
      });
    }, 2500);
    return () => clearInterval(interval);
  }, []);

  /* Auto-cycle nodes — starts when section enters view */
  useEffect(() => {
    if (!inView) return;
    const interval = setInterval(() => {
      setActiveIdx(prev => (prev + 1) % satellites.length);
    }, 2800);
    return () => clearInterval(interval);
  }, [inView]);

  const cx     = 300;
  const cy     = 200;
  const radius = 145;
  const activeSat = satellites[activeIdx];

  return (
    <section id="solution" className={`section ${styles.section}`} ref={ref}>
      <div className={styles.container}>
        {/* Left Side */}
        <motion.div
          className={styles.leftSide}
          initial={{ x: -40, opacity: 0 }}
          animate={inView ? { x: 0, opacity: 1 } : { x: -40, opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <h2 className={styles.heading}>
            A Unified Placement Preparation Ecosystem
          </h2>
          <motion.p
            className={styles.description}
            initial={{ opacity: 0 }}
            animate={inView ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            This portal provides a{" "}
            <AnimatePresence mode="wait">
              <motion.span
                key={cyclingWord}
                className={styles.cyclingWord}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
              >
                {cyclingWord}
              </motion.span>
            </AnimatePresence>
            , role-aware, and analytics-driven system that aligns student preparation with actual campus hiring patterns.
          </motion.p>
          <motion.a
            href="#features"
            className={styles.ctaButton}
            initial={{ y: 16, opacity: 0 }}
            animate={inView ? { y: 0, opacity: 1 } : { y: 16, opacity: 0 }}
            transition={{ duration: 0.4, delay: 0.35 }}
            whileHover={{ scale: 1.04, transition: { duration: 0.2 } }}
          >
            Explore Features <ArrowRight size={18} />
          </motion.a>
        </motion.div>

        {/* Right Side — Ecosystem */}
        <div className={styles.rightSide} style={{ position: "relative" }}>
          <svg
            className={styles.ecosystem}
            viewBox="0 0 600 400"
            xmlns="http://www.w3.org/2000/svg"
            style={{ overflow: "visible" }}
          >
            <defs>
              <radialGradient id="ambientGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%"   stopColor="#3b82f6" stopOpacity={isLight ? "0.12" : "0.18"} />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%"   stopColor="#5B9FED" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#5B9FED" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="studentFill" cx="40%" cy="35%" r="65%">
                <stop offset="0%"   stopColor="#74b3ff" />
                <stop offset="100%" stopColor="#3b82f6" />
              </radialGradient>
            </defs>

            {isLight && <rect width="600" height="400" fill="rgba(241,245,249,0.45)" rx="16" />}
            <ellipse cx={cx} cy={cy} rx="180" ry="140" fill="url(#ambientGlow)" />

            {/* Static orbit ring */}
            <motion.circle cx={cx} cy={cy} r={radius}
              fill="none"
              stroke={isLight ? "#94a3b8" : "#5B9FED"}
              strokeWidth="0.5"
              strokeDasharray="4 9"
              initial={{ opacity: 0 }}
              animate={inView ? { opacity: isLight ? 0.25 : 0.18 } : { opacity: 0 }}
              transition={{ duration: 0.8, delay: 0.4 }}
            />

            {/* Satellites */}
            {satellites.map((s, i) => (
              <SatelliteNode
                key={s.id}
                satellite={s}
                cx={cx} cy={cy}
                radius={radius}
                isVisible={inView}
                isLight={isLight}
                isActive={i === activeIdx}
              />
            ))}

            {/* Central Student Node */}
            <motion.g
              initial={{ scale: 0, opacity: 0 }}
              animate={inView ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
              transition={{ duration: 0.6, delay: 0.35, type: "spring", stiffness: 200, damping: 20 }}
            >
              <motion.circle cx={cx} cy={cy} r={56}
                fill="none" stroke="#5B9FED" strokeWidth="0.8"
                initial={{ scale: 1, opacity: 0.2 }}
                animate={{ scale: [1, 1.12, 1], opacity: [0.2, 0, 0.2] }}
                transition={{ duration: 4, repeat: Infinity, ease: "easeOut" }}
              />
              <circle cx={cx} cy={cy} r="60" fill="url(#centerGlow)" />
              <circle cx={cx} cy={cy} r="44"
                fill="url(#studentFill)"
                stroke="#7BB4F9"
                strokeWidth="2.5"
                style={{ filter: "drop-shadow(0 0 14px rgba(91,159,237,0.45))" }}
              />
              <circle cx={cx} cy={cy - 10} r="10" fill="white" opacity="0.95" />
              <path d={`M ${cx - 16} ${cy + 21} Q ${cx} ${cy + 8} ${cx + 16} ${cy + 21}`}
                fill="white" opacity="0.95" />
              <text x={cx} y={cy + 63}
                fontSize="14" fill={isLight ? "#2563eb" : "#5B9FED"}
                textAnchor="middle" fontWeight="700"
                fontFamily="system-ui,sans-serif"
                style={{ letterSpacing: "0.05em" }}
              >
                Student
              </text>
            </motion.g>
          </svg>

          {/* Fixed description panel — replaces tooltip */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.5, delay: 1.2 }}
          >
            <DescriptionPanel satellite={activeSat} isLight={isLight} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
