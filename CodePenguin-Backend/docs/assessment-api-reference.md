# Assessment & Question Management — API Reference

> **Timezone:** All timestamps stored as-is (IST). No conversion. Send `"2026-03-04T14:30:00"` and it stays exactly that.
>
> **Auth:** Bearer token required on all endpoints.
>
> **Scopes:** Org (`/api/org/...`) uses `req.orgPool`. Global (`/api/...`) uses `globalPool`.
>
> **Org Roles:** `super_admin` > `admin` > `faculty` > `student` / `candidate` (with customizable RBAC permissions per org)
>
> **Global Roles:** `user` + `platform_admin` only (no RBAC — platform_admin has full access, users have read-only)
>
> **Response Envelope:** New endpoints use `{ success, data, error }`. Legacy endpoints use `{ message, ... }`.

---

## Table of Contents

1. [Create Assessment](#1-create-assessment)
2. [List Assessments](#2-list-assessments)
3. [Get Assessment by ID](#3-get-assessment-by-id)
4. [Update Assessment](#4-update-assessment)
5. [Delete Assessment](#5-delete-assessment-soft-delete)
6. [Status Lifecycle](#6-status-lifecycle)
7. [Section Management](#7-section-management)
8. [Question Management (Post-Creation)](#8-question-management-post-creation)
9. [Invitee Management](#9-invitee-management)
10. [Student Endpoints](#10-student-endpoints)
11. [Assessment Taking](#11-assessment-taking-student-lifecycle)
12. [Question Batch Upload](#12-question-batch-upload)
13. [Batch Management](#13-batch-management)
14. [RBAC / Permissions](#14-rbac--permissions)

---

## 1. Create Assessment

| Scope | Method | Endpoint | Roles |
|---|---|---|---|
| Org | POST | `/api/org/assessments` | super_admin, admin, faculty |
| Global | POST | `/api/assessments` | platform_admin |

**Body:**

```json
{
  "title": "Mock Test 2",
  "description": "optional",
  "subjectId": "uuid (optional)",
  "startDate": "2026-03-04T14:30:00",
  "endDate": "2026-03-05T14:30:00",
  "durationMinutes": 30,
  "allowBackAndForth": true,
  "shuffleQuestions": true,
  "shuffleOptions": true,
  "isOpenToAll": true,
  "enableScreenRecording": false,
  "enableVideoRecording": false,
  "enableAudioRecording": false,
  "negativeMarkingEnabled": false,
  "defaultNegativeMarkingType": "none",
  "defaultNegativeValue": 0,
  "status": "scheduled",

  "sections": [
    {
      "title": "Section 1",
      "description": "Answer all",
      "displayOrder": 0,
      "sectionTimeLimit": 30,
      "negativeMarkingEnabled": false
    }
  ],

  "questions": [],

  "invitees": [
    { "userId": "user-uuid", "email": "student@org.com", "fullName": "John" }
  ],

  "classIds": ["class-uuid-1"]
}
```

### `questions` array — 3 modes

#### CUSTOM — Pick specific questions

```json
{
  "selectionMode": "CUSTOM",
  "sectionRef": "Section 1",
  "customQuestions": [
    { "questionId": "uuid", "marks": 1 },
    { "questionId": "uuid", "marks": 2 }
  ]
}
```

#### RANDOM — Pick from bank by filters

```json
{
  "selectionMode": "RANDOM",
  "sectionRef": "Section 1",
  "questionType": "mcq",
  "subjectId": "uuid",
  "difficultyLevel": "easy",
  "numberOfQuestions": 5,
  "marks": 1
}
```

> For mixed difficulties, send **one group per difficulty** (3 groups for easy + medium + hard).

#### INLINE — Create new questions on the fly

```json
{
  "selectionMode": "INLINE",
  "sectionRef": "Section 1",
  "inlineQuestions": [
    {
      "title": "What is 2+2?",
      "description": "Basic math",
      "difficulty": "easy",
      "marks": 1,
      "options": [
        { "text": "3", "isCorrect": false },
        { "text": "4", "isCorrect": true }
      ]
    }
  ]
}
```

### Status auto-activation

| `status` sent | `startDate` | Stored as |
|---|---|---|
| `"draft"` | any | `draft` |
| `"scheduled"` | future | `scheduled` |
| `"scheduled"` | past | `active` (auto-activated) |
| not sent | any | `draft` (default) |

### Org vs Global differences

| Field | Org | Global |
|---|---|---|
| `invitees` | Required | Optional |
| `sections` | Required | Optional |
| `classIds` | Supported | Ignored |

**Response 201:**

```json
{
  "message": "Assessment created",
  "assessment": { "id": "uuid", "title": "...", "status": "scheduled", "questionCount": 10 }
}
```

---

## 2. List Assessments

| Scope | Method | Endpoint | Roles |
|---|---|---|---|
| Org | GET | `/api/org/assessments` | super_admin, admin, faculty |
| Global | GET | `/api/assessments` | platform_admin |

Query params: `status`, `search`, `page`, `limit`

**Response 200:**

```json
{
  "assessments": [ ... ],
  "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}
```

---

## 3. Get Assessment by ID

| Scope | Method | Endpoint | Roles |
|---|---|---|---|
| Org | GET | `/api/org/assessments/:id` | super_admin, admin, faculty |
| Global | GET | `/api/assessments/:id` | platform_admin |

**Response 200:**

```json
{ "assessment": { "id": "uuid", "title": "...", "sections": [...], "questions": [...] } }
```

---

## 4. Update Assessment

| Scope | Method | Endpoint | Roles |
|---|---|---|---|
| Org | PUT | `/api/org/assessments/:id` | super_admin, admin, faculty |
| Global | PUT | `/api/assessments/:id` | platform_admin |

Send **only the fields you want to change** (partial update). Accepts both camelCase and snake_case:

```json
{
  "title": "Updated Title",
  "startDate": "2026-03-05T10:00:00",
  "endDate": "2026-03-06T10:00:00",
  "durationMinutes": 60,
  "isOpenToAll": true,
  "status": "active"
}
```

**All updatable fields:**

| camelCase | snake_case | Type |
|---|---|---|
| `title` | `title` | string |
| `description` | `description` | string |
| `subjectId` | `subject_id` | UUID |
| `startDate` / `startTime` | `start_time` | timestamp |
| `endDate` / `endTime` | `end_time` | timestamp |
| `durationMinutes` / `timeLimit` | `duration_minutes` | number |
| `allowBackAndForth` | `allow_back_and_forth` | boolean |
| `shuffleQuestions` | `shuffle_questions` | boolean |
| `shuffleOptions` | `shuffle_options` | boolean |
| `isOpenToAll` | `is_open_to_all` | boolean |
| `enableScreenRecording` | `enable_screen_recording` | boolean |
| `enableVideoRecording` | `enable_video_recording` | boolean |
| `enableAudioRecording` | `enable_audio_recording` | boolean |
| `negativeMarkingEnabled` | `negative_marking_enabled` | boolean |
| `defaultNegativeMarkingType` | `default_negative_type` | string |
| `defaultNegativeValue` | `default_negative_value` | number |
| `status` | `status` | string |

**Response 200:**

```json
{ "message": "Assessment updated", "assessment": { ... } }
```

---

## 5. Delete Assessment (Soft Delete)

| Scope | Method | Endpoint | Role |
|---|---|---|---|
| Org | DELETE | `/api/org/assessments/:id` | super_admin |
| Global | DELETE | `/api/assessments/:id` | platform_admin |

No body. Sets `is_active = false`, `status = 'archived'`.

**Response 200:**

```json
{ "message": "Assessment deleted", "assessment": { "id": "uuid", "title": "...", "status": "archived" } }
```

---

## 6. Status Lifecycle

All are **PATCH** with no body — just the assessment ID.

| Action | Endpoint | Effect |
|---|---|---|
| Publish | `/:id/publish` | `draft` → `scheduled` (future start) or `active` (past start) |
| Archive | `/:id/archive` | any → `archived` |
| Restore | `/:id/restore` | `archived` → `draft` (also sets `is_active = true`) |

```
draft ──► publish ──► scheduled ──► active (when start_time passes)
                  ──► active (if start_time already passed)
active ──► archive ──► archived ──► restore ──► draft
```

---

## 7. Section Management

| Method | Endpoint | Body | Roles |
|---|---|---|---|
| POST | `/:id/sections` | `{ "title": "Section 1", "description": "...", "displayOrder": 0, "sectionTimeLimit": 30 }` | admin, faculty |
| GET | `/:id/sections` | — | admin, faculty |
| PUT | `/:id/sections/:sectionId` | `{ "title": "Updated", "sectionTimeLimit": 45 }` | admin, faculty |
| DELETE | `/:id/sections/:sectionId` | — | super_admin |

---

## 8. Question Management (Post-Creation)

### Add Questions

**POST** `/:id/questions` — Roles: `super_admin`, `admin`, `faculty`

```json
{
  "questions": [
    {
      "questionId": "uuid",
      "sectionId": "uuid (optional)",
      "displayOrder": 0,
      "marks": 5,
      "negativeMarkingEnabled": true,
      "negativeMarkingType": "fixed",
      "negativeValue": 1,
      "partialMarking": false
    }
  ]
}
```

Duplicates silently skipped.

### List Questions

**GET** `/:id/questions`

### Update Question Config

**PUT** `/:id/questions/:questionId`

```json
{ "marks": 10, "negativeMarkingEnabled": true, "negativeValue": 2 }
```

### Remove Question

**DELETE** `/:id/questions/:questionId` — Role: `super_admin`

---

## 9. Invitee Management

### Add Invitees

**POST** `/:id/invite` — Roles: `super_admin`, `admin`, `faculty`

```json
{
  "invitees": [
    { "userId": "uuid", "email": "student@org.com", "fullName": "John" }
  ]
}
```

### List Invitees

**GET** `/:id/invitees`

### Remove Invitee

**DELETE** `/:id/invitees`

```json
{ "userId": "uuid" }
```

or

```json
{ "email": "student@org.com" }
```

---

## 10. Student Endpoints

| Method | Endpoint | Role | Purpose |
|---|---|---|---|
| GET | `/my` | student | List assessments I'm invited to / open-to-all |
| POST | `/:id/start` | student | Generate shuffled question order, start timer |
| GET | `/:id/take` | student | Get questions (no correct answers) |

### Start Assessment

**POST** `/:id/start` — No body needed.

**Response 200:**

```json
{
  "message": "Assessment started",
  "questionOrder": ["q-uuid-3", "q-uuid-1", "q-uuid-5", "q-uuid-2"]
}
```

---

## 11. Assessment Taking (Student Lifecycle)

See `assessment_taking_api_reference.md` for full details.

| # | Method | Endpoint | Body | Purpose |
|---|---|---|---|---|
| 1 | POST | `/:id/answer` | `{questionId, answer}` | Save answer |
| 2 | GET | `/:id/answers` | — | Get saved answers (resume) |
| 3 | POST | `/:id/autosave-code` | `{questionId, language, code}` | Autosave code draft |
| 4 | GET | `/:id/saved-code/:questionId` | `?language=` | Get saved code |
| 5 | POST | `/:id/heartbeat` | `{remainingTime}` | Persist timer (seconds) |
| 6 | GET | `/:id/heartbeat` | — | Get remaining time |
| 7 | POST | `/:id/warning` | `{type, message}` | Log proctoring warning |
| 8 | GET | `/:id/warnings` | `?studentId=` | Get warnings (admin) |
| 9 | POST | `/:id/run-code` | `{questionId, code, language}` | Run visible test cases |
| 10 | POST | `/:id/submit-code` | `{questionId, code, language}` | Run all tests + score |
| 11 | POST | `/:id/submit` | — | Final submission (lock + grade) |

---

## 12. Question Batch Upload

### Upload CSV

**POST** `/api/org/questions/bulk-upload` — Roles: `super_admin`, `admin`, `faculty`

**Content-Type:** `multipart/form-data`

| Field | Type | Required | Notes |
|---|---|---|---|
| `file` | File (.csv) | Yes | Max 5MB, max 500 questions |
| `subjectId` | UUID | No | Apply to all questions (overrides CSV column) |

**CSV Columns:**

| Column | Required | Values |
|---|---|---|
| `title` | Yes | Question text |
| `option_a` | Yes | Option A text |
| `option_b` | Yes | Option B text |
| `option_c` | Yes | Option C text |
| `option_d` | Yes | Option D text |
| `correct_answer` | Yes | `A`, `B`, `C`, or `D` (or comma-separated for multiple) |
| `difficulty` | Yes | `easy`, `medium`, `hard` |
| `subject` | No | Display name of subject (resolved to ID) |
| `topic` | No | Topic tag |
| `marks` | No | Default: 1 |
| `negative_marks` | No | Default: 0 |
| `explanation` | No | Shown after answering |

**Download sample:** `GET /api/org/questions/bulk-upload/sample`

**Response 200:**

```json
{
  "success": true,
  "data": {
    "batchId": "uuid",
    "message": "Bulk upload complete: 48 succeeded, 2 failed",
    "summary": { "total": 50, "success": 48, "failed": 2 },
    "results": [
      { "row": 1, "status": "success", "questionId": "uuid", "title": "..." },
      { "row": 3, "status": "failed", "title": "...", "error": "Invalid difficulty" }
    ]
  }
}
```

---

## 13. Batch Management

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| GET | `/api/org/questions/batches` | admin, faculty | List all upload batches |
| GET | `/api/org/questions/batches/:id` | admin, faculty | Get batch + its questions |
| DELETE | `/api/org/questions/batches/:id` | super_admin | Soft delete batch + deactivate questions |

### List Batches

**GET** `/api/org/questions/batches?page=1&limit=20`

**Response 200:**

```json
{
  "success": true,
  "data": {
    "batches": [
      {
        "id": "uuid", "file_name": "questions.csv",
        "total_count": 50, "success_count": 48, "skipped_count": 0, "error_count": 2,
        "status": "completed", "created_at": "2026-03-08T18:00:00"
      }
    ],
    "pagination": { "page": 1, "limit": 20, "total": 5, "totalPages": 1 }
  }
}
```

### Get Batch Detail

**GET** `/api/org/questions/batches/:id`

**Response 200:**

```json
{
  "success": true,
  "data": {
    "batch": { "id": "uuid", "file_name": "...", "errors": [...] },
    "questions": [
      { "id": "uuid", "title": "...", "difficulty": "easy", "subject_name": "Computer Science" }
    ]
  }
}
```

### Delete Batch

**DELETE** `/api/org/questions/batches/:id`

Soft deletes batch record and deactivates all its questions.

**Response 200:**

```json
{
  "success": true,
  "data": { "message": "Batch deleted", "batch": { "id": "uuid", "file_name": "..." }, "questionsDeactivated": 48 }
}
```

---

## 14. RBAC / Permissions

### Role Hierarchy

```
super_admin (4) > admin (3) > faculty (2.5) > student (2) = candidate (2)
```

### Default Permission Grants

| Permission | super_admin | admin | faculty | student |
|---|---|---|---|---|
| `create_assessment` | ✅ | ✅ | ✅ | ❌ |
| `edit_assessment` | ✅ | ✅ | ✅ | ❌ |
| `delete_assessment` | ✅ | ❌ | ❌ | ❌ |
| `publish_assessment` | ✅ | ✅ | ✅ | ❌ |
| `view_assessment` | ✅ | ✅ | ✅ | ✅ |
| `create_question` | ✅ | ✅ | ✅ | ❌ |
| `edit_question` | ✅ | ✅ | ✅ | ❌ |
| `delete_question` | ✅ | ✅ | ❌ | ❌ |
| `view_question` | ✅ | ✅ | ✅ | ❌ |
| `manage_students` | ✅ | ✅ | ❌ | ❌ |
| `view_students` | ✅ | ✅ | ✅ | ❌ |
| `manage_faculty` | ✅ | ❌ | ❌ | ❌ |
| `view_faculty` | ✅ | ✅ | ❌ | ❌ |
| `view_own_results` | ✅ | ✅ | ✅ | ✅ |
| `view_all_results` | ✅ | ✅ | ✅ | ❌ |
| `export_results` | ✅ | ✅ | ✅ | ❌ |

### View Permissions

**GET** `/api/org/permissions` — Roles: `super_admin`, `admin`, `faculty`

**Response 200:**

```json
{
  "success": true,
  "data": {
    "permissions": [
      { "id": "uuid", "name": "create_assessment", "category": "assessments", "description": "..." }
    ],
    "rolePermissions": {
      "super_admin": [{ "permissionName": "create_assessment", "category": "assessments", "granted": true }],
      "faculty": [{ "permissionName": "create_assessment", "category": "assessments", "granted": true }]
    }
  }
}
```

### Update Permissions

**PUT** `/api/org/permissions` — Role: `super_admin` only

```json
{
  "updates": [
    { "role": "faculty", "permissionName": "delete_question", "granted": true },
    { "role": "student", "permissionName": "view_all_results", "granted": false }
  ]
}
```

**Response 200:**

```json
{
  "success": true,
  "data": {
    "message": "2 permission(s) updated",
    "applied": [
      { "role": "faculty", "permissionName": "delete_question", "granted": true }
    ]
  }
}
```
