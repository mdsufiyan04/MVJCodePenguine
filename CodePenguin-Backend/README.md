# 🐧 CodePenguin Backend

**Placement Portal Backend** — Node.js + Express + PostgreSQL (Neon)

Production-ready backend for a coding & placement preparation platform with OTP-based authentication, a full question bank, and real-time code execution via Judge0.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Schema](#database-schema)
- [Enums](#enums)
- [API Reference](#api-reference)
  - [Authentication](#1-authentication)
  - [Questions](#2-questions)
  - [Submissions](#3-submissions-code-execution)
- [Error Handling](#error-handling)

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js v22 |
| Framework | Express 5 |
| Database | PostgreSQL (Neon serverless) |
| Auth | JWT (jsonwebtoken) |
| Email | Nodemailer (Gmail SMTP) |
| Code Execution | Judge0 CE (Community Edition) |
| Scheduler | node-cron |

---

## Project Structure

```
CodePenguin-Backend/
├── config/
│   └── db.js                  # PostgreSQL pool
├── controllers/
│   ├── auth.controller.js     # OTP login flow
│   ├── question.controller.js # Question CRUD
│   └── submission.controller.js # Code submissions
├── middleware/
│   └── auth.middleware.js     # JWT verification
├── migrations/
│   ├── 001_init.sql           # students + otp_verification
│   ├── 002_questions.sql      # questions + question_metadata
│   └── 003_submissions.sql    # submissions + test_case_results
├── routes/
│   ├── auth.routes.js
│   ├── question.routes.js
│   └── submission.routes.js
├── services/
│   ├── otp.service.js         # OTP generation & validation
│   ├── email.service.js       # Email sending
│   ├── question.service.js    # Question business logic
│   ├── judge0.service.js      # Judge0 API client
│   └── submission.service.js  # Submission orchestration
├── server.js                  # App entry point
├── package.json
└── .env
```

---

## Getting Started

```bash
# 1. Clone & install
git clone https://github.com/GarvLakhina/CodePenguin-Backend.git
cd CodePenguin-Backend
npm install

# 2. Create .env (see Environment Variables below)

# 3. Run migrations
node -e "require('dotenv').config(); const fs=require('fs'); const {Pool}=require('pg'); const pool=new Pool({connectionString:process.env.DATABASE_URL}); pool.query(fs.readFileSync('migrations/001_init.sql','utf8')).then(()=>pool.query(fs.readFileSync('migrations/002_questions.sql','utf8'))).then(()=>pool.query(fs.readFileSync('migrations/003_submissions.sql','utf8'))).then(()=>{console.log('All migrations complete');pool.end()}).catch(e=>{console.error(e.message);pool.end()})"

# 4. Start
npm start        # production
npm run dev      # development (auto-restart)
```

---

## Environment Variables

```env
# Server
PORT=5000
NODE_ENV=development

# Database (Neon PostgreSQL)
DATABASE_URL=postgresql://user:pass@host/dbname?sslmode=verify-full

# Domain Restriction
RESTRICT_DOMAIN=true
ALLOWED_DOMAIN=mvjce.edu.in

# JWT
JWT_SECRET=your-secret-key
JWT_EXPIRY=1h

# Email (Gmail App Password)
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-password

# Judge0 (Code Execution)
JUDGE0_BASE_URL=https://ce.judge0.com
JUDGE0_API_KEY=
# JUDGE0_AUTH_HEADER=X-Auth-Token          # default
# JUDGE0_POLL_MAX_ATTEMPTS=30
# JUDGE0_POLL_INTERVAL_MS=1500
# JUDGE0_POLL_BACKOFF=1.2
# JUDGE0_RETRY_ATTEMPTS=3
# JUDGE0_RETRY_DELAY_MS=500
# JUDGE0_REQUEST_TIMEOUT_MS=10000
# JUDGE0_LANGUAGE_CACHE_TTL_MS=3600000     # 1 hour

# Request Limits
# MAX_REQUEST_BODY=5mb
```

---

## Database Schema

### `students`

| Column | Type | Notes |
|--------|------|-------|
| id | SERIAL PK | Auto-increment |
| email | VARCHAR(255) | Unique, required |
| name | VARCHAR(255) | |
| usn | VARCHAR(50) | University seat number |
| branch | VARCHAR(100) | |
| year | INT | |
| role | VARCHAR(50) | Default: `student` |
| created_at | TIMESTAMP | Default: `now()` |

### `questions`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | `gen_random_uuid()` |
| title | VARCHAR(255) | Required |
| description | TEXT | Required |
| type | `question_type` enum | Required |
| difficulty | `difficulty_level` enum | Required |
| subject | VARCHAR(100) | Required |
| topic | VARCHAR(100) | Optional |
| tags | TEXT[] | Default: `{}` |
| marks | INT | Default: `1` |
| time_limit | DECIMAL(5,2) | Seconds (for Judge0) |
| memory_limit | INT | MB (for Judge0) |
| constraints | TEXT | |
| hints | TEXT | |
| editorial | TEXT | |
| is_active | BOOLEAN | Default: `true` (soft delete) |
| created_by | INT FK → students | |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

### `question_metadata`

| Column | Type | Notes |
|--------|------|-------|
| question_id | UUID PK FK → questions | ON DELETE CASCADE |
| metadata | JSONB | Type-specific data (see [Metadata Schemas](#metadata-schemas)) |

### `submissions`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | `gen_random_uuid()` |
| question_id | UUID FK → questions | |
| user_id | INT FK → students | |
| source_code | TEXT | |
| language | VARCHAR(50) | |
| language_id | INT | Judge0 language ID |
| status | `submission_status` enum | |
| total_test_cases | INT | |
| passed_test_cases | INT | Default: `0` |
| execution_time | DECIMAL(10,4) | Seconds |
| memory_used | DECIMAL(10,2) | KB |
| judge0_tokens | TEXT[] | Judge0 submission tokens |
| compile_output | TEXT | |
| stderr | TEXT | |
| created_at | TIMESTAMP | |
| finished_at | TIMESTAMP | |

### `test_case_results`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| submission_id | UUID FK → submissions | ON DELETE CASCADE |
| test_case_index | INT | 0-indexed |
| judge0_token | VARCHAR(100) | |
| stdin | TEXT | |
| expected_output | TEXT | |
| actual_output | TEXT | |
| status | VARCHAR(50) | |
| execution_time | DECIMAL(10,4) | Seconds |
| memory_used | DECIMAL(10,2) | KB |
| message | TEXT | Runtime/compile message |

---

## Enums

### `question_type`

| Value | Description |
|-------|-------------|
| `coding` | Write code, run against test cases |
| `mcq` | Multiple choice question |
| `theory` | Text-based answer |
| `sql` | SQL query question |
| `output` | Predict the output of code |
| `debugging` | Find and fix bugs |

### `difficulty_level`

| Value |
|-------|
| `easy` |
| `medium` |
| `hard` |

### `submission_status`

| Value | Description |
|-------|-------------|
| `queued` | Waiting in Judge0 queue |
| `processing` | Currently being executed |
| `accepted` | All test cases passed ✅ |
| `wrong_answer` | Output doesn't match expected |
| `time_limit_exceeded` | Exceeded time limit |
| `compilation_error` | Code failed to compile |
| `runtime_error` | Runtime crash (segfault, etc.) |
| `internal_error` | Judge0 or server error |

### Metadata Schemas (per `question_type`)

#### `coding`
```json
{
  "testCases": [                    // REQUIRED
    { "input": "2\n3", "output": "5", "isHidden": false }
  ],
  "starterCode": {                  // optional
    "python": "# your code here",
    "java": "// your code here"
  }
}
```

#### `mcq`
```json
{
  "options": ["A", "B", "C", "D"],  // REQUIRED
  "correctOption": 0,               // REQUIRED (0-indexed)
  "negativeMarks": 0.25             // optional
}
```

#### `theory`
```json
{
  "expectedAnswer": "Explanation...", // optional
  "evaluationType": "manual"         // optional
}
```

#### `sql`
```json
{
  "testCases": [                     // REQUIRED
    { "input": "SELECT...", "output": "..." }
  ],
  "starterCode": "SELECT ...",       // optional
  "expectedQuery": "SELECT ..."      // optional
}
```

#### `output`
```json
{
  "codeSnippet": "print(1+1)",       // REQUIRED
  "expectedOutput": "2",             // REQUIRED
  "language": "python"               // optional
}
```

#### `debugging`
```json
{
  "buggyCode": "def add(a,b):\n ...",// REQUIRED
  "fixedCode": "def add(a,b):\n ...",// optional
  "language": "python",              // optional
  "hints": ["Check the return"]      // optional
}
```

---

## API Reference

> **Base URL**: `http://localhost:5000`
>
> **Auth**: All endpoints except auth routes require a JWT Bearer token.
>
> **Header**: `Authorization: Bearer <token>`

---

### 1. Authentication

#### `POST /api/auth/request-otp`

Request a 6-digit OTP via email.

**Request:**
```json
{
  "email": "student@mvjce.edu.in"
}
```

**Response `200`:**
```json
{
  "message": "OTP sent successfully"
}
```

**Errors:**

| Status | Condition |
|--------|-----------|
| `400` | Invalid email format |
| `403` | Email domain not allowed |
| `429` | Cooldown active (60 seconds between requests) |

---

#### `POST /api/auth/verify-otp`

Verify OTP. Returns JWT if user exists, or asks for profile completion.

**Request:**
```json
{
  "email": "student@mvjce.edu.in",
  "otp": "482910"
}
```

**Response `200` (existing user):**
```json
{
  "message": "Login successful",
  "token": "eyJhbGciOi...",
  "user": {
    "id": 1,
    "email": "student@mvjce.edu.in",
    "name": "John Doe",
    "role": "student"
  }
}
```

**Response `200` (new user):**
```json
{
  "message": "OTP verified. Please complete your profile.",
  "requiresProfileCompletion": true,
  "email": "student@mvjce.edu.in"
}
```

**Errors:**

| Status | Condition |
|--------|-----------|
| `400` | Missing email or OTP |
| `400` | Invalid or expired OTP |
| `429` | Too many failed attempts (locked) |

---

#### `POST /api/auth/complete-profile`

Register a new user after OTP verification.

**Request:**
```json
{
  "email": "student@mvjce.edu.in",
  "name": "John Doe",
  "usn": "1MJ21CS001",
  "branch": "Computer Science",
  "year": 3
}
```

**Response `201`:**
```json
{
  "message": "Profile created successfully",
  "token": "eyJhbGciOi...",
  "user": {
    "id": 1,
    "email": "student@mvjce.edu.in",
    "name": "John Doe",
    "role": "student"
  }
}
```

**Errors:**

| Status | Condition |
|--------|-----------|
| `400` | Missing required fields |
| `409` | User already exists |

---

### 2. Questions

> 🔒 All endpoints require `Authorization: Bearer <token>`

#### `POST /api/questions`

Create a new question with optional metadata.

**Request:**
```json
{
  "title": "Two Sum",
  "description": "Given an array of integers...",
  "type": "coding",
  "difficulty": "easy",
  "subject": "DSA",
  "topic": "Arrays",
  "tags": ["arrays", "hashmap"],
  "marks": 5,
  "time_limit": 2.0,
  "memory_limit": 256,
  "constraints": "1 <= n <= 10^4",
  "hints": "Try using a hashmap",
  "editorial": "Use a hashmap to store complements",
  "metadata": {
    "testCases": [
      { "input": "2\n3", "output": "5", "isHidden": false },
      { "input": "10\n20", "output": "30", "isHidden": true }
    ],
    "starterCode": {
      "python": "# your code here"
    }
  }
}
```

| Field | Type | Required |
|-------|------|----------|
| title | string | ✅ |
| description | string | ✅ |
| type | `question_type` enum | ✅ |
| difficulty | `difficulty_level` enum | ✅ |
| subject | string | ✅ |
| topic | string | ❌ |
| tags | string[] | ❌ |
| marks | int | ❌ (default: 1) |
| time_limit | decimal | ❌ (seconds) |
| memory_limit | int | ❌ (MB) |
| constraints | string | ❌ |
| hints | string | ❌ |
| editorial | string | ❌ |
| metadata | object | ❌ (validated per type — see [Metadata Schemas](#metadata-schemas)) |

**Response `201`:**
```json
{
  "message": "Question created successfully",
  "question": {
    "id": "e10268f6-06b3-46b5-91bb-91b60e9b7a05",
    "title": "Two Sum",
    "type": "coding",
    "difficulty": "easy",
    "subject": "DSA",
    "is_active": true,
    "metadata": { "testCases": [...] }
  }
}
```

---

#### `GET /api/questions`

List questions with filtering and pagination.

**Query Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `type` | string | Filter by `question_type` enum |
| `difficulty` | string | Filter by `difficulty_level` enum |
| `subject` | string | Exact match |
| `topic` | string | ILIKE search (partial match) |
| `search` | string | ILIKE search on title + description |
| `page` | int | Page number (default: `1`) |
| `limit` | int | Items per page (default: `20`, max: `100`) |
| `includeInactive` | boolean | Include soft-deleted questions (default: `false`) |

**Example:**
```
GET /api/questions?type=coding&difficulty=easy&subject=DSA&page=1&limit=10
```

**Response `200`:**
```json
{
  "questions": [
    {
      "id": "e10268f6-...",
      "title": "Two Sum",
      "type": "coding",
      "difficulty": "easy",
      "subject": "DSA",
      "is_active": true,
      "metadata": { "testCases": [...] }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalCount": 42,
    "totalPages": 5
  }
}
```

---

#### `GET /api/questions/:id`

Get a single question by UUID.

**Response `200`:**
```json
{
  "question": {
    "id": "e10268f6-...",
    "title": "Two Sum",
    "type": "coding",
    "difficulty": "easy",
    "metadata": { ... }
  }
}
```

| Status | Condition |
|--------|-----------|
| `400` | Invalid UUID format |
| `404` | Question not found |

---

#### `PUT /api/questions/:id`

Partial update — only updates fields present in the body.

**Request (any subset of fields):**
```json
{
  "title": "Two Sum (Updated)",
  "difficulty": "medium",
  "metadata": {
    "testCases": [
      { "input": "1\n2", "output": "3" }
    ]
  }
}
```

**Response `200`:**
```json
{
  "message": "Question updated successfully",
  "question": { ... }
}
```

---

#### `PATCH /api/questions/:id/deactivate`

Soft delete a question (sets `is_active = false`).

**Response `200`:**
```json
{
  "message": "Question deactivated (soft deleted)",
  "question": { "id": "...", "is_active": false }
}
```

---

#### `PATCH /api/questions/:id/activate`

Restore a soft-deleted question.

**Response `200`:**
```json
{
  "message": "Question activated",
  "question": { "id": "...", "is_active": true }
}
```

---

### 3. Submissions (Code Execution)

> 🔒 All endpoints require `Authorization: Bearer <token>`
>
> ⚡ Languages are fetched dynamically from Judge0 at startup (71+ languages)

#### `POST /api/submissions`

Submit source code for execution against a question's test cases.

**Request:**
```json
{
  "questionId": "e10268f6-06b3-46b5-91bb-91b60e9b7a05",
  "sourceCode": "a = int(input())\nb = int(input())\nprint(a + b)",
  "language": "python"
}
```

| Field | Type | Required |
|-------|------|----------|
| questionId | UUID string | ✅ |
| sourceCode | string | ✅ |
| language | string | ✅ (see [Supported Languages](#get-apisubmissionslanguages)) |

**Response `201`:**
```json
{
  "id": "351ea2e8-f1d8-42a1-bc29-98a0b588067f",
  "status": "processing",
  "totalTestCases": 3,
  "message": "Submission is being processed. Poll GET /api/submissions/:id for results."
}
```

**Errors:**

| Status | Condition |
|--------|-----------|
| `400` | Missing fields, invalid UUID, or unsupported language |
| `400` | Question has no test cases configured |
| `404` | Question not found |

**Flow:**
```
POST → creates submission (status: processing)
     → sends code to Judge0 asynchronously
     → polls Judge0 until all test cases finish
     → stores per-test-case results in DB
     → updates submission with final verdict
```

---

#### `GET /api/submissions/:id`

Get submission result with per-test-case breakdown.

**Response `200` (processing):**
```json
{
  "submission": {
    "id": "351ea2e8-...",
    "status": "processing",
    "passed_test_cases": 0,
    "total_test_cases": 3,
    "test_case_results": []
  }
}
```

**Response `200` (finished):**
```json
{
  "submission": {
    "id": "351ea2e8-...",
    "question_id": "e10268f6-...",
    "question_title": "Add Two Numbers",
    "source_code": "a = int(input())...",
    "language": "python",
    "status": "accepted",
    "passed_test_cases": 3,
    "total_test_cases": 3,
    "execution_time": "0.0100",
    "memory_used": "3300.00",
    "created_at": "2026-02-13T...",
    "finished_at": "2026-02-13T...",
    "test_case_results": [
      {
        "test_case_index": 0,
        "status": "accepted",
        "actual_output": "5\n",
        "execution_time": "0.0100",
        "memory_used": "3300.00",
        "message": null
      },
      {
        "test_case_index": 1,
        "status": "accepted",
        "actual_output": "300\n",
        "execution_time": "0.0100",
        "memory_used": "3216.00",
        "message": null
      }
    ]
  }
}
```

---

#### `GET /api/submissions/me`

Get the authenticated user's submission history (paginated).

**Query Parameters:**

| Param | Type | Default |
|-------|------|---------|
| `page` | int | `1` |
| `limit` | int | `20` (max: `100`) |

**Response `200`:**
```json
{
  "submissions": [
    {
      "id": "351ea2e8-...",
      "question_id": "e10268f6-...",
      "question_title": "Add Two Numbers",
      "language": "python",
      "status": "accepted",
      "passed_test_cases": 3,
      "total_test_cases": 3,
      "execution_time": "0.0100",
      "memory_used": "3300.00",
      "created_at": "2026-02-13T..."
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "totalCount": 5,
    "totalPages": 1
  }
}
```

---

#### `GET /api/submissions/question/:questionId`

Get all submissions for a specific question (paginated).

**Query Parameters:** Same as `/me` — `page`, `limit`.

**Response `200`:** Same format as `/me`.

---

#### `GET /api/submissions/languages`

Get all supported programming languages (fetched dynamically from Judge0, cached for 1 hour).

**Response `200`:**
```json
{
  "languages": [
    { "id": 71, "name": "Python (3.8.1)" },
    { "id": 62, "name": "Java (OpenJDK 13.0.1)" },
    { "id": 54, "name": "C++ (GCC 9.2.0)" },
    { "id": 50, "name": "C (GCC 9.2.0)" },
    { "id": 63, "name": "JavaScript (Node.js 12.14.0)" },
    { "id": 82, "name": "SQL (SQLite 3.27.2)" }
  ]
}
```

**Common language aliases** (use any of these in `language` field):

| Alias | Maps To |
|-------|---------|
| `python`, `python3`, `py` | Python (3.8.1) |
| `java` | Java (OpenJDK 13.0.1) |
| `cpp`, `c++` | C++ (GCC 9.2.0) |
| `c` | C (GCC 9.2.0) |
| `javascript`, `js`, `node` | JavaScript (Node.js 12.14.0) |
| `typescript`, `ts` | TypeScript (3.7.4) |
| `go` | Go (1.13.5) |
| `rust` | Rust (1.40.0) |
| `ruby` | Ruby (2.7.0) |
| `csharp`, `c#` | C# (Mono 6.6.0) |
| `kotlin` | Kotlin (1.3.70) |
| `swift` | Swift (5.2.3) |
| `sql` | SQL (SQLite 3.27.2) |

---

## Error Handling

All errors follow a consistent format:

```json
{
  "message": "Human-readable error description"
}
```

### Common HTTP Status Codes

| Status | Meaning |
|--------|---------|
| `200` | Success |
| `201` | Created |
| `400` | Bad request (validation error) |
| `401` | Unauthorized (missing/invalid JWT) |
| `403` | Forbidden (domain restriction) |
| `404` | Resource not found |
| `409` | Conflict (duplicate resource) |
| `429` | Too many requests (rate limited) |
| `500` | Internal server error |

---

## Running Tests

```bash
# Auth endpoint tests
node test_questions.js

# Full E2E: create question → submit code → get ACCEPTED
node test_e2e.js

# Multi-language test (Python, Java, C++, C, JS)
node test_all_languages.js
```

---

## License

ISC