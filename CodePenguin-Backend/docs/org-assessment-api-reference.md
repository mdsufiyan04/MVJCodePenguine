# Org Assessment CRUD & Batch Upload — API Reference

> **Base URL:** `/api/org/assessments` (assessments) · `/api/org/questions` (questions/batches)
>
> **Auth:** Bearer token required. Must be on org subdomain.
>
> **Roles:** `super_admin` > `admin` > `faculty` > `student` / `candidate`
>
> **Timestamps:** Stored as-is (IST). Send `"2026-03-04T14:30:00"` — no conversion.
>
> **Convention:** All payloads and responses use **snake_case** (matches database).
>
> **Response envelope:** All responses use `{ "success": true, "data": { ... } }`. Errors use `{ "success": false, "error": "..." }`.

---

## 1. Create Assessment

**POST** `/api/org/assessments`

**Roles:** `super_admin`, `admin`, `faculty`

```json
{
  "title": "Data Structures Mid-Term",
  "description": "Covers arrays, linked lists, trees",
  "subject_id": "uuid",
  "start_time": "2026-03-10T10:00:00",
  "end_time": "2026-03-10T12:00:00",
  "duration_minutes": 60,
  "allow_back_and_forth": true,
  "shuffle_questions": true,
  "shuffle_options": true,
  "is_open_to_all": false,
  "enable_screen_recording": false,
  "enable_video_recording": false,
  "enable_audio_recording": false,
  "negative_marking_enabled": true,
  "default_negative_type": "fixed",
  "default_negative_value": 0.25,
  "status": "scheduled",

  "sections": [
    {
      "title": "Section A - MCQ",
      "description": "Answer all questions",
      "display_order": 0,
      "section_time_limit": 30,
      "negative_marking_enabled": true
    },
    {
      "title": "Section B - Coding",
      "description": "Solve any 2 out of 3",
      "display_order": 1,
      "section_time_limit": 30,
      "negative_marking_enabled": false
    }
  ],

  "questions": [
    {
      "selection_mode": "CUSTOM",
      "section_ref": "Section A - MCQ",
      "custom_questions": [
        { "question_id": "q-uuid-1", "marks": 1 },
        { "question_id": "q-uuid-2", "marks": 1 },
        { "question_id": "q-uuid-3", "marks": 2 }
      ]
    },
    {
      "selection_mode": "RANDOM",
      "section_ref": "Section A - MCQ",
      "question_type": "mcq",
      "subject_id": "subject-uuid",
      "difficulty_level": "medium",
      "number_of_questions": 10,
      "marks": 1
    },
    {
      "selection_mode": "BATCH",
      "section_ref": "Section A - MCQ",
      "batch_id": "batch-uuid",
      "marks": 1
    }
  ],

  "invitees": [
    { "user_id": "user-uuid-1", "email": "alice@mvjce.edu.in", "full_name": "Alice" },
    { "user_id": "user-uuid-2", "email": "bob@mvjce.edu.in", "full_name": "Bob" }
  ],

  "class_ids": ["class-uuid-1", "class-uuid-2"]
}
```

### Question Selection Modes

| Mode | When to use | Key fields |
|---|---|---|
| `CUSTOM` | Hand-pick from question bank | `custom_questions: [{ question_id, marks }]` |
| `RANDOM` | Auto-pick by filters | `question_type`, `subject_id`, `difficulty_level`, `number_of_questions`, `marks` |
| `BATCH` | Add all questions from an uploaded batch | `batch_id`, `marks` |

> **BATCH + questions_per_student:** These work together. Upload 100 questions via batch, add them all with `selection_mode: BATCH`, set `questions_per_student: 50` — each student gets a different random 50.

> **Mixed difficulties:** Send one RANDOM group per difficulty (e.g., 5 easy + 5 medium + 5 hard = 3 entries).

### Status Logic

| `status` sent | `start_time` | Result |
|---|---|---|
| `"draft"` | any | `draft` |
| `"scheduled"` | future | `scheduled` |
| `"scheduled"` | already passed | `active` (auto-activated) |
| not sent | — | `draft` (default) |

### Field Requirements

| Field | Required | Default |
|---|---|---|
| `title` | ✅ | — |
| `sections` | ✅ (at least 1) | — |
| `questions` | ❌ | `[]` |
| `invitees` | ❌ | `[]` |
| `class_ids` | ❌ | `[]` |
| `duration_minutes` | ❌ | `null` |
| `is_open_to_all` | ❌ | `false` |
| `status` | ❌ | `"draft"` |
| `questions_per_student` | ❌ | `null` (all questions) |

> **`questions_per_student`**: Set to e.g. `50` to give each student a random subset of 50 questions from the pool. Must be < total pool size. Each student gets a deterministic subset (same questions on resume). `null` = all questions.

**Response 201:**

```json
{
  "success": true,
  "data": {
    "message": "Assessment created",
    "assessment": {
      "id": "019...",
      "title": "Data Structures Mid-Term",
      "status": "scheduled",
      "question_count": 18,
      "section_count": 2,
      "invitee_count": 2,
      "start_time": "2026-03-10T10:00:00",
      "end_time": "2026-03-10T12:00:00",
      "duration_minutes": 60
    }
  }
}
```

---

## 2. List Assessments

**GET** `/api/org/assessments`

**Roles:** `super_admin`, `admin`, `faculty`

| Query Param | Type | Default | Example |
|---|---|---|---|
| `status` | string | all | `?status=draft` |
| `search` | string | — | `?search=midterm` |
| `page` | int | 1 | `?page=2` |
| `limit` | int | 20 | `?limit=10` |

**Response 200:**

```json
{
  "success": true,
  "data": {
    "assessments": [
      {
        "id": "uuid",
        "title": "...",
        "status": "scheduled",
        "start_time": "2026-03-10T10:00:00",
        "duration_minutes": 60,
        "is_open_to_all": false,
        "created_at": "2026-03-08T18:00:00"
      }
    ],
    "pagination": { "page": 1, "limit": 20, "total": 42, "total_pages": 3 }
  }
}
```

---

## 3. Get Assessment by ID

**GET** `/api/org/assessments/:id`

**Roles:** `super_admin`, `admin`, `faculty`

**Response 200:**

```json
{
  "success": true,
  "data": {
    "assessment": {
      "id": "uuid",
      "title": "Data Structures Mid-Term",
      "description": "...",
      "status": "scheduled",
      "start_time": "2026-03-10T10:00:00",
      "end_time": "2026-03-10T12:00:00",
      "duration_minutes": 60,
      "shuffle_questions": true,
      "is_open_to_all": false,
      "negative_marking_enabled": true,
      "questions_per_student": 50,
      "sections": [
        { "id": "uuid", "title": "Section A - MCQ", "display_order": 0, "section_time_limit": 30 }
      ],
      "questions": [
        { "id": "uuid", "question_id": "uuid", "title": "...", "type": "mcq", "marks": 1, "display_order": 0 }
      ],
      "invitees": [
        { "user_id": "uuid", "email": "alice@mvjce.edu.in", "status": "invited" }
      ]
    }
  }
}
```

---

## 4. Update Assessment

**PUT** `/api/org/assessments/:id`

**Roles:** `super_admin`, `admin`, `faculty`

Send **only fields you want to change** (partial update):

```json
{
  "title": "Updated: DS Mid-Term v2",
  "start_time": "2026-03-11T10:00:00",
  "duration_minutes": 90,
  "is_open_to_all": true,
  "negative_marking_enabled": false
}
```

### All Updatable Fields

| Field | Type |
|---|---|
| `title` | string |
| `description` | string |
| `subject_id` | UUID |
| `start_time` | timestamp |
| `end_time` | timestamp |
| `duration_minutes` | number |
| `allow_back_and_forth` | boolean |
| `shuffle_questions` | boolean |
| `shuffle_options` | boolean |
| `is_open_to_all` | boolean |
| `enable_screen_recording` | boolean |
| `enable_video_recording` | boolean |
| `enable_audio_recording` | boolean |
| `negative_marking_enabled` | boolean |
| `default_negative_type` | string (`"none"`, `"fixed"`, `"percentage"`) |
| `default_negative_value` | number |
| `questions_per_student` | int or `null` (must be < pool size) |
| `status` | string — see note below |

> **`status` via PUT:** Only `draft` → `scheduled` transitions are allowed via PUT (for convenience). For all other lifecycle transitions (`publish`, `archive`, `restore`), use the dedicated PATCH endpoints in Section 6. Setting `status` to `active` or `closed` via PUT is **not recommended** — use lifecycle endpoints instead.

**Response 200:**

```json
{ "success": true, "data": { "message": "Assessment updated", "assessment": { "id": "uuid", "title": "Updated: DS Mid-Term v2" } } }
```

---

## 5. Delete Assessment (Soft)

**DELETE** `/api/org/assessments/:id`

**Role:** `super_admin` only

No body. Sets `is_active = false`, `status = 'archived'`.

**Response 200:**

```json
{ "success": true, "data": { "message": "Assessment deleted", "assessment": { "id": "uuid", "title": "...", "status": "archived" } } }
```

---

## 6. Status Lifecycle

All **PATCH** — no body, just the assessment ID.

| Action | Endpoint | Roles | Effect |
|---|---|---|---|
| Publish | `PATCH /:id/publish` | admin, faculty | `draft` → `scheduled` (future) or `active` (past start) |
| Archive | `PATCH /:id/archive` | admin | any → `archived` |
| Restore | `PATCH /:id/restore` | admin | `archived` → `draft` + `is_active = true` |

```
draft ──► publish ──► scheduled ──► active (auto, when start_time passes)
                  └──► active (if start_time already passed)
active ──► archive ──► archived ──► restore ──► draft
```

---

## 7. Section CRUD

| Method | Endpoint | Roles | Body |
|---|---|---|---|
| POST | `/:id/sections` | admin, faculty | `{ "title": "Section 1", "description": "...", "display_order": 0, "section_time_limit": 30 }` |
| GET | `/:id/sections` | admin, faculty | — |
| PUT | `/:id/sections/:section_id` | admin, faculty | `{ "title": "Updated", "section_time_limit": 45 }` |
| DELETE | `/:id/sections/:section_id` | super_admin | — |

---

## 8. Question CRUD (Post-Creation)

### Add Questions

**POST** `/:id/questions` — Roles: `super_admin`, `admin`, `faculty`

```json
{
  "questions": [
    {
      "question_id": "uuid",
      "section_id": "uuid",
      "display_order": 0,
      "marks": 5,
      "negative_marking_enabled": true,
      "negative_marking_type": "fixed",
      "negative_value": 1,
      "partial_marking": false
    }
  ]
}
```

Duplicate `question_id` entries are silently skipped.

### List Questions

**GET** `/:id/questions` — Roles: `admin`, `faculty`

**Response 200:**

```json
{
  "success": true,
  "data": {
    "questions": [
      {
        "id": "aq-uuid",
        "question_id": "q-uuid",
        "title": "What is O(log n)?",
        "type": "mcq",
        "difficulty": "easy",
        "section_id": "uuid",
        "display_order": 0,
        "marks": 1,
        "negative_marking_enabled": true,
        "negative_value": 0.25,
        "batch_id": "batch-uuid | null",
        "source": "batch"
      }
    ]
  }
}
```

> **`source` values:** `"batch"` (added via BATCH mode), `"custom"` (hand-picked), `"random"` (auto-selected by filters). `batch_id` is populated only for batch-sourced questions.

### Update Question Config

**PUT** `/:id/questions/:question_id` — Roles: `admin`, `faculty`

```json
{ "marks": 10, "negative_marking_enabled": true, "negative_value": 2 }
```

### Remove Question

**DELETE** `/:id/questions/:question_id` — Role: `super_admin`

---

## 9. Invitee CRUD

### Add Invitees

**POST** `/:id/invite` — Roles: `super_admin`, `admin`, `faculty`

```json
{
  "invitees": [
    { "user_id": "uuid", "email": "alice@mvjce.edu.in", "full_name": "Alice" },
    { "user_id": "uuid", "email": "bob@mvjce.edu.in", "full_name": "Bob" }
  ]
}
```

**Response 201:**

```json
{ "success": true, "data": { "message": "2 invitee(s) added", "invitees": [...] } }
```

### List Invitees

**GET** `/:id/invitees` — Roles: `admin`, `faculty`

**Response 200:**

```json
{
  "success": true,
  "data": {
    "invitees": [
      {
        "user_id": "uuid",
        "email": "alice@mvjce.edu.in",
        "full_name": "Alice",
        "status": "invited",
        "started_at": null,
        "submitted_at": null
      }
    ]
  }
}
```

### Remove Invitee

**DELETE** `/:id/invitees` — Roles: `super_admin`, `admin`

```json
{ "user_id": "uuid" }
```

or

```json
{ "email": "alice@mvjce.edu.in" }
```

> **Precedence:** If both `user_id` and `email` are sent, `user_id` takes priority. The email is ignored.

---

## 10. Question Batch Upload (CSV)

### Upload

**POST** `/api/org/questions/bulk-upload`

**Roles:** `super_admin`, `admin`, `faculty`

**Content-Type:** `multipart/form-data`

| Field | Type | Required | Notes |
|---|---|---|---|
| `file` | .csv file | Yes | Max 5MB, max 500 questions per upload |
| `subject_id` | UUID (text field) | No | Apply to all rows (overrides CSV `subject` column) |

### CSV Format

```csv
title,option_a,option_b,option_c,option_d,correct_answer,difficulty,subject,topic,marks,negative_marks,explanation
"What is O(log n)?","Linear","Logarithmic","Quadratic","Constant","B","easy","Computer Science","Algorithms",1,0,"Binary search complexity"
"FIFO structure?","Stack","Queue","Tree","Graph","B","easy","Computer Science","Data Structures",1,0,""
```

| Column | Required | Values |
|---|---|---|
| `title` | ✅ | Question text |
| `option_a` through `option_d` | ✅ | Option text |
| `correct_answer` | ✅ | `A`, `B`, `C`, `D` (or comma-separated: `A,C`) |
| `difficulty` | ✅ | `easy`, `medium`, `hard` |
| `subject` | ❌ | Display name → auto-resolved to ID |
| `topic` | ❌ | Topic tag |
| `marks` | ❌ | Default: `1` |
| `negative_marks` | ❌ | Default: `0` |
| `explanation` | ❌ | Shown after answering |

> **Multi-select support:** `correct_answer` supports comma-separated values (e.g. `A,C`). This creates a multi-select MCQ with `allow_multiple_correct_answers = true`. **Scoring:** student must select **all** correct options to get full marks. Partial answers score 0 unless `partial_marking` is enabled on the assessment question.

**Download sample:** `GET /api/org/questions/bulk-upload/sample`

### Validation Rules

- Missing required columns → **400** with list of missing columns
- Empty `title` → row skipped with error
- Invalid `correct_answer` (not A/B/C/D) → row skipped with error
- Invalid `difficulty` → row skipped with error
- Duplicate `title` (same org) → row silently skipped
- Empty options → row skipped with error

### Response 200

```json
{
  "success": true,
  "data": {
    "batch_id": "019...",
    "message": "Bulk upload complete: 48 succeeded, 2 failed",
    "summary": { "total": 50, "success": 48, "failed": 2 },
    "results": [
      { "row": 1, "status": "success", "question_id": "019...", "title": "What is O(log n)?" },
      { "row": 3, "status": "failed", "title": "Bad question", "error": "Invalid correct_answer" }
    ]
  }
}
```

---

## 11. Batch Management

> **Batch visibility:** Faculty see only their own batches. Admin/super_admin can pass `?all=true` to see all.

> **Batch preview for assessment building:** Use `GET /batches/:id` to preview a batch's questions before using `selection_mode: BATCH` in assessment creation.

### List Batches

**GET** `/api/org/questions/batches?page=1&limit=20`

**Roles:** `super_admin`, `admin`, `faculty`

```json
{
  "success": true,
  "data": {
    "batches": [
      {
        "id": "019...",
        "uploaded_by": "user-uuid",
        "file_name": "ds_questions.csv",
        "total_count": 50,
        "success_count": 48,
        "skipped_count": 0,
        "error_count": 2,
        "status": "completed",
        "created_at": "2026-03-08T18:00:00"
      }
    ],
    "pagination": { "page": 1, "limit": 20, "total": 5, "total_pages": 1 }
  }
}
```

### Get Batch Detail

**GET** `/api/org/questions/batches/:id`

**Roles:** `super_admin`, `admin`, `faculty`

```json
{
  "success": true,
  "data": {
    "batch": {
      "id": "019...",
      "file_name": "ds_questions.csv",
      "total_count": 50,
      "success_count": 48,
      "errors": [{ "row": 3, "message": "Invalid correct_answer" }]
    },
    "questions": [
      { "id": "019...", "title": "What is O(log n)?", "difficulty": "easy", "subject_name": "Computer Science", "is_active": true }
    ]
  }
}
```

### Delete Batch (Soft)

**DELETE** `/api/org/questions/batches/:id`

**Role:** `super_admin`, `admin`, or **batch owner** (faculty who uploaded it)

Soft deletes batch + deactivates all its questions. The 409 safety check applies regardless of role — even admins cannot delete batches with questions in live assessments.

> [!CAUTION]
> **Blocked if questions are in live assessments.** If any batch questions are part of an `active` or `scheduled` assessment, delete returns **409 Conflict** with the list of affected assessments. Archive or remove those assessments first.

**Response 200:**

```json
{
  "success": true,
  "data": {
    "message": "Batch deleted",
    "batch": { "id": "019...", "file_name": "ds_questions.csv" },
    "questions_deactivated": 48
  }
}
```

**Response 409 (Conflict):**

```json
{
  "success": false,
  "error": "Cannot delete batch: questions are used in live assessments: \"DS Mid-Term\" (active)",
  "assessments": [{ "id": "uuid", "title": "DS Mid-Term", "status": "active" }]
}
```

---

## Error Responses

| Status | When |
|---|---|
| `400` | Invalid UUID, missing required fields, bad CSV format |
| `401` | Missing or invalid Bearer token |
| `403` | Role doesn't have permission |
| `404` | Assessment/batch/question not found |
| `500` | Internal server error |

```json
{ "success": false, "error": "CSV file is required (field: 'file')" }
```
