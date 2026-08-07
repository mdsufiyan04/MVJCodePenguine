"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft, Clock, FileQuestion, Award, Loader2,
  CheckCircle2, XCircle, Shield, Monitor,
  Camera, Mic, Maximize, BookOpen, AlertTriangle,
  Navigation, MinusCircle, Play, Info,
} from "lucide-react";
import { getMyAssessments } from "@/lib/api";
import s from "./instructions.module.css";

/* ══════════════════════════════════════════════════════
   Normalise the API response into a flat assessmentConfig
   ══════════════════════════════════════════════════════ */
function buildConfig(assessment) {
  return {
    title: assessment.title || "Assessment",
    description: assessment.description || "",
    duration:
      assessment.duration_minutes ||
      assessment.durationMinutes ||
      assessment.duration ||
      (assessment.sections?.length
        ? assessment.sections.reduce((sum, sec) => sum + (sec.sectionTimeLimit || sec.section_time_limit || sec.timeLimit || 0), 0)
        : 0),
    totalQuestions:
      assessment.totalQuestions ??
      assessment.total_questions ??
      assessment.questions?.length ??
      assessment.question_count ??
      assessment.questionCount ??
      (assessment.sections?.length
        ? assessment.sections.reduce((sum, sec) => sum + (sec.questionCount || sec.question_count || sec.numberOfQuestions || 0), 0)
        : 0),
    totalMarks:
      assessment.total_marks ??
      assessment.totalMarks ??
      (assessment.questions?.length
        ? assessment.questions.reduce((sum, q) => sum + (q.marks || q.mark || q.points || 0), 0)
        : 0),
    allowBackForth:
      assessment.allow_back_forth ??
      assessment.allowBackForth ??
      assessment.allowBackAndForth ??
      true,
    fullScreenRequired:
      assessment.full_screen_required ??
      assessment.fullScreenRequired ??
      true,
    screenRecording:
      assessment.screen_recording ??
      assessment.screenRecording ??
      assessment.enableScreenRecording ??
      assessment.enable_screen_recording ??
      false,
    webcamRecording:
      assessment.webcam_recording ??
      assessment.webcamRecording ??
      assessment.enableVideoRecording ??
      assessment.enable_video_recording ??
      false,
    audioRecording:
      assessment.audio_recording ??
      assessment.audioRecording ??
      assessment.enableAudioRecording ??
      assessment.enable_audio_recording ??
      false,
    negativeMarking: {
      enabled:
        assessment.negative_marking?.enabled ??
        assessment.negativeMarking?.enabled ??
        assessment.negativeMarkingEnabled ??
        false,
      type:
        assessment.negative_marking?.type ??
        assessment.negativeMarking?.type ??
        assessment.defaultNegativeMarkingType ??
        "fixed",
      value:
        assessment.negative_marking?.value ??
        assessment.negativeMarking?.value ??
        assessment.defaultNegativeValue ??
        0,
    },
  };
}

/* ══════════════════════════════════════════════════════
   MAIN PAGE COMPONENT — Organisation Student Instructions
   ══════════════════════════════════════════════════════ */
export default function AssessmentInstructionPage() {
  const { id } = useParams();
  const router = useRouter();

  const [assessment, setAssessment] = useState(null);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // System checks
  const [fullscreenReady, setFullscreenReady] = useState(false);
  const [screenReady, setScreenReady] = useState(false);
  const [webcamReady, setWebcamReady] = useState(false);
  const [audioReady, setAudioReady] = useState(false);

  // Permission failures
  const [screenDenied, setScreenDenied] = useState(false);
  const [webcamDenied, setWebcamDenied] = useState(false);
  const [audioDenied, setAudioDenied] = useState(false);

  // Streams
  const screenStreamRef = useRef(null);
  const webcamStreamRef = useRef(null);
  const audioStreamRef = useRef(null);
  const webcamVideoRef = useRef(null);

  // Agreement
  const [agreed, setAgreed] = useState(false);

  // Submission status
  const [myStatus, setMyStatus] = useState(null);

  /* ── Fetch assessment details ── */
  useEffect(() => {
    async function load() {
      try {
        // Use the student-filtered endpoint — only returns assessments this
        // student has been invited to (or whose class is assigned).
        const { ok, data } = await getMyAssessments({ page: 1, limit: 200 });
        if (!ok) {
          setError(data?.message || "Failed to load assessments.");
          setLoading(false);
          return;
        }

        const list = data?.assessments || data || [];
        const match = list.find((a) => String(a.id) === String(id));

        if (!match) {
          // Student is not invited to this assessment
          setError("You are not authorised to view this assessment. Make sure your class has been assigned or you have been individually invited.");
          setLoading(false);
          return;
        }

        setAssessment(match);
        setConfig(buildConfig(match));

        const ms = match.attempt_status || match.myStatus || match.my_status || match.invitee_status || null;
        if (ms) setMyStatus(ms);
      } catch {
        setError("Network error.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  /* ── Fullscreen listener ── */
  useEffect(() => {
    const onFsChange = () => setFullscreenReady(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  /* ── Cleanup streams on unmount ── */
  useEffect(() => {
    return () => {
      [screenStreamRef, webcamStreamRef, audioStreamRef].forEach((ref) => {
        if (ref.current) ref.current.getTracks().forEach((t) => t.stop());
      });
    };
  }, []);

  /* ── Wire webcam video after element mounts ── */
  useEffect(() => {
    if (webcamReady && webcamStreamRef.current && webcamVideoRef.current) {
      webcamVideoRef.current.srcObject = webcamStreamRef.current;
    }
  }, [webcamReady]);

  /* ── Permission handlers ── */
  const requestFullscreen = useCallback(async () => {
    try { await document.documentElement.requestFullscreen(); } catch { /* denied */ }
  }, []);

  const requestScreen = useCallback(async () => {
    try {
      setScreenDenied(false);
      if (!navigator.mediaDevices?.getDisplayMedia) { setScreenDenied(true); return; }
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const vt = stream.getVideoTracks()[0];
      const surface = vt?.getSettings?.()?.displaySurface;
      if (surface && surface !== "monitor") {
        stream.getTracks().forEach((t) => t.stop());
        setScreenDenied(true); setScreenReady(false); return;
      }
      screenStreamRef.current = stream;
      setScreenReady(true);
      vt.addEventListener("ended", () => { setScreenReady(false); screenStreamRef.current = null; });
    } catch { setScreenDenied(true); setScreenReady(false); }
  }, []);

  const requestWebcam = useCallback(async () => {
    try {
      setWebcamDenied(false);
      if (!navigator.mediaDevices?.getUserMedia) { setWebcamDenied(true); return; }
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      webcamStreamRef.current = stream;
      setWebcamReady(true);
      if (webcamVideoRef.current) webcamVideoRef.current.srcObject = stream;
    } catch { setWebcamDenied(true); setWebcamReady(false); }
  }, []);

  const requestAudio = useCallback(async () => {
    try {
      setAudioDenied(false);
      if (!navigator.mediaDevices?.getUserMedia) { setAudioDenied(true); return; }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      if (stream.getAudioTracks().length > 0) setAudioReady(true);
      else setAudioDenied(true);
    } catch { setAudioDenied(true); setAudioReady(false); }
  }, []);

  /* ── Readiness logic ── */
  function isAllReady() {
    if (!config) return false;
    if (config.fullScreenRequired && !fullscreenReady) return false;
    if (config.screenRecording && !screenReady) return false;
    if (config.webcamRecording && !webcamReady) return false;
    if (config.audioRecording && !audioReady) return false;
    return true;
  }

  const canStart = isAllReady() && agreed && myStatus !== "submitted" && myStatus !== "completed";

  const anyProctoringRequired =
    config && (config.fullScreenRequired || config.screenRecording || config.webcamRecording || config.audioRecording);

  /* ── Begin assessment → navigate to /take ── */
  function handleBegin() {
    if (!canStart) return;
    router.push(`/dashboard/student/assessments/${id}/take`);
  }

  const isSubmitted = myStatus === "submitted" || myStatus === "completed";

  /* ══════════  RENDER  ══════════ */

  if (loading) {
    return (
      <div className={s.instructionPage}>
        <div className={s.loadingContainer}>
          <Loader2 size={36} className={s.spinner} style={{ color: "#3B82F6" }} />
          <p className={s.loadingText}>Loading assessment details…</p>
        </div>
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className={s.instructionPage}>
        <button className={s.backLink} onClick={() => router.back()}>
          <ArrowLeft size={16} /> Back to Assessments
        </button>
        <div className={s.errorContainer}>
          <XCircle size={40} style={{ color: "#F87171" }} />
          <p className={s.errorText}>{error || "Assessment not found."}</p>
          <button className={s.retryBtn} onClick={() => window.location.reload()}>Retry</button>
        </div>
      </div>
    );
  }

  const isProctoringNone = !config.screenRecording && !config.webcamRecording && !config.audioRecording;

  return (
    <div className={s.instructionPage}>
      {/* Back */}
      <button className={s.backLink} onClick={() => router.back()}>
        <ArrowLeft size={16} /> Back to Assessments
      </button>

      {/* ═══ 1. HEADER ═══ */}
      <div className={s.headerCard}>
        <h1 className={s.headerTitle}>{config.title}</h1>
        {config.description && (
          <p style={{ fontSize: "0.9rem", color: "#94A3B8", margin: "0 0 16px" }}>
            {config.description}
          </p>
        )}
        <div className={s.headerMeta}>
          <div className={s.metaItem}>
            <Clock size={16} />
            <span>Duration:</span>
            <span className={s.metaValue}>{config.duration} min</span>
          </div>
          <div className={s.metaItem}>
            <FileQuestion size={16} />
            <span>Questions:</span>
            <span className={s.metaValue}>{config.totalQuestions}</span>
          </div>
          <div className={s.metaItem}>
            <Award size={16} />
            <span>Total Marks:</span>
            <span className={s.metaValue}>{config.totalMarks}</span>
          </div>
        </div>
      </div>

      {/* ═══ 2. GENERAL INSTRUCTIONS ═══ */}
      <div className={s.section}>
        <h2 className={s.sectionTitle}>
          <span className={s.sectionIcon} style={{ background: "rgba(59,130,246,0.12)" }}>
            <BookOpen size={16} style={{ color: "#3B82F6" }} />
          </span>
          General Instructions
        </h2>
        <ul className={s.instructionList}>
          <li className={s.instructionItem}>
            <Info size={14} className={s.instructionBullet} />
            Ensure you have a stable internet connection before starting the assessment.
          </li>
          <li className={s.instructionItem}>
            <Info size={14} className={s.instructionBullet} />
            Do not refresh or close the browser during the test. Doing so may result in loss of progress.
          </li>
          <li className={s.warningItem}>
            <AlertTriangle size={14} className={s.warningBullet} />
            The test will auto-submit when the allotted time expires.
          </li>
          <li className={s.dangerItem}>
            <AlertTriangle size={14} className={s.dangerBullet} />
            Any form of malpractice may result in immediate disqualification.
          </li>
        </ul>
      </div>

      {/* ═══ 3. NAVIGATION RULES ═══ */}
      <div className={s.section}>
        <h2 className={s.sectionTitle}>
          <span className={s.sectionIcon} style={{ background: "rgba(139,92,246,0.12)" }}>
            <Navigation size={16} style={{ color: "#A78BFA" }} />
          </span>
          Navigation Rules
        </h2>
        <ul className={s.instructionList}>
          {config.allowBackForth ? (
            <li className={s.instructionItem}>
              <CheckCircle2 size={14} className={s.instructionBullet} />
              You may navigate between questions freely and modify answers before final submission.
            </li>
          ) : (
            <li className={s.warningItem}>
              <AlertTriangle size={14} className={s.warningBullet} />
              You cannot return to previous questions once answered. Questions must be answered in sequence.
            </li>
          )}
        </ul>
      </div>

      {/* ═══ 4. SCORING / NEGATIVE MARKING ═══ */}
      <div className={s.section}>
        <h2 className={s.sectionTitle}>
          <span className={s.sectionIcon} style={{ background: "rgba(245,158,11,0.12)" }}>
            <MinusCircle size={16} style={{ color: "#FBBF24" }} />
          </span>
          Scoring Policy
        </h2>
        <ul className={s.instructionList}>
          {!config.negativeMarking.enabled ? (
            <>
              <li className={s.instructionItem}>
                <CheckCircle2 size={14} className={s.instructionBullet} />
                There is no negative marking for incorrect answers.
              </li>
              <li className={s.instructionItem}>
                <Info size={14} className={s.instructionBullet} />
                Only correct answers will be awarded marks.
              </li>
            </>
          ) : config.negativeMarking.type === "fixed" ? (
            <>
              <li className={s.warningItem}>
                <AlertTriangle size={14} className={s.warningBullet} />
                For every incorrect answer, <strong>{config.negativeMarking.value} marks</strong> will be deducted.
              </li>
              <li className={s.instructionItem}>
                <Info size={14} className={s.instructionBullet} />
                Unattempted questions will not be penalized.
              </li>
            </>
          ) : (
            <>
              <li className={s.warningItem}>
                <AlertTriangle size={14} className={s.warningBullet} />
                For every incorrect answer, <strong>{config.negativeMarking.value}%</strong> of the question&apos;s marks will be deducted.
              </li>
              <li className={s.instructionItem}>
                <Info size={14} className={s.instructionBullet} />
                Unattempted questions will not be penalized.
              </li>
            </>
          )}
        </ul>

        {config.negativeMarking.enabled && (
          <div className={s.exampleBox}>
            <span className={s.exampleLabel}>Example:</span>
            {config.negativeMarking.type === "fixed" ? (
              <>
                If a question carries 1 mark and is answered incorrectly, your total score
                will decrease by {config.negativeMarking.value}.
              </>
            ) : (
              <>
                If a question carries 2 marks and the penalty is{" "}
                {config.negativeMarking.value}%,{" "}
                {((2 * config.negativeMarking.value) / 100).toFixed(2)} marks will be
                deducted.
              </>
            )}
          </div>
        )}
      </div>

      {/* ═══ 5. PROCTORING INSTRUCTIONS ═══ */}
      <div className={s.section}>
        <h2 className={s.sectionTitle}>
          <span className={s.sectionIcon} style={{ background: "rgba(239,68,68,0.12)" }}>
            <Shield size={16} style={{ color: "#F87171" }} />
          </span>
          Proctoring &amp; Monitoring
        </h2>
        <ul className={s.instructionList}>
          {isProctoringNone ? (
            <li className={s.instructionItem}>
              <Info size={14} className={s.instructionBullet} />
              This assessment is not proctored, but academic integrity is expected.
            </li>
          ) : (
            <>
              {config.screenRecording && (
                <>
                  <li className={s.dangerItem}>
                    <Monitor size={14} className={s.dangerBullet} />
                    Your entire screen will be recorded throughout the assessment.
                  </li>
                  <li className={s.warningItem}>
                    <AlertTriangle size={14} className={s.warningBullet} />
                    You must share your <strong>entire screen</strong> — sharing only a tab or window will not be accepted.
                  </li>
                  <li className={s.warningItem}>
                    <AlertTriangle size={14} className={s.warningBullet} />
                    Switching tabs or minimizing the window may lead to termination.
                  </li>
                </>
              )}
              {config.webcamRecording && (
                <>
                  <li className={s.dangerItem}>
                    <Camera size={14} className={s.dangerBullet} />
                    Your webcam will remain active throughout the assessment.
                  </li>
                  <li className={s.warningItem}>
                    <AlertTriangle size={14} className={s.warningBullet} />
                    Ensure your face is clearly visible at all times.
                  </li>
                </>
              )}
              {config.audioRecording && (
                <>
                  <li className={s.dangerItem}>
                    <Mic size={14} className={s.dangerBullet} />
                    Audio will be recorded during the test.
                  </li>
                  <li className={s.warningItem}>
                    <AlertTriangle size={14} className={s.warningBullet} />
                    Conversations or background noise may be flagged.
                  </li>
                </>
              )}
            </>
          )}
        </ul>
      </div>

      {/* ═══ 6. SYSTEM READINESS CHECK ═══ */}
      {anyProctoringRequired && (
        <div className={s.systemPanel}>
          <h2 className={s.systemTitle}>
            <Shield size={18} style={{ color: "#3B82F6" }} />
            System Readiness Check
          </h2>
          <div className={s.checkList}>
            {config.fullScreenRequired && (
              <div className={fullscreenReady ? s.checkRowReady : s.checkRow}>
                <span className={s.checkLabel}><Maximize size={16} /> Fullscreen Mode</span>
                {fullscreenReady ? (
                  <span className={s.checkStatusReady}><CheckCircle2 size={16} /> Active</span>
                ) : (
                  <button className={s.grantBtn} onClick={requestFullscreen}>
                    <Maximize size={13} /> Enter Fullscreen
                  </button>
                )}
              </div>
            )}

            {config.screenRecording && (
              <div className={screenReady ? s.checkRowReady : screenDenied ? s.checkRowFailed : s.checkRow}>
                <span className={s.checkLabel}><Monitor size={16} /> Screen Recording Access</span>
                {screenReady ? (
                  <span className={s.checkStatusReady}><CheckCircle2 size={16} /> Granted</span>
                ) : screenDenied ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className={s.checkStatusFailed}><XCircle size={16} /> Denied</span>
                    <button className={s.grantBtn} onClick={requestScreen}>Retry</button>
                  </div>
                ) : (
                  <button className={s.grantBtn} onClick={requestScreen}>
                    <Monitor size={13} /> Grant Access
                  </button>
                )}
              </div>
            )}

            {config.webcamRecording && (
              <>
                <div className={webcamReady ? s.checkRowReady : webcamDenied ? s.checkRowFailed : s.checkRow}>
                  <span className={s.checkLabel}><Camera size={16} /> Webcam Access</span>
                  {webcamReady ? (
                    <span className={s.checkStatusReady}><CheckCircle2 size={16} /> Active</span>
                  ) : webcamDenied ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span className={s.checkStatusFailed}><XCircle size={16} /> Denied</span>
                      <button className={s.grantBtn} onClick={requestWebcam}>Retry</button>
                    </div>
                  ) : (
                    <button className={s.grantBtn} onClick={requestWebcam}>
                      <Camera size={13} /> Enable Webcam
                    </button>
                  )}
                </div>
                {webcamReady && (
                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <video ref={webcamVideoRef} autoPlay playsInline muted className={s.webcamPreview} />
                  </div>
                )}
              </>
            )}

            {config.audioRecording && (
              <div className={audioReady ? s.checkRowReady : audioDenied ? s.checkRowFailed : s.checkRow}>
                <span className={s.checkLabel}><Mic size={16} /> Microphone Access</span>
                {audioReady ? (
                  <span className={s.checkStatusReady}><CheckCircle2 size={16} /> Active</span>
                ) : audioDenied ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span className={s.checkStatusFailed}><XCircle size={16} /> Denied</span>
                    <button className={s.grantBtn} onClick={requestAudio}>Retry</button>
                  </div>
                ) : (
                  <button className={s.grantBtn} onClick={requestAudio}>
                    <Mic size={13} /> Enable Microphone
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══ 7. AGREEMENT + START ═══ */}
      {isSubmitted ? (
        <div className={s.section}>
          <div style={{
            textAlign: "center", padding: "40px 24px",
            background: "rgba(16,185,129,0.06)",
            border: "1px solid rgba(16,185,129,0.15)", borderRadius: 16,
          }}>
            <CheckCircle2 size={48} style={{ color: "#10B981", marginBottom: 16 }} />
            <h2 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#10B981", margin: "0 0 8px" }}>
              Assessment Completed
            </h2>
            <p style={{ fontSize: "0.9rem", color: "#94A3B8", margin: "0 0 20px" }}>
              You have already submitted this assessment. Your answers have been recorded.
            </p>
            <button
              className={s.backLink}
              onClick={() => router.push("/dashboard/student/assessments")}
              style={{ margin: "0 auto", display: "inline-flex" }}
            >
              <ArrowLeft size={16} /> Back to My Assessments
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className={s.agreementSection}>
            <label className={s.checkboxRow}>
              <input
                type="checkbox"
                className={s.checkbox}
                checked={agreed}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAgreed(checked);
                  if (checked && config?.fullScreenRequired && !document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch(() => {});
                  }
                }}
              />
              <span className={s.checkboxLabel}>
                I have read and understood all the instructions above. I agree to abide by
                the assessment rules and understand that any violation may result in
                disqualification.
              </span>
            </label>
          </div>

          <div className={s.startSection}>
            <button className={s.startBtn} disabled={!canStart} onClick={handleBegin}>
              <Play size={18} />
              Begin Assessment
            </button>
          </div>

          {!canStart && (
            <p style={{ textAlign: "center", fontSize: "0.82rem", color: "#64748B", margin: "-8px 0 24px" }}>
              {!agreed
                ? "Please agree to the instructions to continue."
                : "Please complete all system checks above to begin."}
            </p>
          )}
        </>
      )}
    </div>
  );
}
