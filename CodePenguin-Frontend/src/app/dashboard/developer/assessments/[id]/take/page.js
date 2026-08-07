"use client";
import { useState, useEffect, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Clock, Loader2, ChevronLeft, ChevronRight, Send,
  Flag, CheckCircle2, AlertTriangle, XCircle, X, Award,
  BookOpen, Camera, Mic, Monitor, Eye, EyeOff, Maximize,
} from "lucide-react";
import {
  startAssessment,
  takeAssessment,
  saveAnswer,
  getSavedAnswers,
  sendHeartbeat,
  getHeartbeat,
  submitAssessment,
} from "@/lib/api";
import ThemeToggle from "@/components/ThemeToggle";
import s from "./take.module.css";

const OPTION_KEYS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const HEARTBEAT_INTERVAL = 30000; // 30s

/* ══════════════════════════════════════════════════════
   MAIN COMPONENT
   ══════════════════════════════════════════════════════ */
export default function AssessmentTakePage() {
  const { id } = useParams();
  const router = useRouter();

  /* ── State ── */
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Assessment data
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState([]);
  const [durationSeconds, setDurationSeconds] = useState(0);

  // Navigation
  const [currentIndex, setCurrentIndex] = useState(0);

  // Answers: { [questionId]: [optionId, ...] }
  const [answers, setAnswers] = useState({});
  const [markedForReview, setMarkedForReview] = useState(new Set());

  // Timer
  const [timeLeft, setTimeLeft] = useState(null); // null = not yet initialized
  const timerRef = useRef(null);
  const autoSubmittedRef = useRef(false); // guard against double auto-submit

  // Saving indicator
  const [saving, setSaving] = useState(false);

  // Submission
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  // Proctoring warnings (visual only — no backend endpoint)
  const [warningMsg, setWarningMsg] = useState(null);
  const warningTimeoutRef = useRef(null);

  // Proctoring streams
  const [proctoringConfig, setProctoringConfig] = useState(null);
  const [webcamActive, setWebcamActive] = useState(false);
  const [audioActive, setAudioActive] = useState(false);
  const [screenActive, setScreenActive] = useState(false);
  const webcamStreamRef = useRef(null);
  const audioStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const webcamVideoRef = useRef(null);
  const [webcamHidden, setWebcamHidden] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  /* ══════════════════════════════════════════════════════
     FULLSCREEN ENFORCEMENT — mandatory for all assessments
     ══════════════════════════════════════════════════════ */
  useEffect(() => {
    // Enter fullscreen on mount
    const el = document.documentElement;
    if (!document.fullscreenElement) {
      const p = el.requestFullscreen?.() || el.webkitRequestFullscreen?.() || el.msRequestFullscreen?.();
      if (p && p.catch) p.catch(() => {});
    }
    setIsFullscreen(!!document.fullscreenElement);

    // Track fullscreen state changes — don't auto re-enter
    function onFullscreenChange() {
      setIsFullscreen(!!document.fullscreenElement);
    }

    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);

    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    };
  }, []);

  function handleReEnterFullscreen() {
    const el = document.documentElement;
    const p = el.requestFullscreen?.() || el.webkitRequestFullscreen?.() || el.msRequestFullscreen?.();
    if (p && p.catch) p.catch(() => {});
  }

  // Computed: is proctoring blocked?
  const proctoringBlocked = proctoringConfig && (
    (proctoringConfig.webcam && !webcamActive) ||
    (proctoringConfig.audio && !audioActive)
  );

  async function handleReEnableProctoring() {
    if (proctoringConfig?.webcam && !webcamActive) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        webcamStreamRef.current = stream;
        setWebcamActive(true);
      } catch { console.warn("Webcam re-enable denied"); }
    }
    if (proctoringConfig?.audio && !audioActive) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioStreamRef.current = stream;
        setAudioActive(true);
      } catch { console.warn("Audio re-enable denied"); }
    }
  }

  /* ══════════════════════════════════════════════════════
     INITIALIZATION
     ══════════════════════════════════════════════════════ */
  useEffect(() => {
    async function init() {
      try {
        // 1. Start the assessment
        //    If already started (duplicate attempt), backend may return error — that's fine.
        try {
          await startAssessment(id);
        } catch {
          // Ignore — attempt may already exist (resume scenario)
        }

        // 2. Get questions (GET /api/assessments/:id/take)
        const { ok: takeOk, data: takeData } = await takeAssessment(id);
        if (!takeOk) {
          setError(takeData?.message || "Failed to load questions.");
          setLoading(false);
          return;
        }

        // Parse response per API spec:
        // takeData = { assessment: {...}, sections: [...], questions: [...], totalQuestions, savedAnswers }
        const assessmentInfo = takeData?.assessment || {};
        const rawQuestions = takeData?.questions || [];

        // Normalize questions for our internal state
        const qs = rawQuestions.map((q) => ({
          ...q,
          id: q.questionId || q.id,
          questionText: q.title || q.questionText || q.question_text || "",
          multipleCorrect: q.allowMultipleCorrect ?? false,
        }));
        setQuestions(qs);
        setTitle(assessmentInfo.title || takeData?.title || "Assessment");

        // Duration: check multiple possible field names, or compute from sections
        const sections = assessmentInfo.sections || takeData?.sections || [];
        const durationMins =
          assessmentInfo.durationMinutes || assessmentInfo.duration_minutes ||
          takeData?.durationMinutes || takeData?.duration_minutes ||
          assessmentInfo.duration || takeData?.duration ||
          (sections.length
            ? sections.reduce((sum, sec) => sum + (sec.sectionTimeLimit || sec.section_time_limit || sec.timeLimit || 0), 0)
            : 60);
        setDurationSeconds(durationMins * 60);
        setTimeLeft(durationMins * 60);

        // 3. Restore saved answers
        // Check if /take response includes savedAnswers (may be map or array)
        const rawSaved = takeData?.savedAnswers;
        let inlineSaved = {};
        if (Array.isArray(rawSaved)) {
          // Convert array format: [{ questionId, answer }] → map
          rawSaved.forEach((a) => {
            if (a.questionId && Array.isArray(a.answer)) {
              inlineSaved[a.questionId] = a.answer;
            }
          });
        } else if (rawSaved && typeof rawSaved === 'object') {
          inlineSaved = rawSaved;
        }
        if (Object.keys(inlineSaved).length > 0) {
          setAnswers(inlineSaved);
        } else {
          // Fallback: fetch from GET /api/org/assessments/:id/answers
          try {
            const { ok: ansOk, data: ansData } = await getSavedAnswers(id);
            if (ansOk && ansData?.answers) {
              // API returns array: [{ questionId, answer: [...] }]
              // Convert to internal map format: { questionId: [optionIds] }
              const answersMap = {};
              const ansArr = Array.isArray(ansData.answers) ? ansData.answers : [];
              ansArr.forEach((a) => {
                if (a.questionId && Array.isArray(a.answer)) {
                  answersMap[a.questionId] = a.answer;
                }
              });
              setAnswers(answersMap);
            }
          } catch {
            // Ignore — no saved answers
          }
        }

        // 4. Get initial remaining time from heartbeat (resume scenario)
        try {
          const { ok: hbOk, data: hbData } = await getHeartbeat(id);
          if (hbOk && hbData?.remainingTime != null && !hbData?.isInitial) {
            // Resume: use saved remaining time
            setTimeLeft(hbData.remainingTime);
          }
        } catch {
          // Ignore — use duration from assessment
        }

        // 5. Read proctoring config from assessment (but don't request permissions here)
        const pConfig = {
          webcam: assessmentInfo.enableVideoRecording ?? assessmentInfo.webcam_recording ?? assessmentInfo.webcamRecording ?? false,
          audio: assessmentInfo.enableAudioRecording ?? assessmentInfo.audio_recording ?? assessmentInfo.audioRecording ?? false,
          screen: assessmentInfo.enableScreenRecording ?? assessmentInfo.screen_recording ?? assessmentInfo.screenRecording ?? false,
        };
        setProctoringConfig(pConfig);
      } catch (err) {
        console.error("Init error:", err);
        setError("Network error. Please check your connection.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [id]);

  /* ── Request proctoring permissions AFTER assessment loads ── */
  useEffect(() => {
    if (loading || !proctoringConfig || result) return;

    async function setupProctoring() {
      // Re-acquire webcam (browser remembers grant from instruction page — no prompt)
      if (proctoringConfig.webcam) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true });
          webcamStreamRef.current = stream;
          setWebcamActive(true);
          // Wire video element
          if (webcamVideoRef.current) {
            webcamVideoRef.current.srcObject = stream;
          }
        } catch {
          console.warn("Webcam access denied during assessment.");
        }
      }

      // Re-acquire audio (browser remembers grant — no prompt)
      if (proctoringConfig.audio) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioStreamRef.current = stream;
          setAudioActive(true);
        } catch {
          console.warn("Microphone access denied during assessment.");
        }
      }

      // NOTE: Screen recording (getDisplayMedia) is NOT re-requested here because
      // the browser ALWAYS shows the picker dialog — there's no way to skip it.
      // The user already granted screen access on the instruction page.
    }

    setupProctoring().then(() => {
      // Re-enter fullscreen after proctoring permissions
      if (!document.fullscreenElement) {
        const p = document.documentElement.requestFullscreen?.();
        if (p && p.catch) p.catch(() => {});
      }
    });
  }, [loading, proctoringConfig]);

  // Keep webcamVideoRef.srcObject in sync whenever webcamActive changes
  useEffect(() => {
    if (webcamActive && webcamStreamRef.current && webcamVideoRef.current) {
      webcamVideoRef.current.srcObject = webcamStreamRef.current;
    }
  }, [webcamActive]);

  /* ══════════════════════════════════════════════════════
     TIMER
     ══════════════════════════════════════════════════════ */
  useEffect(() => {
    // Don't start timer until timeLeft is properly initialized (not null, > 0)
    if (loading || result || timeLeft == null || timeLeft <= 0) return;

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev == null || prev <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [loading, result, timeLeft == null]);

  /* ── Auto-submit when timer hits 0 (separate from setState to avoid side-effect in updater) ── */
  useEffect(() => {
    if (timeLeft === 0 && !result && !loading && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      handleAutoSubmit();
    }
  }, [timeLeft, result, loading]);

  /* ── Heartbeat (every 30s) — sends current remaining time ── */
  const timeLeftRef = useRef(timeLeft);
  useEffect(() => { timeLeftRef.current = timeLeft; }, [timeLeft]);

  useEffect(() => {
    if (loading || result) return;

    const interval = setInterval(() => {
      sendHeartbeat(id, timeLeftRef.current).catch(() => {});
    }, HEARTBEAT_INTERVAL);

    return () => clearInterval(interval);
  }, [loading, result, id]);

  /* ══════════════════════════════════════════════════════
     PROCTORING – Tab switch detection (visual warning only)
     ══════════════════════════════════════════════════════ */
  useEffect(() => {
    if (loading || result) return;

    function onVisibilityChange() {
      if (document.hidden) {
        showWarning("⚠️ Tab switch detected! Please stay on this page.");
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [loading, result]);

  /* ── Cleanup proctoring streams on unmount ── */
  useEffect(() => {
    return () => {
      [webcamStreamRef, audioStreamRef, screenStreamRef].forEach((ref) => {
        if (ref.current) {
          ref.current.getTracks().forEach((t) => t.stop());
        }
      });
    };
  }, []);

  /* ── Bind webcam preview video element ── */
  useEffect(() => {
    if (webcamActive && webcamStreamRef.current && webcamVideoRef.current) {
      webcamVideoRef.current.srcObject = webcamStreamRef.current;
    }
  }, [webcamActive]);

  /* ══════════════════════════════════════════════════════
     HELPERS
     ══════════════════════════════════════════════════════ */
  function showWarning(msg) {
    setWarningMsg(msg);
    if (warningTimeoutRef.current) clearTimeout(warningTimeoutRef.current);
    warningTimeoutRef.current = setTimeout(() => setWarningMsg(null), 5000);
  }

  function formatTime(seconds) {
    if (seconds == null) return "--:--";
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function getTimerClass() {
    if (timeLeft <= 60) return s.timerDanger;
    if (timeLeft <= 300) return s.timerWarning;
    return s.timer;
  }

  const currentQuestion = questions[currentIndex] || null;
  const totalQuestions = questions.length;
  const answeredCount = Object.keys(answers).length;
  const unansweredCount = totalQuestions - answeredCount;
  const reviewCount = markedForReview.size;

  /* ══════════════════════════════════════════════════════
     ANSWER HANDLERS
     ══════════════════════════════════════════════════════ */
  async function handleSelectOption(questionId, optionId, multipleCorrect) {
    let newSelected;

    if (multipleCorrect) {
      const current = answers[questionId] || [];
      if (current.includes(optionId)) {
        newSelected = current.filter((o) => o !== optionId);
      } else {
        newSelected = [...current, optionId];
      }
    } else {
      newSelected = [optionId];
    }

    setAnswers((prev) => ({
      ...prev,
      [questionId]: newSelected,
    }));

    // Save to backend: POST /api/assessments/:id/answer
    setSaving(true);
    try {
      await saveAnswer(id, questionId, newSelected);
    } catch {
      // silently fail, answer is saved locally
    } finally {
      setSaving(false);
    }
  }

  function handleClearAnswer(questionId) {
    setAnswers((prev) => {
      const copy = { ...prev };
      delete copy[questionId];
      return copy;
    });
    // Save empty to backend
    saveAnswer(id, questionId, []).catch(() => {});
  }

  function toggleReview(questionId) {
    setMarkedForReview((prev) => {
      const copy = new Set(prev);
      if (copy.has(questionId)) {
        copy.delete(questionId);
      } else {
        copy.add(questionId);
      }
      return copy;
    });
  }

  /* ══════════════════════════════════════════════════════
     NAVIGATION
     ══════════════════════════════════════════════════════ */
  function goToQuestion(index) {
    if (index >= 0 && index < totalQuestions) {
      setCurrentIndex(index);
    }
  }

  function goNext() {
    if (currentIndex < totalQuestions - 1) {
      setCurrentIndex(currentIndex + 1);
    }
  }

  function goPrev() {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    }
  }

  /* ══════════════════════════════════════════════════════
     SUBMISSION
     ══════════════════════════════════════════════════════ */
  async function handleAutoSubmit() {
    try {
      const { ok, data } = await submitAssessment(id);
      if (ok) {
        setResult(data?.result || data);
      } else {
        // Even on failure (e.g. already submitted / 400), set result to stop loops
        setResult(data?.result || { message: data?.message || "Time expired. Assessment auto-submitted." });
      }
    } catch {
      setResult({ message: "Time expired. Assessment submitted." });
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    try {
      // Send a final heartbeat with current remaining time
      await sendHeartbeat(id, timeLeftRef.current).catch(() => {});

      const { ok, data } = await submitAssessment(id);
      if (ok) {
        clearInterval(timerRef.current);
        setResult(data?.result || data);
        setShowSubmitModal(false);
      } else {
        showWarning(data?.message || "Submission failed. Try again.");
      }
    } catch {
      showWarning("Network error during submission. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  /* ══════════════════════════════════════════════════════
     QUESTION BUTTON STYLE
     ══════════════════════════════════════════════════════ */
  function getQBtnClass(index) {
    const q = questions[index];
    if (!q) return s.qBtn;
    if (index === currentIndex) return s.qBtnCurrent;
    if (markedForReview.has(q.id)) return s.qBtnReview;
    if (answers[q.id]?.length) return s.qBtnAnswered;
    return s.qBtn;
  }

  /* ══════════════════════════════════════════════════════
     RENDER — LOADING
     ══════════════════════════════════════════════════════ */
  if (loading) {
    return (
      <div className={s.loadingContainer}>
        <Loader2 size={36} className={s.spinner} style={{ color: "#3B82F6" }} />
        <p className={s.loadingText}>Preparing your assessment...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className={s.loadingContainer}>
        <XCircle size={40} style={{ color: "#F87171" }} />
        <p className={s.loadingText} style={{ color: "#F87171" }}>{error}</p>
        <button className={s.navBtn} onClick={() => router.back()}>
          <ChevronLeft size={16} /> Go Back
        </button>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════
     RENDER — RESULT
     ══════════════════════════════════════════════════════ */
  if (result) {
    return (
      <div className={s.resultContainer}>
        <div className={s.resultCard}>
          <div className={s.resultIcon}>
            <CheckCircle2 size={56} style={{ color: "#10B981" }} />
          </div>
          <h1 className={s.resultTitle}>Assessment Submitted!</h1>
          <p className={s.resultSubtitle}>
            Your answers have been recorded and graded automatically.
          </p>

          {(result.score != null || result.totalMarks != null) && (
            <div className={s.resultStats}>
              <div className={s.resultStatItem}>
                <span className={s.resultStatValue}>
                  {result.score ?? "—"}/{result.totalMarks ?? "—"}
                </span>
                <span className={s.resultStatLabel}>Score</span>
              </div>
              <div className={s.resultStatItem}>
                <span className={s.resultStatValue}>
                  {result.totalMarks && result.score != null
                    ? `${Math.round((result.score / result.totalMarks) * 100)}%`
                    : "—"}
                </span>
                <span className={s.resultStatLabel}>Percentage</span>
              </div>
              <div className={s.resultStatItem}>
                <span className={s.resultStatValue}>{result.status || "—"}</span>
                <span className={s.resultStatLabel}>Status</span>
              </div>
            </div>
          )}

          <button
            className={s.resultBtn}
            onClick={() => router.push("/dashboard/developer/assessments")}
          >
            <BookOpen size={16} />
            Back to Assessments
          </button>
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════
     RENDER — TEST INTERFACE
     ══════════════════════════════════════════════════════ */
  return (
    <div className={s.takeWrapper}>
      {/* Warning banner */}
      {warningMsg && (
        <div className={s.warningBanner}>
          <AlertTriangle size={16} />
          {warningMsg}
          <button
            style={{ background: "none", border: "none", color: "#FBBF24", cursor: "pointer", marginLeft: 8 }}
            onClick={() => setWarningMsg(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ═══ FULLSCREEN ENFORCEMENT OVERLAY ═══ */}
      {!isFullscreen && !result && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 9999,
          background: "rgba(0,0,0,0.92)", display: "flex",
          flexDirection: "column", alignItems: "center", justifyContent: "center",
          gap: 20,
        }}>
          <Maximize size={48} style={{ color: "#F59E0B" }} />
          <h2 style={{ color: "#F59E0B", fontSize: "1.4rem", fontWeight: 700, margin: 0 }}>
            Fullscreen Required
          </h2>
          <p style={{ color: "#94A3B8", fontSize: "0.9rem", maxWidth: 400, textAlign: "center", margin: 0 }}>
            You must be in fullscreen mode to continue the assessment. Click below to re-enter fullscreen.
          </p>
          <button
            onClick={handleReEnterFullscreen}
            style={{
              padding: "12px 32px", background: "#F59E0B", color: "#000",
              border: "none", borderRadius: 10, fontSize: "0.95rem",
              fontWeight: 700, cursor: "pointer", display: "flex",
              alignItems: "center", gap: 8,
            }}
          >
            <Maximize size={18} /> Enter Fullscreen
          </button>
        </div>
      )}

      {/* ═══ PROCTORING ENFORCEMENT OVERLAY ═══ */}
      {isFullscreen && !result && proctoringBlocked && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 9998,
          background: "rgba(0,0,0,0.92)", display: "flex",
          flexDirection: "column", alignItems: "center", justifyContent: "center",
          gap: 20,
        }}>
          <Camera size={48} style={{ color: "#EF4444" }} />
          <h2 style={{ color: "#EF4444", fontSize: "1.4rem", fontWeight: 700, margin: 0 }}>
            Proctoring Required
          </h2>
          <p style={{ color: "#94A3B8", fontSize: "0.9rem", maxWidth: 420, textAlign: "center", margin: 0 }}>
            Your camera or microphone has been disconnected. Please re-enable them to continue the assessment.
          </p>
          <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: "0.8rem", color: "#64748B" }}>
            {proctoringConfig?.webcam && (
              <span style={{ color: webcamActive ? "#10B981" : "#EF4444", display: "flex", alignItems: "center", gap: 4 }}>
                <Camera size={14} /> Camera {webcamActive ? "ON" : "OFF"}
              </span>
            )}
            {proctoringConfig?.audio && (
              <span style={{ color: audioActive ? "#10B981" : "#EF4444", display: "flex", alignItems: "center", gap: 4 }}>
                <Mic size={14} /> Audio {audioActive ? "ON" : "OFF"}
              </span>
            )}
          </div>
          <button
            onClick={handleReEnableProctoring}
            style={{
              padding: "12px 32px", background: "#EF4444", color: "#fff",
              border: "none", borderRadius: 10, fontSize: "0.95rem",
              fontWeight: 700, cursor: "pointer", display: "flex",
              alignItems: "center", gap: 8,
            }}
          >
            <Camera size={18} /> Re-enable Permissions
          </button>
        </div>
      )}

      {/* ═══ WEBCAM FEED — fixed bottom right ═══ */}
      {webcamActive && (
        <div style={{
          position: "fixed", bottom: 20, right: 20, zIndex: 900,
          width: webcamHidden ? "auto" : 180, borderRadius: 12, overflow: "hidden",
          border: "2px solid rgba(16,185,129,0.4)",
          boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
          background: "var(--bg-primary, #0B0F1A)",
        }}>
          <video
              ref={webcamVideoRef}
              autoPlay
              playsInline
              muted
              style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", transform: "scaleX(-1)", display: webcamHidden ? "none" : "block" }}
            />
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "4px 8px", background: "rgba(0,0,0,0.7)",
          }}>
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "0.6rem", color: "#EF4444", fontWeight: 600 }}>
              <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#EF4444" }} />
              REC
            </span>
            <button
              onClick={() => setWebcamHidden(!webcamHidden)}
              style={{
                background: "none", border: "none", color: "#94A3B8",
                cursor: "pointer", padding: 2, display: "flex",
              }}
              title={webcamHidden ? "Show camera" : "Hide camera"}
            >
              {webcamHidden ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
          </div>
        </div>
      )}



      {/* ═══ LEFT: Question Panel ═══ */}
      <div className={s.questionPanel}>
        {/* Top Bar */}
        <div className={s.topBar}>
          <span className={s.topTitle}>{title}</span>

          <div className={getTimerClass()}>
            <Clock size={16} />
            {formatTime(timeLeft)}
          </div>

          <div className={s.topActions}>
            <ThemeToggle />
            {saving && (
              <span className={s.savingIndicator}>
                <CheckCircle2 size={14} /> Saved
              </span>
            )}
            <button className={s.submitBtn} onClick={() => setShowSubmitModal(true)}>
              <Send size={14} />
              Submit
            </button>
          </div>
        </div>

        {/* Question Area */}
        <div className={s.questionArea}>
          {currentQuestion && (
            <>
              {/* Question header */}
              <div className={s.questionHeader}>
                <span className={s.questionNumber}>
                  Question {currentIndex + 1} of {totalQuestions}
                </span>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  {currentQuestion.marks != null && (
                    <span className={s.questionMarks}>
                      <Award size={13} />
                      {currentQuestion.marks} mark{currentQuestion.marks !== 1 ? "s" : ""}
                    </span>
                  )}
                  <button
                    className={
                      markedForReview.has(currentQuestion.id)
                        ? s.markReviewActive
                        : s.markReviewBtn
                    }
                    onClick={() => toggleReview(currentQuestion.id)}
                  >
                    <Flag size={13} />
                    {markedForReview.has(currentQuestion.id) ? "Unmark Review" : "Mark for Review"}
                  </button>
                </div>
              </div>

              {/* Question text */}
              <div className={s.questionText}>
                {currentQuestion.questionText || "—"}
              </div>

              {/* Options */}
              <div className={s.optionsList}>
                {(currentQuestion.options || []).map((opt, oi) => {
                  const isSelected = (answers[currentQuestion.id] || []).includes(opt.id);
                  const isMultiple = currentQuestion.multipleCorrect;

                  return (
                    <div
                      key={opt.id}
                      className={isSelected ? s.optionSelected : s.optionItem}
                      onClick={() =>
                        handleSelectOption(currentQuestion.id, opt.id, isMultiple)
                      }
                    >
                      {/* Radio / Checkbox indicator */}
                      {isMultiple ? (
                        <div className={isSelected ? s.optionCheckboxSelected : s.optionCheckbox}>
                          {isSelected && <CheckCircle2 size={12} style={{ color: "#fff" }} />}
                        </div>
                      ) : (
                        <div className={isSelected ? s.optionRadioSelected : s.optionRadio}>
                          {isSelected && <div className={s.optionRadioDot} />}
                        </div>
                      )}

                      <div className={s.optionLabel}>
                        <span className={s.optionKey}>{OPTION_KEYS[oi] || oi + 1}</span>
                        <span className={s.optionText}>{opt.text}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Clear answer */}
              {answers[currentQuestion.id]?.length > 0 && (
                <button
                  className={s.clearAnswer}
                  onClick={() => handleClearAnswer(currentQuestion.id)}
                >
                  <X size={14} /> Clear Selection
                </button>
              )}
            </>
          )}
        </div>

        {/* Bottom nav */}
        <div className={s.bottomNav}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button className={s.navBtn} onClick={goPrev} disabled={currentIndex === 0}>
              <ChevronLeft size={16} />
              Previous
            </button>

            <span style={{ fontSize: "0.82rem", color: "#64748B" }}>
              {currentIndex + 1} / {totalQuestions}
            </span>

            {currentIndex < totalQuestions - 1 ? (
              <button className={s.navBtnPrimary} onClick={goNext}>
                Next
                <ChevronRight size={16} />
              </button>
            ) : (
              <button className={s.submitBtn} onClick={() => setShowSubmitModal(true)}>
                <Send size={14} />
                Submit
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ═══ RIGHT: Sidebar ═══ */}
      <div className={s.sidebar}>
        <div className={s.sidebarHeader}>
          <h3 className={s.sidebarTitle}>Questions</h3>
          <div className={s.legend}>
            <span className={s.legendItem}>
              <span className={`${s.legendDot} ${s.legendCurrent}`} /> Current
            </span>
            <span className={s.legendItem}>
              <span className={`${s.legendDot} ${s.legendAnswered}`} /> Answered
            </span>
            <span className={s.legendItem}>
              <span className={`${s.legendDot} ${s.legendReview}`} /> Review
            </span>
            <span className={s.legendItem}>
              <span className={`${s.legendDot} ${s.legendUnanswered}`} /> Not Answered
            </span>
          </div>
        </div>

        {/* Grid */}
        <div className={s.questionGrid}>
          {questions.map((_, idx) => (
            <button
              key={idx}
              className={getQBtnClass(idx)}
              onClick={() => goToQuestion(idx)}
            >
              {idx + 1}
            </button>
          ))}
        </div>

        {/* Stats */}
        <div className={s.sidebarStats}>
          <div className={s.sidebarStat}>
            <span className={s.sidebarStatValue}>{answeredCount}</span>
            <span className={s.sidebarStatLabel}>Answered</span>
          </div>
          <div className={s.sidebarStat}>
            <span className={s.sidebarStatValue}>{unansweredCount}</span>
            <span className={s.sidebarStatLabel}>Remaining</span>
          </div>
          <div className={s.sidebarStat}>
            <span className={s.sidebarStatValue}>{reviewCount}</span>
            <span className={s.sidebarStatLabel}>Review</span>
          </div>
        </div>
      </div>

      {/* ═══ SUBMIT MODAL ═══ */}
      {showSubmitModal && (
        <div className={s.modalOverlay}>
          <div className={s.modal}>
            <h2 className={s.modalTitle}>Submit Assessment?</h2>
            <p className={s.modalSubtitle}>
              Once submitted, you cannot modify your answers. Please review your
              progress below before confirming.
            </p>

            <div className={s.modalStats}>
              <div className={s.modalStatItem}>
                <span className={s.modalStatValue}>{answeredCount}</span>
                <span className={s.modalStatLabel}>Answered</span>
              </div>
              <div className={s.modalStatItem}>
                <span className={s.modalStatValue}>{unansweredCount}</span>
                <span className={s.modalStatLabel}>Unanswered</span>
              </div>
              <div className={s.modalStatItem}>
                <span className={s.modalStatValue}>{reviewCount}</span>
                <span className={s.modalStatLabel}>For Review</span>
              </div>
            </div>

            {unansweredCount > 0 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 14px",
                  background: "rgba(245,158,11,0.08)",
                  border: "1px solid rgba(245,158,11,0.2)",
                  borderRadius: 8,
                  marginBottom: 20,
                  fontSize: "0.84rem",
                  color: "#FBBF24",
                }}
              >
                <AlertTriangle size={16} />
                You have {unansweredCount} unanswered question{unansweredCount > 1 ? "s" : ""}.
              </div>
            )}

            <div className={s.modalActions}>
              <button className={s.modalCancel} onClick={() => setShowSubmitModal(false)}>
                Continue Test
              </button>
              <button
                className={s.modalConfirm}
                onClick={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 size={14} className={s.spinner} /> Submitting...
                  </>
                ) : (
                  <>
                    <Send size={14} /> Confirm Submit
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
