"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { useInView } from "react-intersection-observer";
import { useResponsive } from "@/context/ResponsiveProvider";
import styles from "./Problem.module.css";

/* ═══════════════════════════════════════════
   CUSTOM SVG ICONS
   ═══════════════════════════════════════════ */

// Icon 1: Fragmented Puzzle Pieces
const FragmentedIcon = ({ isHovered }) => (
  <svg width="56" height="56" viewBox="0 0 56 56" fill="none">
    <motion.g
      animate={isHovered ? { x: -6, y: -6, rotate: -20 } : { x: 0, y: 0, rotate: 0 }}
      transition={{ duration: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
    >
      <rect x="8" y="8" width="14" height="14" fill="#ef4444" stroke="#dc2626" strokeWidth="2" rx="2" />
    </motion.g>
    <motion.g
      animate={isHovered ? { x: 6, y: -4, rotate: 15 } : { x: 0, y: 0, rotate: 0 }}
      transition={{ duration: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
    >
      <rect x="26" y="8" width="14" height="14" fill="#f87171" stroke="#dc2626" strokeWidth="2" rx="2" />
    </motion.g>
    <motion.g
      animate={isHovered ? { x: -4, y: 6, rotate: -10 } : { x: 0, y: 0, rotate: 0 }}
      transition={{ duration: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
    >
      <rect x="8" y="26" width="14" height="14" fill="#ef4444" stroke="#dc2626" strokeWidth="2" rx="2" />
      <text x="12" y="36" fontSize="10" fill="#fff" fontWeight="700">?</text>
    </motion.g>
    <motion.g
      initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
      animate={isHovered ? { x: 6, y: 6, rotate: 25, opacity: isHovered ? 0.3 : 1 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
      transition={{ duration: 0.4, ease: [0.34, 1.56, 0.64, 1] }}
    >
      <rect x="26" y="26" width="14" height="14" fill="#f87171" stroke="#dc2626" strokeWidth="2" rx="2" />
    </motion.g>
  </svg>
);

// Icon 2: Building with Question Mark
const CompanyTrackingIcon = ({ isHovered }) => (
  <svg width="60" height="60" viewBox="0 0 60 60" fill="none">
    <motion.g
      animate={isHovered ? { x: [-2, 2, -2, 0], transition: { duration: 0.6, times: [0, 0.33, 0.66, 1] } } : { x: 0 }}
    >
      <rect x="15" y="20" width="30" height="28" fill="#1a1f2e" stroke="#ef4444" strokeWidth="2" rx="2" />
      <rect x="20" y="25" width="4" height="4" fill="#ef4444" />
      <rect x="28" y="25" width="4" height="4" fill="#ef4444" />
      <rect x="36" y="25" width="4" height="4" fill="#ef4444" />
      <rect x="20" y="33" width="4" height="4" fill="#ef4444" />
      <rect x="36" y="33" width="4" height="4" fill="#ef4444" />
    </motion.g>
    <motion.text
      x="30" y="38" fontSize="18" fill="#ef4444" fontWeight="700" textAnchor="middle"
      animate={isHovered ? { scale: 1.35, rotate: 360 } : { scale: 1, rotate: 0 }}
      transition={{ duration: 0.6 }}
    >
      ?
    </motion.text>
    {isHovered && (
      <motion.circle
        cx="30" cy="30" r="25"
        stroke="#ef4444" strokeWidth="2" fill="none"
        initial={{ scale: 0, opacity: 1 }}
        animate={{ scale: 2, opacity: 0 }}
        transition={{ duration: 0.6, repeat: Infinity }}
      />
    )}
  </svg>
);

// Icon 3: Tangled Code Brackets
const PracticeIcon = ({ isHovered }) => (
  <svg width="58" height="58" viewBox="0 0 58 58" fill="none">
    <motion.g
      animate={isHovered ? { x: [0, -6, 6, -3, 0], y: [0, 3, -3, 6, 0] } : { x: 0, y: 0 }}
      transition={{ duration: 0.3, times: [0, 0.25, 0.5, 0.75, 1] }}
    >
      <path d="M15,20 L10,25 L15,30" stroke="#ef4444" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M43,20 L48,25 L43,30" stroke="#ef4444" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M25,15 L20,35" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M38,15 L33,35" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="29" cy="25" r="2" fill="#ef4444" />
      <text x="18" y="42" fontSize="12" fill="#ef4444" fontWeight="700">X</text>
      <text x="38" y="42" fontSize="12" fill="#ef4444" fontWeight="700">X</text>
    </motion.g>
  </svg>
);

// Icon 4: Empty Dashboard
const AnalyticsIcon = ({ isHovered }) => (
  <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
    <rect x="8" y="8" width="48" height="48" fill="#1a1f2e" stroke="#ef4444" strokeWidth="2" rx="4" />
    <line x1="12" y1="48" x2="52" y2="48" stroke="#ef4444" strokeWidth="1.5" />
    <line x1="12" y1="48" x2="12" y2="16" stroke="#ef4444" strokeWidth="1.5" />
    <rect x="18" y="40" width="6" height="0" fill="#6b7280" />
    <rect x="28" y="40" width="6" height="0" fill="#6b7280" />
    <rect x="38" y="40" width="6" height="0" fill="#6b7280" />
    <motion.text
      x="20" y="18" fontSize="10" fill="#ef4444" fontWeight="700"
      animate={isHovered ? { y: [18, 10, 18] } : { y: 18 }}
      transition={{ duration: 0.5, repeat: isHovered ? Infinity : 0, repeatDelay: 0.3 }}
    >
      ??
    </motion.text>
    <motion.text
      x="30" y="20" fontSize="10" fill="#ef4444" fontWeight="700"
      animate={isHovered ? { y: [20, 12, 20] } : { y: 20 }}
      transition={{ duration: 0.5, delay: 0.2, repeat: isHovered ? Infinity : 0, repeatDelay: 0.3 }}
    >
      ??
    </motion.text>
    <motion.text
      x="40" y="19" fontSize="10" fill="#ef4444" fontWeight="700"
      animate={isHovered ? { y: [19, 11, 19] } : { y: 19 }}
      transition={{ duration: 0.5, delay: 0.4, repeat: isHovered ? Infinity : 0, repeatDelay: 0.3 }}
    >
      ??
    </motion.text>
    <text x="16" y="56" fontSize="7" fill="#ef4444">No Data</text>
  </svg>
);

// Icon 5: Crossed-Out Role Badges
const RoleBasedIcon = ({ isHovered }) => {
  const roles = ["SDE", "QA", "PM", "Dev", "Ops"];
  return (
    <svg width="68" height="68" viewBox="0 0 68 68" fill="none">
      {roles.map((role, i) => {
        const angle = (i * 72 - 90) * (Math.PI / 180);
        const x = 34 + Math.cos(angle) * 18;
        const y = 34 + Math.sin(angle) * 18;
        return (
          <motion.g key={i}>
            <rect x={x - 10} y={y - 6} width="20" height="12" fill="#374151" stroke="#6b7280" strokeWidth="1" rx="6" />
            <text x={x} y={y + 3} fontSize="6" fill="#9ca3af" textAnchor="middle" fontWeight="600">{role}</text>
            <motion.line
              x1={x - 10} y1={y - 6} x2={x + 10} y2={y + 6}
              stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={isHovered ? { pathLength: 1 } : { pathLength: 0 }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
            />
          </motion.g>
        );
      })}
      <text x="34" y="58" fontSize="7" fill="#ef4444" textAnchor="middle" fontWeight="600">Generic Prep</text>
    </svg>
  );
};

/* ═══════════════════════════════════════════
   PROBLEM DATA
   ═══════════════════════════════════════════ */
const problems = [
  {
    id: 1,
    number: "01",
    title: "Fragmented Preparation Methods",
    desc: "Students rely on scattered resources with no structured learning path aligned to placement requirements.",
    stat: "78% affected",
    Icon: FragmentedIcon,
    cardClass: "cardThird",
    offsetTop: "0px",
    delay: 0.1,
  },
  {
    id: 2,
    number: "02",
    title: "No Company-Specific Tracking",
    desc: "Zero visibility into which companies require what skills, making targeted preparation impossible.",
    stat: "0 insights",
    Icon: CompanyTrackingIcon,
    cardClass: "cardThird",
    offsetTop: "12px",
    delay: 0.25,
  },
  {
    id: 3,
    number: "03",
    title: "Lack of Structured Practice",
    desc: "No organized coding and aptitude practice tailored to actual campus hiring patterns.",
    stat: "No structure",
    Icon: PracticeIcon,
    cardClass: "cardThird",
    offsetTop: "0px",
    delay: 0.4,
  },
  {
    id: 4,
    number: "04",
    title: "No Measurable Analytics for TPOs",
    desc: "Training & Placement Officers lack data-driven insights into student readiness and batch performance.",
    stat: "No metrics",
    Icon: AnalyticsIcon,
    cardClass: "cardHalf",
    offsetTop: "0px",
    delay: 0.55,
  },
  {
    id: 5,
    number: "05",
    title: "No Role-Based Readiness Evaluation",
    desc: "Generic preparation ignores the distinct skill requirements of SDE, QA, Analyst, and other roles.",
    stat: "All roles missed",
    Icon: RoleBasedIcon,
    cardClass: "cardHalf",
    offsetTop: "12px",
    delay: 0.7,
  },
];

/* ═══════════════════════════════════════════
   PROBLEM CARD COMPONENT
   ═══════════════════════════════════════════ */
const ProblemCard = ({ problem, inView }) => {
  const [isHovered, setIsHovered] = useState(false);
  const { Icon } = problem;
  const { width } = useResponsive();
  const isMobileView = width > 0 && width <= 768;

  return (
    <motion.div
      className={`${styles.card} ${styles[problem.cardClass]}`}
      style={isMobileView ? {} : { marginTop: problem.offsetTop }}
      initial={{ opacity: 0, y: 60, filter: "blur(4px)" }}
      animate={inView ? { opacity: 1, y: 0, filter: "blur(0px)" } : { opacity: 0, y: 60, filter: "blur(4px)" }}
      transition={{
        duration: 0.5,
        delay: problem.delay,
        ease: [0.4, 0, 0.2, 1],
      }}
      whileHover={{
        y: -12,
        rotateX: 6,
        scale: 1.02,
        transition: {
          duration: 0.35,
          ease: [0.34, 1.56, 0.64, 1],
        },
      }}
      onHoverStart={() => setIsHovered(true)}
      onHoverEnd={() => setIsHovered(false)}
    >
      {/* Number prefix */}
      <div className={styles.number}>{problem.number}</div>

      {/* Stat badge */}
      <motion.div
        className={styles.stat}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={inView ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.8 }}
        transition={{ delay: problem.delay + 0.4 }}
      >
        {problem.stat}
      </motion.div>

      {/* Icon */}
      <div className={styles.iconWrap}>
        <Icon isHovered={isHovered} />
      </div>

      {/* Content */}
      <h3 className={styles.cardTitle}>{problem.title}</h3>
      <p className={styles.cardDesc}>{problem.desc}</p>
    </motion.div>
  );
};

/* ═══════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════ */
export default function Problem() {
  const { ref, inView } = useInView({
    threshold: 0.1,
    triggerOnce: true,
  });

  return (
    <section id="problem" className={`section section-alt ${styles.section}`} ref={ref}>
      {/* Floating warning symbols */}
      <div className={styles.floatingWarnings}>
        <motion.div
          className={styles.warning}
          style={{ top: "15%", left: "8%" }}
          animate={{ y: [0, -30, 0] }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        >
          !
        </motion.div>
        <motion.div
          className={styles.warning}
          style={{ top: "35%", right: "12%" }}
          animate={{ y: [0, 25, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
        >
          !
        </motion.div>
        <motion.div
          className={styles.warning}
          style={{ bottom: "20%", left: "15%" }}
          animate={{ y: [0, -20, 0] }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        >
          !
        </motion.div>
      </div>

      <div className="container">
        {/* Heading */}
        <motion.div
          className={styles.headingWrap}
          initial={{ x: -60, opacity: 0 }}
          animate={inView ? { x: 0, opacity: 1 } : { x: -60, opacity: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <h2 className={styles.heading}>
            Why Traditional Placement Preparation Fails
          </h2>
          <motion.div
            className={styles.underline}
            initial={{ width: 0 }}
            animate={inView ? { width: 180 } : { width: 0 }}
            transition={{ duration: 0.5, delay: 0.3, ease: "easeOut" }}
          />
          <motion.p
            className={styles.subtext}
            initial={{ opacity: 0, filter: "blur(2px)" }}
            animate={inView ? { opacity: 0.8, filter: "blur(0px)" } : { opacity: 0, filter: "blur(2px)" }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            Institutions face systemic challenges that prevent students from reaching their placement potential.
          </motion.p>
        </motion.div>

        {/* Cards Grid */}
        <div className={styles.grid}>
          {problems.map((problem) => (
            <ProblemCard key={problem.id} problem={problem} inView={inView} />
          ))}
        </div>

        {/* Red glow beneath largest card */}
        <motion.div
          className={styles.redGlow}
          initial={{ opacity: 0.08, scale: 1 }}
          animate={{ opacity: [0.08, 0.18, 0.08], scale: [1, 1.15, 1] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>
    </section>
  );
}
