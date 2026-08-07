"use client";
import { useState, useEffect, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Clock, Loader2, ChevronLeft, ChevronRight, Send,
  Flag, CheckCircle2, AlertTriangle, XCircle, X, Award,
  BookOpen, Camera, Mic, Maximize, Eye, EyeOff,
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
import s from "./take.module.css";


const OPTION_KEYS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const HEARTBEAT_INTERVAL = 30000; // 30s

/* ══════════════════════════════════════════════════════
   MAIN COMPONENT
   ══════════════════════════════════════════════════════ */
export default function StudentAssessmentTakePage() {
  const { id } = useParams();
  const router = useRouter();

  /* ── State ── */
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Assessment data
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState([]);

  // Navigation
  const [currentIndex, setCurrentIndex] = useState(0);

  // Answers: { [questionId]: [optionId, ...] }
  const [answers, setAnswers] = useState({});
  const [markedForReview, setMarkedForReview] = useState(new Set());

  // Timer
  const [timeLeft, setTimeLeft] = useState(null);
  const timerRef = useRef(null);
  const autoSubmittedRef = useRef(false);

  // Saving indicator
  const [saving, setSaving] = useState(false);

  // Submission
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  // Proctoring warnings
  const [warningMsg, setWarningMsg] = useState(null);
  const warningTimeoutRef = useRef(null);

  // Proctoring streams
  const [proctoringConfig, setProctoringConfig] = useState(null);
  const [webcamActive, setWebcamActive] = useState(false);
  const [audioActive, setAudioActive] = useState(false);
  const webcamStreamRef = useRef(null);
  const audioStreamRef = useRef(null);
  const webcamVideoRef = useRef(null);
  const [webcamHidden, setWebcamHidden] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  /* ══════════════════════════════════════════════════════
     FULLSCREEN ENFORCEMENT
     ══════════════════════════════════════════════════════ */
  useEffect(() => {
    const el = document.documentElement;
    if (!document.fullscreenElement) {
      const p = el.requestFullscreen?.() || el.webkitRequestFullscreen?.() || el.msRequestFullscreen?.();
      if (p && p.catch) p.catch(() => {});
    }
    setIsFullscreen(!!document.fullscreenElement);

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
        // 1. Start the assessment (409 = already started — fine for resume)
        try {
          await startAssessment(id);
        } catch {
          // Ignore — attempt may already exist (resume scenario)
        }

        // 2. Get shuffled questions via GET /api/org/assessments/:id/take
        const { ok: takeOk, data: takeData, status: takeStatus } = await takeAssessment(id);
        if (!takeOk) {
          if (takeStatus === 403) {
            setError("You are not authorised to take this assessment. Make sure your class has been assigned to it.");
          } else if (takeStatus === 404) {
            setError("Assessment not found.");
          } else {
            setError(takeData?.message || "Failed to load assessment.");
          }
          setLoading(false);
          return;
        }

        // 3. Parse response
        // takeData = { assessment: {...}, sections: [...], questions: [...], savedAnswers: {...} }
        const assessmentInfo = takeData?.assessment || {};
        const rawQuestions = takeData?.questions || [];

        const qs = rawQuestions.map((q) => ({
          ...q,
          id: q.questionId || q.question_id || q.id,
          questionText: q.title || q.questionText || q.question_text || "",
          multipleCorrect: q.allowMultipleCorrect ?? false,
        }));
        setQuestions(qs);
        setTitle(assessmentInfo.title || takeData?.title || "Assessment");

        // 4. Duration
        const sections = assessmentInfo.sections || takeData?.sections || [];
        const durationMins =
          assessmentInfo.durationMinutes || assessmentInfo.duration_minutes ||
          takeData?.durationMinutes || takeData?.duration_minutes ||
          assessmentInfo.duration || takeData?.duration ||
          (sections.length
            ? sections.reduce((sum, sec) => sum + (sec.sectionTimeLimit || sec.section_time_limit || sec.timeLimit || 0), 0)
            : 60);
        setTimeLeft(durationMins * 60);

        // 5. Restore saved answers — inline in /take response
        const inlineSaved = takeData?.savedAnswers || {};
        if (Object.keys(inlineSaved).length > 0) {
          // Normalize: ensure each value is an array
          const normalized = {};
          for (const [qId, ans] of Object.entries(inlineSaved)) {
            normalized[qId] = Array.isArray(ans) ? ans : [ans];
          }
          setAnswers(normalized);
        } else {
          // Fallback: GET /api/org/assessments/:id/answers
          try {
            const { ok: ansOk, data: ansData } = await getSavedAnswers(id);
            if (ansOk && ansData?.answers) {
              setAnswers(ansData.answers);
            }
          } catch {
            // Ignore
          }
        }

        // 6. Get remaining time from heartbeat (for resume)
        try {
          const { ok: hbOk, data: hbData } = await getHeartbeat(id);
          if (hbOk && hbData?.remainingTime != null && !hbData?.isInitial) {
            setTimeLeft(hbData.remainingTime);
          }
        } catch {
          // Ignore — use duration from assessment
        }

        // 7. Proctoring config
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
      if (proctoringConfig.webcam) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true });
          webcamStreamRef.current = stream;
          setWebcamActive(true);
          if (webcamVideoRef.current) {
            webcamVideoRef.current.srcObject = stream;
          }
        } catch {
          console.warn("Webcam access denied during assessment.");
        }
      }

      if (proctoringConfig.audio) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioStreamRef.current = stream;
          setAudioActive(true);
        } catch {
          console.warn("Microphone access denied during assessment.");
        }
      }
    }

    setupProctoring().then(() => {
      if (!document.fullscreenElement) {
        const p = document.documentElement.requestFullscreen?.();
        if (p && p.catch) p.catch(() => {});
      }
    });
  }, [loading, proctoringConfig]);

  // Keep webcam video element in sync
  useEffect(() => {
    if (webcamActive && webcamStreamRef.current && webcamVideoRef.current) {
      webcamVideoRef.current.srcObject = webcamStreamRef.current;
    }
  }, [webcamActive]);

  /* ══════════════════════════════════════════════════════
     TIMER
     ══════════════════════════════════════════════════════ */
  useEffect(() => {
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

  /* ── Auto-submit when timer hits 0 ── */
  useEffect(() => {
    if (timeLeft === 0 && !result && !loading && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      handleAutoSubmit();
    }
  }, [timeLeft, result, loading]);

  /* ── Heartbeat (every 30s) ── */
  const timeLeftRef = useRef(timeLeft);
  useEffect(() => { timeLeftRef.current = timeLeft; }, [timeLeft]);

  useEffect(() => {
    if (loading || result) return;

    const interval = setInterval(() => {
      sendHeartbeat(id, timeLeftRef.current).catch(() => {});
    }, HEARTBEAT_INTERVAL);

    return () => clearInterval(interval);
  }, [loading, result, id]);

  /* ── Tab switch detection ── */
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
      [webcamStreamRef, audioStreamRef].forEach((ref) => {
        if (ref.current) {
          ref.current.getTracks().forEach((t) => t.stop());
        }
      });
    };
  }, []);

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
  const answeredCount = Object.keys(answers).filter(k => answers[k]?.length > 0).length;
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

    // Save to backend: POST /api/org/assessments/:id/answer
    setSaving(true);
    try {
      await saveAnswer(id, questionId, newSelected);
    } catch {
      // silently fail — answer saved locally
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
      }
    } catch {
      setResult({ message: "Time expired. Assessment submitted." });
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    try {
      // Send final heartbeat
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

  /* ── Question sidebar button class ── */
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
            Your answers have been recorded. Results will be available once grading is complete.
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
                <span className={s.resultStatValue}>{result.correctAnswers ?? answeredCount}</span>
                <span className={s.resultStatLabel}>Answered</span>
              </div>
              <div className={s.resultStatItem}>
                <span className={s.resultStatValue}>{result.status || "Submitted"}</span>
                <span className={s.resultStatLabel}>Status</span>
              </div>
            </div>
          )}

          {/* If no score yet (pending grading) */}
          {result.score == null && result.totalMarks == null && (
            <div className={s.resultStats}>
              <div className={s.resultStatItem}>
                <span className={s.resultStatValue}>{totalQuestions}</span>
                <span className={s.resultStatLabel}>Total Questions</span>
              </div>
              <div className={s.resultStatItem}>
                <span className={s.resultStatValue}>{answeredCount}</span>
                <span className={s.resultStatLabel}>Answered</span>
              </div>
            </div>
          )}

          <button
            className={s.resultBtn}
            onClick={() => router.push("/dashboard/student/assessments")}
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
            Your camera or microphone has been disconnected. Please re-enable them to continue.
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

      {/* ═══ TOP BAR ═══ */}
      <div className={s.topBar}>
        {/* Left: title + section */}
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span className={s.topTitle}>{title}</span>
          <span className={s.topSection}>Section A · MCQ</span>
        </div>

        {/* Centre: legend */}
        <div className={s.topLegend}>
          <span className={s.legendItem}>
            <span className={`${s.legendDot} ${s.legendAttemptLater}`} />
            Attempt later
          </span>
          <span className={s.legendItem}>
            <span className={`${s.legendDot} ${s.legendAnswered}`} />
            Attempted
          </span>
          <span className={s.legendItem}>
            <span className={`${s.legendDot} ${s.legendSkipped}`} />
            Skipped
          </span>
        </div>

        {/* Right: save indicator + timer + q-count */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {saving && (
            <span className={s.savingIndicator}>
              <CheckCircle2 size={13} /> Saved
            </span>
          )}
          <div className={s.timerBox}>
            <span className={s.timerLabel}>Time Left</span>
            <span className={`${s.timerValue}${timeLeft <= 60 ? " danger" : timeLeft <= 300 ? " warning" : ""}`}>
              <Clock size={14} />
              {formatTime(timeLeft)}
            </span>
          </div>
          <div className={s.topQCount}>
            <span className={s.topQCountLabel}>Questions</span>
            <span className={s.topQCountValue}>{answeredCount} / {totalQuestions} Attempted</span>
          </div>
        </div>
      </div>

      {/* ═══ QUESTION NUMBER STRIP ═══ */}
      <div className={s.qStrip}>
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

      {/* ═══ MAIN CONTENT — split panes ═══ */}
      <div className={s.contentArea}>
        {/* ── LEFT: Question ── */}
        <div className={s.questionPane}>
          {currentQuestion && (
            <>
              <div className={s.questionMeta}>
                <span className={s.questionNumber}>
                  Question : {currentIndex + 1}
                  {currentQuestion.marks != null && (
                    <span className={s.questionMarks} style={{ marginLeft: 12 }}>
                      <Award size={12} />
                      {currentQuestion.marks} marks
                    </span>
                  )}
                </span>
                <button
                  className={markedForReview.has(currentQuestion.id) ? s.markReviewActive : s.markReviewBtn}
                  onClick={() => toggleReview(currentQuestion.id)}
                >
                  <Flag size={12} />
                  {markedForReview.has(currentQuestion.id) ? "Unmark" : "Mark for Review"}
                </button>
              </div>
              <div className={s.questionText}>
                {currentQuestion.questionText || "—"}
              </div>
            </>
          )}
        </div>

        {/* ── RIGHT: Answer ── */}
        <div className={s.answerPane}>
          {currentQuestion && (
            <>
              <div className={s.answerPaneLabel}>Enter Response</div>
              <div className={s.answerSelectLabel}>
                {currentQuestion.multipleCorrect ? "Select all that apply:" : "Select any one:"}
              </div>

              {/* MCQ Options */}
              {(currentQuestion.options || []).length > 0 && (
                <div className={s.optionsList}>
                  {(currentQuestion.options || []).map((opt, oi) => {
                    const isSelected = (answers[currentQuestion.id] || []).includes(opt.id);
                    const isMultiple = currentQuestion.multipleCorrect;
                    return (
                      <div
                        key={opt.id}
                        className={isSelected ? s.optionSelected : s.optionItem}
                        onClick={() => handleSelectOption(currentQuestion.id, opt.id, isMultiple)}
                      >
                        {isMultiple ? (
                          <div className={isSelected ? s.optionCheckboxSelected : s.optionCheckbox}>
                            {isSelected && <CheckCircle2 size={11} style={{ color: "#fff" }} />}
                          </div>
                        ) : (
                          <div className={isSelected ? s.optionRadioSelected : s.optionRadio}>
                            {isSelected && <div className={s.optionRadioDot} />}
                          </div>
                        )}
                        <div className={s.optionLabel}>
                          <span className={s.optionKey}>{OPTION_KEYS[oi] || oi + 1}</span>
                          <span className={s.optionText}>
                            {opt.text || opt.option_text || `Option ${oi + 1}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Descriptive answer */}
              {(currentQuestion.type === "short_descriptive" || currentQuestion.type === "long_descriptive") && (
                <textarea
                  className={s.answerTextarea}
                  value={
                    typeof answers[currentQuestion.id] === "string"
                      ? answers[currentQuestion.id]
                      : Array.isArray(answers[currentQuestion.id])
                        ? answers[currentQuestion.id][0] || ""
                        : ""
                  }
                  rows={currentQuestion.type === "long_descriptive" ? 12 : 5}
                  placeholder="Write your answer here..."
                  onChange={(e) => {
                    const val = e.target.value;
                    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: val }));
                  }}
                  onBlur={() => {
                    const val = answers[currentQuestion.id];
                    if (val) saveAnswer(id, currentQuestion.id, val).catch(() => {});
                  }}
                />
              )}

              {/* Coding answer */}
              {["coding", "output_based", "debugging", "sql_query"].includes(currentQuestion.type) && (
                <textarea
                  className={s.codeTextarea}
                  value={
                    typeof answers[currentQuestion.id] === "string"
                      ? answers[currentQuestion.id]
                      : currentQuestion.starterCode || ""
                  }
                  rows={16}
                  spellCheck={false}
                  placeholder="// Write your code here..."
                  onChange={(e) => {
                    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: e.target.value }));
                  }}
                  onBlur={() => {
                    const val = answers[currentQuestion.id];
                    if (val) saveAnswer(id, currentQuestion.id, val).catch(() => {});
                  }}
                />
              )}

              {/* Clear answer */}
              {answers[currentQuestion.id]?.length > 0 && (
                <button
                  className={s.clearAnswer}
                  onClick={() => handleClearAnswer(currentQuestion.id)}
                >
                  <X size={13} /> Clear Selection
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* ═══ BOTTOM ACTION BAR ═══ */}
      <div className={s.bottomBar}>
        <div className={s.bottomLeft}>
          <button className={s.endSectionBtn} onClick={() => setShowSubmitModal(true)}>
            <Send size={14} /> End Section
          </button>
          <button className={s.reportBtn} onClick={() => showWarning("Report feature coming soon.")}>
            <Flag size={13} /> Report question
          </button>
        </div>

        <div className={s.bottomRight}>
          <button
            className={s.attemptLaterBtn}
            onClick={() => { if (currentQuestion) toggleReview(currentQuestion.id); }}
          >
            <Flag size={13} />
            {currentQuestion && markedForReview.has(currentQuestion.id) ? "Unmark Later" : "Attempt later"}
          </button>

          <button className={s.navBtnSecondary} onClick={goPrev} disabled={currentIndex === 0}>
            <ChevronLeft size={15} /> Previous
          </button>

          {currentIndex < totalQuestions - 1 ? (
            <button className={s.navBtn} onClick={goNext}>
              Next <ChevronRight size={15} />
            </button>
          ) : (
            <button className={s.navBtn} onClick={() => setShowSubmitModal(true)}>
              <Send size={14} /> Submit
            </button>
          )}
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
                  color: "#b45309",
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
