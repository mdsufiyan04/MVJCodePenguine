"use client";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useInView } from "react-intersection-observer";
import {
  Target, Code2, Shield, Building2, User, BarChart3,
  Cpu, Bug, Database, FileText, Calculator, Briefcase,
  Users, TrendingUp, Activity, LineChart, CheckCircle2,
  ArrowRight
} from "lucide-react";
import styles from "./Features.module.css";

/* ═══════════════════════════════════════════
   FEATURE 1: ROLE-BASED FRAMEWORK
   ═══════════════════════════════════════════ */
const RoleBasedFeature = ({ isVisible }) => {
  const [selectedRole, setSelectedRole] = useState(0);

  const roles = [
    {
      icon: Code2,
      name: "SDE",
      preview: "DSA + System Design focus | Google, Amazon, Microsoft aligned"
    },
    {
      icon: Cpu,
      name: "System Engineer",
      preview: "OS + Networks focus | Service-based companies aligned"
    },
    {
      icon: BarChart3,
      name: "Data Analyst",
      preview: "SQL + Statistics focus | Analytics companies aligned"
    },
    {
      icon: Bug,
      name: "QA",
      preview: "Testing + Automation focus | Quality-focused roles"
    },
    {
      icon: Briefcase,
      name: "Business Analyst",
      preview: "Analytics + Communication | Consulting firms aligned"
    },
  ];

  return (
    <div className={styles.roleBasedFeature}>
      {/* Icon */}
      <motion.div
        className={styles.featureIconLarge}
        animate={{ rotate: 360 }}
        transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
      >
        <Target size={64} />
      </motion.div>

      {/* Heading & Description */}
      <h3 className={styles.featureHeadingLarge}>Role-Based Preparation Framework</h3>
      <p className={styles.featureDesc}>
        Each role dynamically adjusts subjects, aptitude focus, and company alignment for targeted placement readiness.
      </p>

      {/* Role Cards Grid */}
      <div className={styles.roleGrid}>
        {roles.map((role, index) => {
          const Icon = role.icon;
          const isSelected = selectedRole === index;

          return (
            <motion.div
              key={index}
              className={`${styles.roleCard} ${isSelected ? styles.roleCardSelected : ''}`}
              onClick={() => setSelectedRole(index)}
              whileHover={{ y: -4 }}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={isVisible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.3, delay: 0.1 + index * 0.05 }}
            >
              <Icon size={32} />
              <span className={styles.roleName}>{role.name}</span>
              <motion.div
                className={styles.roleHoverText}
                initial={{ opacity: 0 }}
                whileHover={{ opacity: 1 }}
              >
                → View Path
              </motion.div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════
   FEATURE 2: QUESTION ENGINE
   ═══════════════════════════════════════════ */
const QuestionEngineFeature = ({ isVisible }) => {
  const [activeTab, setActiveTab] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  const tabs = [
    {
      name: "Coding",
      content: (
        <pre className={styles.codePreview}>
          <code>{`def two_sum(nums, target):\n    # Your code here\n    pass`}</code>
        </pre>
      )
    },
    {
      name: "MCQs",
      content: (
        <div className={styles.mcqPreview}>
          <div className={styles.mcqOption}><span className={styles.radio} /> Option A: O(n)</div>
          <div className={styles.mcqOption}><span className={styles.radio} /> Option B: O(n²)</div>
          <div className={styles.mcqOption}><span className={styles.radio} /> Option C: O(log n)</div>
        </div>
      )
    },
    {
      name: "Debugging",
      content: (
        <pre className={styles.codePreview}>
          <code>{`int sum = 0;\nfor (i = 0; i < 10; i++)`}<span className={styles.bugMarker}>⚠</span>{`\n    sum += i;`}</code>
        </pre>
      )
    },
    {
      name: "SQL",
      content: (
        <div className={styles.sqlPreview}>
          <div className={styles.sqlTable}>
            <div className={styles.sqlRow}><span>ID</span><span>Name</span><span>Score</span></div>
          </div>
          <code className={styles.sqlQuery}>SELECT * FROM students WHERE score &gt; 80;</code>
        </div>
      )
    },
    {
      name: "Descriptive",
      content: (
        <div className={styles.textAreaPreview}>
          <div className={styles.textAreaPlaceholder}>Write your answer here...</div>
        </div>
      )
    },
    {
      name: "Aptitude",
      content: (
        <div className={styles.aptitudePreview}>
          <div className={styles.equation}>If x + 2y = 10 and 2x - y = 5, find x?</div>
        </div>
      )
    },
  ];

  // Auto-cycle tabs every 3 seconds
  useEffect(() => {
    if (!isHovered && isVisible) {
      const interval = setInterval(() => {
        setActiveTab((prev) => (prev + 1) % tabs.length);
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [isHovered, isVisible, tabs.length]);

  return (
    <div
      className={styles.questionEngineFeature}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className={styles.tabBar}>
        {tabs.map((tab, index) => (
          <div
            key={index}
            className={`${styles.tab} ${activeTab === index ? styles.tabActive : ''}`}
            onClick={() => setActiveTab(index)}
          >
            {tab.name}
          </div>
        ))}
      </div>
      <motion.div
        className={styles.tabContent}
        key={activeTab}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        {tabs[activeTab].content}
      </motion.div>
    </div>
  );
};

/* ═══════════════════════════════════════════
   FEATURE 3: SECURE CODING
   ═══════════════════════════════════════════ */
const SecureCodingFeature = ({ isVisible }) => {
  const [lineIndex, setLineIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const lines = [
    "Compiling code...",
    "✓ Compilation successful",
    "Running test cases...",
    "✓ Test case 1 passed",
    "✓ Test case 2 passed",
    "✓ Hidden test case passed",
    "Security scan...",
    "✓ Sandboxed execution verified",
    "Generating verdict...",
    "✓ Accepted - 100/100"
  ];

  useEffect(() => {
    if (!isPaused && isVisible) {
      const interval = setInterval(() => {
        setLineIndex((prev) => {
          if (prev >= lines.length - 1) {
            setTimeout(() => setLineIndex(0), 2000);
            return prev;
          }
          return prev + 1;
        });
      }, 400);
      return () => clearInterval(interval);
    }
  }, [isPaused, isVisible, lines.length]);

  return (
    <div
      className={styles.secureCodingFeature}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className={styles.terminal}>
        <div className={styles.terminalHeader}>
          <div className={styles.terminalButtons}>
            <span className={styles.terminalButton} style={{ background: '#ff5f56' }} />
            <span className={styles.terminalButton} style={{ background: '#ffbd2e' }} />
            <span className={styles.terminalButton} style={{ background: '#27c93f' }} />
          </div>
          <span className={styles.terminalTitle}>evaluation_engine.sh</span>
        </div>
        <div className={styles.terminalBody}>
          {lines.slice(0, lineIndex + 1).map((line, index) => (
            <motion.div
              key={index}
              className={styles.terminalLine}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
            >
              {line}
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════
   FEATURE 4: COMPANY PROFILES
   ═══════════════════════════════════════════ */
const CompanyProfilesFeature = ({ isVisible }) => {
  const [pulsingLogo, setPulsingLogo] = useState(null);

  const companies = [
    { name: "Google", logo: "https://www.google.com/s2/favicons?domain=google.com&sz=128" },
    { name: "Amazon", logo: "https://www.google.com/s2/favicons?domain=amazon.com&sz=128" },
    { name: "Microsoft", logo: "https://www.google.com/s2/favicons?domain=microsoft.com&sz=128" },
    { name: "Meta", logo: "https://www.google.com/s2/favicons?domain=meta.com&sz=128" },
    { name: "Apple", logo: "https://www.google.com/s2/favicons?domain=apple.com&sz=128" },
    { name: "Netflix", logo: "https://www.google.com/s2/favicons?domain=netflix.com&sz=128" },
    { name: "Adobe", logo: "https://www.google.com/s2/favicons?domain=adobe.com&sz=128" },
    { name: "Stripe", logo: "https://www.google.com/s2/favicons?domain=stripe.com&sz=128" },
    { name: "Goldman", logo: "https://www.google.com/s2/favicons?domain=goldmansachs.com&sz=128" },
    { name: "JPMorgan", logo: "https://www.google.com/s2/favicons?domain=jpmorganchase.com&sz=128" },
    { name: "Deloitte", logo: "https://www.google.com/s2/favicons?domain=deloitte.com&sz=128" },
    { name: "Wipro", logo: "https://www.google.com/s2/favicons?domain=wipro.com&sz=128" }
  ];

  // Random pulse every 4 seconds
  useEffect(() => {
    if (isVisible) {
      const interval = setInterval(() => {
        const randomIndex = Math.floor(Math.random() * companies.length);
        setPulsingLogo(randomIndex);
        setTimeout(() => setPulsingLogo(null), 1000);
      }, 4000);
      return () => clearInterval(interval);
    }
  }, [isVisible, companies.length]);

  return (
    <div className={styles.companyProfilesFeature}>
      <div className={styles.companyGrid}>
        {companies.map((company, index) => (
          <div
            key={index}
            className={`${styles.companyLogo} ${pulsingLogo === index ? styles.companyLogoPulsing : ''}`}
          >
            <img
              src={company.logo}
              alt={company.name}
              className={styles.companyLogoImg}
            />
            <span className={styles.companyName}>{company.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════
   FEATURE 5: ANALYTICS DASHBOARDS
   ═══════════════════════════════════════════ */
const AnalyticsDashboardsFeature = ({ isVisible }) => {
  const [isLight, setIsLight] = useState(false);

  useEffect(() => {
    const check = () => setIsLight(document.documentElement.dataset.theme === 'light');
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  const tk = {
    windowBg:     isLight ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.03)',
    windowBdr:    isLight ? '1px solid rgba(0,0,0,0.08)' : '1px solid rgba(255,255,255,0.08)',
    windowShadow: isLight ? '0 24px 64px rgba(0,0,0,0.10)' : '0 20px 60px rgba(0,0,0,0.45)',
    titleBarBg:   isLight ? 'rgba(248,250,252,0.95)' : 'rgba(255,255,255,0.04)',
    titleBarBdr:  isLight ? '1px solid rgba(0,0,0,0.07)' : '1px solid rgba(255,255,255,0.06)',
    cardBg:       isLight ? '#ffffff' : 'rgba(255,255,255,0.04)',
    cardBdr:      isLight ? '1px solid rgba(0,0,0,0.07)' : '1px solid rgba(255,255,255,0.07)',
    cardShadow:   isLight ? '0 4px 16px rgba(0,0,0,0.06)' : 'none',
    textPrimary:  isLight ? '#0f172a' : '#f1f5f9',
    textSec:      isLight ? '#64748b' : 'rgba(255,255,255,0.5)',
    divider:      isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.07)',
    gaugeBg:      isLight ? 'rgba(91,159,237,0.12)' : 'rgba(91,159,237,0.1)',
    barTrack:     isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)',
  };

  const card = {
    background: tk.cardBg,
    border: tk.cardBdr,
    boxShadow: tk.cardShadow,
    borderRadius: 14,
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={isVisible ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      style={{
        background: tk.windowBg,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        border: tk.windowBdr,
        borderRadius: 20,
        boxShadow: tk.windowShadow,
        overflow: 'hidden',
        width: '100%',
      }}
    >
      {/* Mac title bar */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 16px',
        background: tk.titleBarBg,
        borderBottom: tk.titleBarBdr,
      }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {['#ff5f57','#febc2e','#28c840'].map((c, i) => (
            <div key={i} style={{ width: 11, height: 11, borderRadius: '50%', background: c }} />
          ))}
        </div>
        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: tk.textSec, letterSpacing: '0.02em' }}>
          Dashboard Preview
        </span>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 5,
          background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.28)',
          borderRadius: 99, padding: '3px 10px',
        }}>
          <motion.div
            style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }}
            initial={{ opacity: 1 }}
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <span style={{ fontSize: '0.67rem', fontWeight: 700, color: '#10b981', letterSpacing: '0.06em' }}>LIVE</span>
        </div>
      </div>

      {/* Body */}
      <div className={styles.dashboardBody}>

        {/* ── Student Dashboard ── */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <User size={15} color="#5B9FED" />
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: tk.textPrimary }}>Student Dashboard</span>
          </div>

          {/* 92% Gauge with pulse ring */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div style={{ position: 'relative', width: 128, height: 128 }}>
              <motion.div
                style={{
                  position: 'absolute', inset: -8, borderRadius: '50%',
                  border: '2px solid rgba(59,130,246,0.35)',
                }}
                animate={{ scale: [1, 1.09, 1], opacity: [0.5, 0, 0.5] }}
                initial={{ scale: 1, opacity: 0.5 }}
                transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              />
              <div style={{
                position: 'absolute', inset: 4, borderRadius: '50%',
                boxShadow: '0 0 0 8px rgba(59,130,246,0.08)',
              }} />
              <svg viewBox="0 0 200 200" style={{ width: '100%', height: '100%' }}>
                <circle cx="100" cy="100" r="80" fill="none" stroke={tk.gaugeBg} strokeWidth="14" />
                <motion.circle
                  cx="100" cy="100" r="80"
                  fill="none" stroke="#5B9FED" strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 80}`}
                  strokeDashoffset={2 * Math.PI * 80}
                  animate={isVisible ? { strokeDashoffset: 2 * Math.PI * 80 * 0.08 } : { strokeDashoffset: 2 * Math.PI * 80 }}
                  transition={{ duration: 1.5, delay: 0.3, ease: 'easeOut' }}
                  transform="rotate(-90 100 100)"
                  style={{ filter: 'drop-shadow(0 0 6px rgba(91,159,237,0.55))' }}
                />
                <text x="100" y="90" textAnchor="middle" fontSize="40" fontWeight="800" fill={tk.textPrimary} style={{ fontFamily: 'system-ui' }}>92%</text>
                <text x="100" y="112" textAnchor="middle" fontSize="13" fill={tk.textSec} style={{ fontFamily: 'system-ui' }}>Ready</text>
              </svg>
            </div>
          </div>

          {/* Metric cards 2×2 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {[
              { label: 'Role Readiness', body: <span style={{ fontSize: '0.88rem', fontWeight: 700, color: tk.textPrimary, display: 'flex', alignItems: 'center', gap: 4 }}>92/100 <TrendingUp size={13} color="#10b981" /></span>, delay: 0.5 },
              { label: 'Company Match',  body: <div style={{ display: 'flex', gap: 4 }}><CheckCircle2 size={13} color="#10b981" /><CheckCircle2 size={13} color="#10b981" /><CheckCircle2 size={13} color="#10b981" /></div>, delay: 0.6 },
              { label: 'Weak Topics',    body: <div style={{ display: 'flex', gap: 5 }}>
                {['Trees','DP'].map(t => <span key={t} style={{ fontSize: '0.68rem', fontWeight: 600, padding: '1px 7px', borderRadius: 99, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)', color: '#ef4444' }}>{t}</span>)}
              </div>, delay: 0.7 },
              { label: 'Performance',    body: (
                <svg viewBox="0 0 120 56" style={{ width: '100%', height: 56, display: 'block' }}>
                  <defs>
                    <linearGradient id="perfGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#5B9FED" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#5B9FED" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {/* Grid lines */}
                  {[10, 22, 34, 46].map(y => (
                    <line key={y} x1="0" y1={y} x2="120" y2={y} stroke="#5B9FED" strokeWidth="0.4" strokeOpacity="0.2" />
                  ))}
                  {/* Area fill */}
                  <polygon
                    points="0,44 20,36 40,30 60,20 80,14 100,8 120,4 120,50 0,50"
                    fill="url(#perfGrad)"
                  />
                  {/* Line */}
                  <motion.polyline
                    points="0,44 20,36 40,30 60,20 80,14 100,8 120,4"
                    fill="none" stroke="#5B9FED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={isVisible ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
                    transition={{ duration: 1.2, delay: 0.9, ease: 'easeOut' }}
                  />
                  {/* Data dots */}
                  {[[0,44],[20,36],[40,30],[60,20],[80,14],[100,8],[120,4]].map(([x,y],i) => (
                    <motion.circle key={i} cx={x} cy={y} r="2.2" fill="#5B9FED"
                      initial={{ opacity: 0, scale: 0 }}
                      animate={isVisible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0 }}
                      transition={{ duration: 0.2, delay: 1.0 + i * 0.08 }}
                    />
                  ))}
                  {/* X-axis labels */}
                  {['W1','W2','W3','W4','W5','W6','W7'].map((w, i) => (
                    <text key={w} x={i * 20} y="56" textAnchor="middle" fontSize="6" fill="#5B9FED" fillOpacity="0.5" style={{ fontFamily: 'system-ui' }}>{w}</text>
                  ))}
                </svg>
              ), delay: 0.8 },
            ].map((m, i) => (
              <motion.div key={i} style={card}
                initial={{ opacity: 0, y: 10 }}
                animate={isVisible ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
                transition={{ duration: 0.3, delay: m.delay }}
              >
                <span style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: tk.textSec }}>{m.label}</span>
                {m.body}
              </motion.div>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div className={styles.dashboardBodyDivider} style={{ background: tk.divider }} />

        {/* ── TPO Dashboard ── */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Users size={15} color="#8b5cf6" />
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: tk.textPrimary }}>TPO Dashboard</span>
          </div>

          {/* Bar chart */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 72 }}>
              {[85,78,72,68,63].map((h, i) => (
                <motion.div key={i} style={{ flex: 1, borderRadius: '4px 4px 0 0', background: ['#5B9FED','#4A8BD4','#3A78BB','#2E6AA8','#235C95'][i], minWidth: 0 }}
                  initial={{ height: 0 }}
                  animate={isVisible ? { height: `${h}%` } : { height: 0 }}
                  transition={{ duration: 0.7, delay: 0.4 + i * 0.08, ease: 'easeOut' }}
                />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {['CSE-A','CSE-B','ISE','ECE','ME'].map(l => (
                <span key={l} style={{ flex: 1, textAlign: 'center', fontSize: '0.6rem', color: tk.textSec, minWidth: 0 }}>{l}</span>
              ))}
            </div>
          </div>

          {/* Progress bars */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {[
              { label: 'CSE-A', pct: 85, color: '#5B9FED' },
              { label: 'CSE-B', pct: 78, color: '#8b5cf6' },
              { label: 'ISE',   pct: 72, color: '#10b981' },
            ].map((r, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 34, fontSize: '0.7rem', fontWeight: 600, color: tk.textSec }}>{r.label}</span>
                <div style={{ flex: 1, height: 5, borderRadius: 99, background: tk.barTrack, overflow: 'hidden' }}>
                  <motion.div style={{ height: '100%', borderRadius: 99, background: r.color }}
                    initial={{ width: 0 }}
                    animate={isVisible ? { width: `${r.pct}%` } : { width: 0 }}
                    transition={{ duration: 0.8, delay: 0.8 + i * 0.1 }}
                  />
                </div>
                <span style={{ width: 28, fontSize: '0.7rem', fontWeight: 700, color: tk.textPrimary, textAlign: 'right' }}>{r.pct}%</span>
              </div>
            ))}
          </div>

          {/* Batch list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: tk.textSec }}>Batch Performance</span>
            {['CSE-A — 85% Ready','CSE-B — 78% Ready','ISE — 72% Ready'].map((b, i) => (
              <motion.div key={i}
                style={{ ...card, flexDirection: 'row', alignItems: 'center', gap: 7, padding: '8px 12px' }}
                initial={{ opacity: 0, x: -12 }}
                animate={isVisible ? { opacity: 1, x: 0 } : { opacity: 0, x: -12 }}
                transition={{ duration: 0.3, delay: 1.1 + i * 0.1 }}
              >
                <CheckCircle2 size={12} color="#10b981" />
                <span style={{ fontSize: '0.76rem', color: tk.textPrimary, fontWeight: 500 }}>{b}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

/* ═══════════════════════════════════════════
   MAIN FEATURES COMPONENT
   ═══════════════════════════════════════════ */
export default function Features() {
  const { ref, inView } = useInView({
    threshold: 0.1,
    triggerOnce: true,
  });

  return (
    <section id="features" className={styles.section} ref={ref}>
      <div className={styles.container}>
        {/* Left-aligned heading with animated underline */}
        <motion.div
          className={styles.header}
          initial={{ opacity: 0, x: -30 }}
          animate={inView ? { opacity: 1, x: 0 } : { opacity: 0, x: -30 }}
          transition={{ duration: 0.6 }}
        >
          <h2 className={styles.heading}>Core Features</h2>
          <motion.div
            className={styles.underline}
            initial={{ width: 0 }}
            animate={inView ? { width: 160 } : { width: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
          />
          <p className={styles.subheading}>
            Every capability is designed to bridge the gap between student preparation and placement success.
          </p>
        </motion.div>

        {/* Asymmetric Bento Grid */}
        <div className={styles.bentoGrid}>
          {/* Feature 1: Role-Based (7 cols × 450px) */}
          <motion.div
            className={`${styles.feature} ${styles.feature1}`}
            initial={{ opacity: 0, x: -50, filter: "blur(4px)" }}
            animate={inView ? { opacity: 1, x: 0, filter: "blur(0px)" } : { opacity: 0, x: -50, filter: "blur(4px)" }}
            transition={{ duration: 0.5, delay: 0 }}
          >
            <RoleBasedFeature isVisible={inView} />
          </motion.div>

          {/* Feature 2: Question Engine (5 cols × 450px) */}
          <motion.div
            className={`${styles.feature} ${styles.feature2}`}
            initial={{ opacity: 0, scale: 0.9, filter: "blur(4px)" }}
            animate={inView ? { opacity: 1, scale: 1, filter: "blur(0px)" } : { opacity: 0, scale: 0.9, filter: "blur(4px)" }}
            transition={{ duration: 0.5, delay: 0.15 }}
          >
            <div className={styles.featureIconMedium}>
              <Database size={58} />
            </div>
            <h3 className={styles.featureHeadingMedium}>Multi-Format Question Engine</h3>
            <p className={styles.featureDesc}>
              A comprehensive question bank supporting diverse formats mapped to real interview patterns.
            </p>
            <QuestionEngineFeature isVisible={inView} />
          </motion.div>

          {/* Feature 3: Secure Coding (5 cols × 380px) */}
          <div
            className={`${styles.feature} ${styles.feature3}`}
          >
            <div className={styles.featureIconMedium}>
              <Shield size={60} />
            </div>
            <h3 className={styles.featureHeadingMedium}>Secure Coding Evaluation</h3>
            <p className={styles.featureDesc}>
              Production-grade code execution with enterprise security for fair and accurate evaluation.
            </p>
            <SecureCodingFeature isVisible={inView} />
          </div>

          {/* Feature 4: Companies (7 cols × 380px) */}
          <div
            className={`${styles.feature} ${styles.feature4}`}
          >
            <div className={styles.featureIconMedium}>
              <Building2 size={62} />
            </div>
            <h3 className={styles.featureHeadingMedium}>Company-Specific Preparation</h3>
            <p className={styles.featureDesc}>
              Structured preparation aligned to actual hiring patterns of visiting companies.
            </p>
            <CompanyProfilesFeature isVisible={inView} />
          </div>

          {/* Feature 5: Analytics (12 cols × 500px - FULL WIDTH) */}
          <motion.div
            className={`${styles.feature} ${styles.feature5}`}
            initial={{ opacity: 0, y: 30, filter: "blur(4px)" }}
            animate={inView ? { opacity: 1, y: 0, filter: "blur(0px)" } : { opacity: 0, y: 30, filter: "blur(4px)" }}
            transition={{ duration: 0.5, delay: 0.6 }}
          >
            <h3 className={styles.featureHeadingFull}>Advanced Analytics</h3>
            <p className={styles.featureDescCenter}>
              Track real-time readiness and performance insights — for every student and every batch.
            </p>
            <AnalyticsDashboardsFeature isVisible={inView} />

          </motion.div>
        </div>
      </div>
    </section>
  );
}
