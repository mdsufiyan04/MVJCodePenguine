"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useInView } from "react-intersection-observer";
import CountUp from "react-countup";
import {
  School, Users, Target, Building2, Code2
} from "lucide-react";
import styles from "./Hero.module.css";

/* ─────────── Typewriter Data ─────────── */
const CODE_TOKENS = [
  { text: "const ", cls: "keyword" },
  { text: "assessment", cls: "fn" },
  { text: " = {\n", cls: "bracket" },
  { text: '  role: ', cls: "plain" },
  { text: '"SDE"', cls: "string" },
  { text: ",\n", cls: "plain" },
  { text: '  company: ', cls: "plain" },
  { text: '"Google"', cls: "string" },
  { text: ",\n", cls: "plain" },
  { text: "  topics: [", cls: "plain" },
  { text: '"DSA"', cls: "string" },
  { text: ", ", cls: "plain" },
  { text: '"System Design"', cls: "string" },
  { text: "],\n", cls: "plain" },
  { text: "  readinessScore: ", cls: "plain" },
  { text: "92", cls: "num" },
  { text: ",\n", cls: "plain" },
  { text: '  status: ', cls: "plain" },
  { text: '"✅ Placement Ready"', cls: "string" },
  { text: "\n", cls: "plain" },
  { text: "};", cls: "bracket" },
];

/* ─────────── Language Carousel ─────────── */
const LANGS = [
  { name: "Python",     dot: "#3572A5" },
  { name: "Java",       dot: "#b07219" },
  { name: "JavaScript", dot: "#f1e05a" },
  { name: "C++",        dot: "#f34b7d" },
  { name: "Go",         dot: "#00ADD8" },
];

/* ─────────── Typewriter Hook ─────────── */
function useTypewriter(tokens, speed = 60, startDelay = 800) {
  const [chunks, setChunks] = useState([]);
  const [cursorOn, setCursorOn] = useState(true);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setStarted(true), startDelay);
    return () => clearTimeout(t);
  }, [startDelay]);

  useEffect(() => {
    if (!started) return;
    let tIdx = 0, cIdx = 0;
    const buf = [];
    const iv = setInterval(() => {
      if (tIdx >= tokens.length) { clearInterval(iv); return; }
      const tok = tokens[tIdx];
      if (cIdx === 0) buf.push({ text: "", cls: tok.cls });
      buf[buf.length - 1].text += tok.text[cIdx];
      cIdx++;
      if (cIdx >= tok.text.length) { tIdx++; cIdx = 0; }
      setChunks([...buf]);
    }, speed);
    return () => clearInterval(iv);
  }, [started]);

  useEffect(() => {
    const iv = setInterval(() => setCursorOn(v => !v), 530);
    return () => clearInterval(iv);
  }, []);

  return { chunks, cursorOn };
}

/* ═══════════════════════════════════════════
   HERO COMPONENT
   ═══════════════════════════════════════════ */
export default function Hero() {
  const { chunks, cursorOn } = useTypewriter(CODE_TOKENS, 60, 800);
  const [langIdx, setLangIdx] = useState(0);
  const [langFade, setLangFade] = useState(true);

  // Language carousel with fade
  useEffect(() => {
    const iv = setInterval(() => {
      setLangFade(false);
      setTimeout(() => {
        setLangIdx(i => (i + 1) % LANGS.length);
        setLangFade(true);
      }, 300);
    }, 2500);
    return () => clearInterval(iv);
  }, []);

  // Stats in-view
  const { ref: statsRef, inView: statsVisible } = useInView({
    threshold: 0.1,
    triggerOnce: true,
  });

  return (
    <section className={styles.hero}>
      <div className={`container ${styles.content}`}>
        {/* ══ LEFT: Hero Text ══ */}
        <motion.div
          className={styles.textBlock}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
        >
          <h1 className={styles.title}>
            Prepare and Assess
            <br />
            Campus Talent
          </h1>
          <p className={styles.subtitle}>
            Structured role-based preparation with measurable placement
            outcomes.
          </p>

          <div className={styles.ctas}>
            <Link href="/request-access" className="btn btn-cta">
              <School size={20} />
              Request Org Access
            </Link>
          </div>
        </motion.div>

        {/* ══ RIGHT: Code Editor ══ */}
        <motion.div
          className={styles.visualPanel}
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.15, ease: [0.4, 0, 0.2, 1] }}
        >
          <div className={styles.editorWrap}>
            <div className={styles.codeWindow}>
              <div className={styles.windowBar}>
                <span className={`${styles.dot} ${styles.dotRed}`} />
                <span className={`${styles.dot} ${styles.dotYellow}`} />
                <span className={`${styles.dot} ${styles.dotGreen}`} />
                <span className={styles.windowTitle}>assessment.js</span>
              </div>
              <div className={styles.codeBody}>
                <pre>
                  {chunks.map((c, i) => (
                    <span key={i} className={styles[c.cls] || ""}>
                      {c.text}
                    </span>
                  ))}
                  <span className={`${styles.cursor} ${cursorOn ? styles.cursorOn : ""}`}>
                    |
                  </span>
                </pre>
              </div>
            </div>
          </div>

          {/* Language carousel badge */}
          <motion.div
            className={`${styles.badge} ${styles.badgeLang}`}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.5, duration: 0.5 }}
          >
            <Code2 size={14} />
            <span className={styles.langDot} style={{ background: LANGS[langIdx].dot }} />
            <span className={styles.langName} style={{ opacity: langFade ? 1 : 0 }}>
              {LANGS[langIdx].name}
            </span>
          </motion.div>

          {/* Auto-Graded */}
          <motion.div
            className={`${styles.badge} ${styles.badgeGrade}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9, duration: 0.5 }}
          >
            <Target size={14} /> Auto-Graded
          </motion.div>

          {/* 500+ Questions */}
          <motion.div
            className={`${styles.badge} ${styles.badgeQuestions}`}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 1.3, duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
          >
            <span>{`{ }`}</span> 500+ Questions
          </motion.div>
        </motion.div>
      </div>

      {/* ══ STAT CARDS ══ */}
      <div className={`container ${styles.statsBar}`} ref={statsRef}>
        {[
          { Icon: Users,    num: true,  val: 500, label: "Concurrent Users" },
          { Icon: Target,   num: false, val: "Role-Based",       label: "Preparation Tracks" },
          { Icon: Building2,num: false, val: "Company-Specific", label: "Mock Tests" },
        ].map(({ Icon, num, val, label }, i) => (
          <motion.div
            key={i}
            className={`${styles.stat} ${styles[`stat${i + 1}`]}`}
            initial={{ opacity: 0, y: 40 }}
            animate={statsVisible ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }}
            transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1], delay: i * 0.14 }}
            whileHover={{ y: -4, transition: { type: "spring", damping: 22, stiffness: 380 } }}
          >
            <div className={styles.statIcon}>
              <Icon size={22} />
            </div>
            <div>
              <span className={styles.statNumber}>
                {num
                  ? (statsVisible
                      ? <CountUp end={val} duration={1.4} suffix="+" easingFn={(t, b, c, d) => c * ((t = t / d - 1) * t * t + 1) + b} />
                      : "0")
                  : val}
              </span>
              <span className={styles.statLabel}>{label}</span>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
