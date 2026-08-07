"use client";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Briefcase, Waypoints, Building2, PieChart, Award } from "lucide-react";
import styles from "./HowItWorks.module.css";

const STEPS = [
  {
    num: "01",
    Icon: Briefcase,
    color: "#5B9FED",
    title: "Select Role",
    desc: "Choose SDE, QA, Analyst or custom track",
  },
  {
    num: "02",
    Icon: Waypoints,
    color: "#8b5cf6",
    title: "Get Question Bank",
    desc: "Access curated company-specific questions",
  },
  {
    num: "03",
    Icon: Building2,
    color: "#10b981",
    title: "Practice & Assess",
    desc: "Take timed mock tests and coding rounds",
  },
  {
    num: "04",
    Icon: PieChart,
    color: "#f59e0b",
    title: "Analyze Performance",
    desc: "Track readiness score and weak areas",
  },
  {
    num: "05",
    Icon: Award,
    color: "#ef4444",
    title: "Placement Ready",
    desc: "Achieve readiness and target companies",
  },
];

// card width + gap — must match CSS breakpoints
const CARD_WIDTH_DEFAULT = 260;
const CARD_WIDTH_SMALL   = 200;   // matches @media (max-width: 480px)
const GAP = 20;

export default function HowItWorks() {
  const [active, setActive] = useState(2); // start center
  const [isDark, setIsDark] = useState(true);
  const [cardWidth, setCardWidth] = useState(CARD_WIDTH_DEFAULT);

  // Responsive card width — keep in sync with CSS @media
  useEffect(() => {
    const update = () =>
      setCardWidth(window.innerWidth <= 480 ? CARD_WIDTH_SMALL : CARD_WIDTH_DEFAULT);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    const check = () =>
      setIsDark(document.documentElement.getAttribute("data-theme") !== "light");
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setActive((prev) => (prev + 1) % STEPS.length);
    }, 2800);
    return () => clearInterval(id);
  }, []);

  return (
    <section id="how-it-works" className={styles.section}>
      {/* Header */}
      <div className={styles.header}>
        <motion.h2
          className={styles.title}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
        >
          How It Works
        </motion.h2>
        <motion.p
          className={styles.subtitle}
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          A structured five-step flow from role selection to placement readiness.
        </motion.p>
      </div>

      {/* Overflow mask */}
      <div className={styles.track}>
        {/* Sliding row — entire row moves on x */}
        <motion.div
          className={styles.row}
          animate={{
            // Centers the active card: 50vw - half card width - (active * slot)
            x: `calc(50vw - ${cardWidth / 2 + active * (cardWidth + GAP)}px)`,
          }}
          transition={{
            type: "spring",
            stiffness: 55,
            damping: 18,
          }}
        >
          {STEPS.map((step, i) => {
            const isActive = i === active;
            return (
              <motion.div
                key={i}
                className={styles.card}
                animate={{
                  scale:   isActive ? 1.05 : 0.92,
                  opacity: isActive ? 1    : 0.48,
                }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                style={{
                  borderColor: isActive
                    ? "rgba(59,130,246,0.4)"
                    : "rgba(255,255,255,0.07)",
                  boxShadow: isActive
                    ? "0 10px 30px rgba(59,130,246,0.15)"
                    : "none",
                }}
                onClick={() => setActive(i)}
              >
                {/* Step number */}
                <span className={styles.num}>{step.num}</span>

                {/* Icon */}
                <div
                  className={styles.iconWrap}
                  style={{
                    background: `${step.color}18`,
                    border: `1px solid ${step.color}33`,
                  }}
                >
                  <step.Icon size={20} color={step.color} />
                </div>

                <h3 className={styles.cardTitle}>{step.title}</h3>
                <p className={styles.cardDesc}>{step.desc}</p>
              </motion.div>
            );
          })}
        </motion.div>
      </div>

      {/* Dot indicators */}
      <div className={styles.dots}>
        {STEPS.map((step, i) => (
          <motion.div
            key={i}
            className={styles.dot}
            onClick={() => setActive(i)}
            animate={{
              width:      i === active ? 28 : 8,
              opacity:    i === active ? 1 : 0.35,
              background: i === active
                ? step.color
                : isDark ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.2)",
            }}
            transition={{ duration: 0.3, ease: "easeOut" }}
          />
        ))}
      </div>
    </section>
  );
}
