import { getToken, getOrganizations as getStoredOrgs, getOrgConfig } from './localStorageUtils';
import { API_BASE_URL } from './apiBase';
import { getRuntimeConfig } from './runtimeConfig';

const BASE_URL = API_BASE_URL;

/**
 * Resolve the current org ID from all available sources.
 * Priority: encrypted localStorage org_config → sessionStorage → organizations list.
 */
function resolveOrgId() {
  if (typeof window === "undefined") return null;

  // 1. Primary: encrypted localStorage org_config
  try {
    const orgConfig = getOrgConfig();
    if (orgConfig) {
      const id = orgConfig.id || orgConfig.org_id || orgConfig.orgId;
      if (id) return id;
    }
  } catch (_e) { /* ignore */ }

  // 2. Legacy: sessionStorage org_config
  try {
    const stored = sessionStorage.getItem("org_config");
    if (stored) {
      const org = JSON.parse(stored);
      const id = org?.id || org?.org_id || org?.orgId;
      if (id) return id;
    }
  } catch (_e) { /* ignore */ }

  // 3. Fallback: first org from encrypted organizations list
  try {
    const orgs = getStoredOrgs();
    if (orgs && orgs.length > 0) {
      const firstOrg = orgs[0];
      const id = firstOrg?.id || firstOrg?.org_id || firstOrg?.orgId;
      if (id) {
        sessionStorage.setItem("org_config", JSON.stringify(firstOrg));
        return id;
      }
    }
  } catch (_e) { /* ignore */ }

  return null;
}

/**
 * Resolve the current org slug from all available sources.
 */
function resolveOrgSlug() {
  if (typeof window === "undefined") return null;
  let slug = getRuntimeConfig().tenant;
  if (!slug) {
    try {
      const orgConfig = getOrgConfig();
      slug = orgConfig?.slug || orgConfig?.org_slug || null;
    } catch (_e) { /* ignore */ }
  }
  if (!slug) {
    try {
      const stored = sessionStorage.getItem("org_config");
      if (stored) {
        const org = JSON.parse(stored);
        slug = org?.slug || org?.org_slug || null;
      }
    } catch (_e) { /* ignore */ }
  }
  return slug;
}

async function apiRequest(endpoint, options = {}) {
  const config = {
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    ...options,
  };

  if (typeof window !== "undefined") {
    // Inject auth token
    const token = getToken();
    if (token) {
      config.headers["Authorization"] = `Bearer ${token}`;
    }

    // Inject Org ID + org slug if available (skip for global assessment routes which need no org context)
    const isGlobalRoute = endpoint.startsWith("/api/assessments/") || endpoint.startsWith("/api/assessments?");
    if (!isGlobalRoute) {
      const orgId = resolveOrgId();
      if (orgId) {
        config.headers["X-Org-Id"] = orgId;
      }

      // Inject x-org-slug — required by backend on localhost (subdomain handles it in production)
      // Priority: URL-based tenant → stored org_config slug → sessionStorage org_config slug
      const slug = resolveOrgSlug();
      if (slug) {
        config.headers["x-org-slug"] = slug;
      }
    }
  }

  const res = await fetch(`${BASE_URL}${endpoint}`, config);
  let data;
  try {
    data = await res.json();
  } catch {
    // Backend returned non-JSON (plain text error, empty body, etc.)
    data = { message: res.statusText || "Request failed" };
  }

  return { ok: res.ok, status: res.status, data };
}

// ── Auth ──

export async function requestOTP(email) {
  return apiRequest("/api/auth/request-otp", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function verifyOTP(email, otp) {
  return apiRequest("/api/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({ email, otp }),
  });
}

/** Called after OTP verify when requiresProfileCompletion: true */
export async function completeProfile({ email, name, orgId, orgType }) {
  return apiRequest("/api/auth/complete-profile", {
    method: "POST",
    body: JSON.stringify({ email, name, orgId, orgType }),
  });
}

/** Get current user profile + org memberships. Requires token in localStorage. */
export async function getMe() {
  return apiRequest("/api/auth/me");
}

// ── Organisations ──

/** List all active + approved orgs (public) */
export async function getOrganizations() {
  return apiRequest("/api/organizations");
}

/** Join an org by UUID. Requires token. */
export async function joinOrg(orgId) {
  return apiRequest(`/api/organizations/${orgId}/join`, { method: "POST" });
}

// ── Config ──

/** All approved orgs — used for org picker on landing page (public) */
export async function getConfig() {
  return apiRequest("/api/config");
}

// ── Demo requests ──

export async function submitDemoRequest({ businessEmail, firstName, lastName, companyName, jobTitle, companySize, country, solutionInterest }) {
  return apiRequest("/api/demo-requests", {
    method: "POST",
    body: JSON.stringify({
      email: businessEmail,
      firstName,
      lastName,
      companyName,
      jobTitle,
      companySize,
      country,
      solutionInterest,
    }),
  });
}

// ── Invite / Super Admin ──

export async function validateInviteToken(token) {
  return apiRequest(`/api/invite/validate?token=${encodeURIComponent(token)}`);
}

export async function createSuperAdmin({ token, name }) {
  return apiRequest("/api/invite/create-super-admin", {
    method: "POST",
    body: JSON.stringify({ token, name }),
  });
}

/** Super Admin invites someone as admin for an org */
export async function inviteAdmin(orgId, { email, department }) {
  return apiRequest(`/api/organizations/${orgId}/invite-admin`, {
    method: "POST",
    body: JSON.stringify({ email, department }),
  });
}

/** Invited admin accepts invite — gets JWT + logged in */
export async function acceptInvite({ token, name }) {
  return apiRequest("/api/invite/accept", {
    method: "POST",
    body: JSON.stringify({ token, name }),
  });
}

// ── Student Bulk Upload ──

/** Upload a CSV file to bulk-add students. Must be accessed via org subdomain. */
export async function bulkUploadStudents(file) {
  const formData = new FormData();
  formData.append("file", file);

  const config = {
    method: "POST",
    body: formData,
    headers: {},  // Do NOT set Content-Type — browser sets it with boundary for FormData
  };

  if (typeof window !== "undefined") {
    const token = getToken();
    if (token) {
      config.headers["Authorization"] = `Bearer ${token}`;
    }
    const orgId = resolveOrgId();
    if (orgId) {
      config.headers["X-Org-Id"] = orgId;
    }
    const slug = resolveOrgSlug();
    if (slug) {
      config.headers["x-org-slug"] = slug;
    }
  }

  const res = await fetch(`${BASE_URL}/api/org/students/bulk-upload`, config);
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

/** Returns the full URL for downloading the sample CSV template */
export function getStudentBulkUploadSampleURL() {
  return `${BASE_URL}/api/org/students/bulk-upload/sample`;
}

// ── Class CRUD ──

/** Fetch all classes for the current organization */
export async function getClasses() {
  return apiRequest("/api/org/classes");
}

/** Create a new class */
export async function createClass(payload) {
  return apiRequest("/api/org/classes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Get a single class by ID */
export async function getClassById(classId) {
  return apiRequest(`/api/org/classes/${classId}`);
}

/** Update a class */
export async function updateClass(classId, payload) {
  return apiRequest(`/api/org/classes/${classId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

/** Delete a class (super_admin only) */
export async function deleteClass(classId) {
  return apiRequest(`/api/org/classes/${classId}`, {
    method: "DELETE",
  });
}

// ── Class Student Enrollment ──

/** Fetch students in a specific class */
export async function getClassStudents(classId) {
  return apiRequest(`/api/org/classes/${classId}/students`);
}

/** Add students to a class */
export async function addClassStudents(classId, studentIds) {
  return apiRequest(`/api/org/classes/${classId}/students`, {
    method: "POST",
    body: JSON.stringify({ studentIds }),
  });
}

/** Remove a single student from a class */
export async function removeClassStudent(classId, studentId) {
  return apiRequest(`/api/org/classes/${classId}/students/${studentId}`, {
    method: "DELETE",
  });
}

/** Bulk remove students from a class */
export async function bulkRemoveClassStudents(classId, studentIds) {
  return apiRequest(`/api/org/classes/${classId}/students`, {
    method: "DELETE",
    body: JSON.stringify({ studentIds }),
  });
}

// ── Class ↔ Assessment Assignment ──

/** Assign assessments to a class */
export async function assignClassAssessments(classId, assessmentIds) {
  return apiRequest(`/api/org/classes/${classId}/assessments`, {
    method: "POST",
    body: JSON.stringify({ assessmentIds }),
  });
}

/** List assessments assigned to a class */
export async function getClassAssessments(classId) {
  return apiRequest(`/api/org/classes/${classId}/assessments`);
}

/** Unassign an assessment from a class */
export async function unassignClassAssessment(classId, assessmentId) {
  return apiRequest(`/api/org/classes/${classId}/assessments/${assessmentId}`, {
    method: "DELETE",
  });
}

// ── Assessment APIs ──

/** Create a new assessment */
export async function createAssessment(payload) {
  return apiRequest("/api/org/assessments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** List assessments (with optional filters) */
export async function getAssessments({ status, search, page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page, limit });
  if (status) params.set("status", status);
  if (search) params.set("search", search);
  return apiRequest(`/api/org/assessments?${params}`);
}

/** Get a single assessment by ID */
export async function getAssessmentById(id) {
  return apiRequest(`/api/org/assessments/${id}`);
}

/** Update an assessment (metadata only, not questions) */
export async function updateAssessment(id, payload) {
  return apiRequest(`/api/org/assessments/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

/** Delete an assessment — Super Admin only, soft-delete */
export async function deleteAssessment(id) {
  return apiRequest(`/api/org/assessments/${id}`, { method: "DELETE" });
}

/** Publish an assessment */
export async function publishAssessment(id) {
  return apiRequest(`/api/org/assessments/${id}/publish`, { method: "PATCH" });
}

/** Archive an assessment */
export async function archiveAssessment(id) {
  return apiRequest(`/api/org/assessments/${id}/archive`, { method: "PATCH" });
}

/** Restore an archived assessment back to draft */
export async function restoreAssessment(id) {
  return apiRequest(`/api/org/assessments/${id}/restore`, { method: "PATCH" });
}

// ── Subjects ──

/** List all subjects for the current org */
export async function getSubjects() {
  return apiRequest("/api/org/subjects");
}

/** Student: get my assessments */
export async function getMyAssessments({ status, page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page, limit });
  if (status) params.set("status", status);
  return apiRequest(`/api/org/assessments/my?${params}`);
}

/** Student: start an assessment */
export async function startAssessment(id) {
  return apiRequest(`/api/org/assessments/${id}/start`, { method: "POST" });
}

/** Student: take an assessment (get questions in shuffled order) */
export async function takeAssessment(id) {
  return apiRequest(`/api/org/assessments/${id}/take`);
}

/** Student: save an MCQ answer */
export async function saveAnswer(id, questionId, answer) {
  return apiRequest(`/api/org/assessments/${id}/answer`, {
    method: "POST",
    body: JSON.stringify({ questionId, answer }),
  });
}

/** Student: get all saved answers for resuming */
export async function getSavedAnswers(id) {
  return apiRequest(`/api/org/assessments/${id}/answers`);
}

/** Student: autosave a code draft */
export async function autosaveCode(id, questionId, language, code) {
  return apiRequest(`/api/org/assessments/${id}/autosave-code`, {
    method: "POST",
    body: JSON.stringify({ questionId, language, code }),
  });
}

/** Student: get saved code draft */
export async function getSavedCode(id, questionId, language) {
  const params = language ? `?language=${encodeURIComponent(language)}` : "";
  return apiRequest(`/api/org/assessments/${id}/saved-code/${questionId}${params}`);
}

/** Student: run code against visible test cases only */
export async function runCode(id, questionId, code, language) {
  return apiRequest(`/api/org/assessments/${id}/run-code`, {
    method: "POST",
    body: JSON.stringify({ questionId, code, language }),
  });
}

/** Student: submit code for scoring (all test cases incl. hidden) */
export async function submitCode(id, questionId, code, language) {
  return apiRequest(`/api/org/assessments/${id}/submit-code`, {
    method: "POST",
    body: JSON.stringify({ questionId, code, language }),
  });
}

/** Student: heartbeat — update remaining time */
export async function sendHeartbeat(id, remainingTime) {
  return apiRequest(`/api/org/assessments/${id}/heartbeat`, {
    method: "POST",
    body: JSON.stringify({ remainingTime }),
  });
}

/** Student: heartbeat — get remaining time for resume */
export async function getHeartbeat(id) {
  return apiRequest(`/api/org/assessments/${id}/heartbeat`);
}

/** Student: log a proctoring warning */
export async function logWarning(id, type, message) {
  return apiRequest(`/api/org/assessments/${id}/warning`, {
    method: "POST",
    body: JSON.stringify({ type, message }),
  });
}

/** Student: final assessment submission (irreversible) */
export async function submitAssessment(id) {
  return apiRequest(`/api/org/assessments/${id}/submit`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

// ── Assessment Section CRUD ──

/** Add a section to an assessment */
export async function addAssessmentSection(assessmentId, payload) {
  return apiRequest(`/api/org/assessments/${assessmentId}/sections`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Update a section */
export async function updateAssessmentSection(assessmentId, sectionId, payload) {
  return apiRequest(`/api/org/assessments/${assessmentId}/sections/${sectionId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

/** Delete a section */
export async function deleteAssessmentSection(assessmentId, sectionId) {
  return apiRequest(`/api/org/assessments/${assessmentId}/sections/${sectionId}`, {
    method: "DELETE",
  });
}

// ── Assessment Question Management ──

/** Add questions to a section */
export async function addSectionQuestions(assessmentId, sectionId, questions) {
  return apiRequest(`/api/org/assessments/${assessmentId}/sections/${sectionId}/questions`, {
    method: "POST",
    body: JSON.stringify({ questions }),
  });
}

/** Update a question in a section */
export async function updateSectionQuestion(assessmentId, sectionId, questionId, payload) {
  return apiRequest(`/api/org/assessments/${assessmentId}/sections/${sectionId}/questions/${questionId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

/** Remove a question from a section */
export async function removeSectionQuestion(assessmentId, sectionId, questionId) {
  return apiRequest(`/api/org/assessments/${assessmentId}/sections/${sectionId}/questions/${questionId}`, {
    method: "DELETE",
  });
}

// ── Assessment Invitee Management ──

/** Add invitees to an assessment (by email or userId) */
export async function addAssessmentInvitees(assessmentId, invitees) {
  return apiRequest(`/api/org/assessments/${assessmentId}/invite`, {
    method: "POST",
    body: JSON.stringify({ invitees }),
  });
}

/** List invitees for an assessment */
export async function getAssessmentInvitees(assessmentId) {
  return apiRequest(`/api/org/assessments/${assessmentId}/invite`);
}

/** Remove an invitee from an assessment */
export async function removeAssessmentInvitee(assessmentId, inviteeId) {
  return apiRequest(`/api/org/assessments/${assessmentId}/invite/${inviteeId}`, {
    method: "DELETE",
  });
}

// ── Assessment Class Assignment ──
// NOTE: Backend does not have /assessments/:id/assign-classes routes.
// We use the existing /classes/:classId/assessments routes instead.

/** Assign classes to an assessment — calls class-side endpoint for each class */
export async function assignAssessmentClasses(assessmentId, classIds) {
  const results = await Promise.all(
    classIds.map(classId =>
      apiRequest(`/api/org/classes/${classId}/assessments`, {
        method: "POST",
        body: JSON.stringify({ assessmentIds: [assessmentId] }),
      })
    )
  );
  // Return ok if all succeeded
  const allOk = results.every(r => r.ok);
  return { ok: allOk, status: allOk ? 200 : 400, data: allOk ? { message: "Classes assigned" } : { message: "Some assignments failed" } };
}

/** Get classes assigned to an assessment — fetches all classes then checks each */
export async function getAssessmentClasses(assessmentId) {
  try {
    const allRes = await apiRequest("/api/org/classes");
    if (!allRes.ok) return allRes;
    const allClasses = allRes.data?.classes || allRes.data?.data || (Array.isArray(allRes.data) ? allRes.data : []);

    // For each class, check if this assessment is assigned
    const checks = await Promise.all(
      allClasses.map(async (cls) => {
        const clsId = cls.id || cls._id;
        const res = await apiRequest(`/api/org/classes/${clsId}/assessments`);
        if (res.ok) {
          const assessments = res.data?.assessments || res.data?.data || (Array.isArray(res.data) ? res.data : []);
          const isAssigned = assessments.some(a => (a.id || a.assessment_id || a._id) === assessmentId);
          return isAssigned ? cls : null;
        }
        return null;
      })
    );
    const assignedClasses = checks.filter(Boolean);
    return { ok: true, status: 200, data: { classes: assignedClasses } };
  } catch {
    return { ok: false, status: 500, data: { message: "Failed to fetch assigned classes" } };
  }
}

/** Unassign a class from an assessment — uses class-side endpoint */
export async function unassignAssessmentClass(assessmentId, classId) {
  return apiRequest(`/api/org/classes/${classId}/assessments/${assessmentId}`, {
    method: "DELETE",
  });
}

// ── Org Class Students ──

/** Fetch students in a class (org-scoped) */
export async function getOrgClassStudents(classId) {
  return apiRequest(`/api/org/classes/${classId}/students`);
}

// ── Global Platform Assessment APIs ──

/** Global: list all assessments (admin view) */
export async function getGlobalAssessments({ status, search, page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page, limit });
  if (status) params.set("status", status);
  if (search) params.set("search", search);
  return apiRequest(`/api/assessments?${params}`);
}

/** Global: get my assessments (developer/student view) */
export async function getGlobalMyAssessments({ status, search, page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page, limit });
  if (status) params.set("status", status);
  if (search) params.set("search", search);
  return apiRequest(`/api/assessments/my?${params}`);
}

/** Global: get a single assessment by ID */
export async function getGlobalAssessmentById(id) {
  return apiRequest(`/api/assessments/${id}`);
}

/** Global: start an assessment (POST /api/assessments/:id/start) */
export async function startGlobalAssessment(id) {
  return apiRequest(`/api/assessments/${id}/start`, { method: "POST" });
}

/** Global: take an assessment — get shuffled questions (GET /api/assessments/:id/take) */
export async function takeGlobalAssessment(id) {
  return apiRequest(`/api/assessments/${id}/take`);
}

/** Global: save an MCQ answer (POST /api/assessments/:id/answer) */
export async function saveGlobalAnswer(id, questionId, selectedOptions) {
  return apiRequest(`/api/assessments/${id}/answer`, {
    method: "POST",
    body: JSON.stringify({ questionId, answer: selectedOptions }),
  });
}

/** Global: get all saved answers for resume (GET /api/assessments/:id/answers) */
export async function getGlobalSavedAnswers(id) {
  return apiRequest(`/api/assessments/${id}/answers`);
}

/** Global: heartbeat keep-alive — sends remaining time (POST /api/assessments/:id/heartbeat) */
export async function sendGlobalHeartbeat(id, remainingTime) {
  return apiRequest(`/api/assessments/${id}/heartbeat`, {
    method: "POST",
    body: JSON.stringify({ remainingTime }),
  });
}

/** Global: get remaining time for resume (GET /api/assessments/:id/heartbeat) */
export async function getGlobalHeartbeat(id) {
  return apiRequest(`/api/assessments/${id}/heartbeat`);
}

/** Global: final submission / auto-grading (POST /api/assessments/:id/submit) */
export async function submitGlobalAssessment(id) {
  return apiRequest(`/api/assessments/${id}/submit`, { method: "POST", body: JSON.stringify({}) });
}

// ── Question Bank APIs ──

/** List questions (with optional filters) */
export async function getQuestions({ type, difficulty, subjectId, topic, search, page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page, limit });
  if (type) params.set("type", type);
  if (difficulty) params.set("difficulty", difficulty);
  if (subjectId) params.set("subjectId", subjectId);
  if (topic) params.set("topic", topic);
  if (search) params.set("search", search);
  return apiRequest(`/api/org/questions?${params}`);
}

/** Get a single question by ID */
export async function getQuestionById(id) {
  return apiRequest(`/api/org/questions/${id}`);
}

/** Create a new question (MCQ only — other types return 403) */
export async function createQuestion(payload) {
  return apiRequest("/api/org/questions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Update an existing question (MCQ only) */
export async function updateQuestion(id, payload) {
  return apiRequest(`/api/org/questions/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

/** Delete a question — Super Admin only, soft-delete (sets is_active=false) */
export async function deleteQuestion(id) {
  return apiRequest(`/api/org/questions/${id}`, { method: "DELETE" });
}

/** Bulk upload MCQs — JSON body */
export async function bulkUploadQuestions(questions) {
  return apiRequest("/api/org/questions/bulk-upload", {
    method: "POST",
    body: JSON.stringify({ questions }),
  });
}

/** Bulk upload MCQs — file upload */
export async function bulkUploadQuestionsFile(file, subjectId) {
  const formData = new FormData();
  formData.append("file", file);
  if (subjectId) formData.append("subject_id", subjectId);
  const config = {
    method: "POST",
    body: formData,
    headers: {},
  };
  if (typeof window !== "undefined") {
    const token = getToken();
    if (token) config.headers["Authorization"] = `Bearer ${token}`;
    const orgId = resolveOrgId();
    if (orgId) config.headers["X-Org-Id"] = orgId;
    const slug = resolveOrgSlug();
    if (slug) config.headers["x-org-slug"] = slug;
  }
  const res = await fetch(`${BASE_URL}/api/org/questions/bulk-upload`, config);
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

/** Download sample JSON for bulk upload */
export function getQuestionBulkUploadSampleURL() {
  return `${BASE_URL}/api/org/questions/bulk-upload/sample`;
}

// ── Batch Management ──

/** List question batches */
export async function getBatches({ page = 1, limit = 20, all = false } = {}) {
  const params = new URLSearchParams({ page, limit });
  if (all) params.set("all", "true");
  return apiRequest(`/api/org/questions/batches?${params}`);
}

/** Get batch detail with its questions */
export async function getBatchById(batchId) {
  return apiRequest(`/api/org/questions/batches/${batchId}`);
}

/** Delete a batch (soft-delete, deactivates its questions) */
export async function deleteBatch(batchId) {
  return apiRequest(`/api/org/questions/batches/${batchId}`, {
    method: "DELETE",
  });
}

export { BASE_URL };
