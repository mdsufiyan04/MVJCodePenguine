# Frontend API Integration Guide — Auth Flow

> **Base URL:** `http://localhost:5000`
> **Content-Type:** `application/json` for all requests

---

## Complete Auth Flow Diagram

```mermaid
flowchart TD
    A["Screen 1: Email Input"] -->|User enters email| B["POST /api/auth/request-otp"]
    B -->|200 OK| C["Screen 2: OTP Input"]
    B -->|403| B1["Show: Only college emails allowed"]
    B -->|429| B2["Show: Wait X seconds"]

    C -->|User enters 6-digit OTP| D["POST /api/auth/verify-otp"]

    D -->|200 + token| E["✅ EXISTING USER → Save JWT → Go to Dashboard"]
    D -->|200 + requiresProfileCompletion| F["Screen 3: Profile Form"]
    D -->|400| D1["Show: Invalid/Expired OTP"]
    D -->|403| D2["Show: Account locked 15 mins"]

    F -->|User fills form| G["POST /api/auth/complete-profile"]
    G -->|201 + token| H["✅ NEW USER → Save JWT → Go to Dashboard"]
    G -->|400| G1["Show: Missing fields"]
    G -->|409| G2["Show: User already exists"]
```

---

## Screen-by-Screen Breakdown

### Screen 1 — Email Input

**What the user sees:** A single email input field + "Send OTP" button

**On button click → call:**

```
POST /api/auth/request-otp

Body:
{
  "email": "student@mvjce.edu.in"
}
```

**Handle responses:**

| Status | Response | Frontend Action |
|---|---|---|
| `200` | `{ "message": "OTP sent successfully" }` | → Navigate to **OTP Screen** |
| `400` | `{ "message": "Invalid email format" }` | Show error below input |
| `403` | `{ "message": "Only @mvjce.edu.in emails are allowed" }` | Show error below input |
| `429` | `{ "message": "Please wait 45 second(s)..." }` | Show countdown timer, disable button |

**Frontend logic:**
```
async function handleSendOTP(email) {
    const res = await fetch(BASE_URL + "/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
    });

    const data = await res.json();

    if (res.ok) {
        // Save email in state (needed for next steps)
        // Navigate to OTP input screen
    } else {
        // Show data.message as error
    }
}
```

> [!TIP]
> Start a 60-second countdown timer after successful OTP send. Show a "Resend OTP" button only after the timer expires.

---

### Screen 2 — OTP Verification

**What the user sees:** 6 digit OTP input boxes + "Verify" button + "Resend OTP" link

**On button click → call:**

```
POST /api/auth/verify-otp

Body:
{
  "email": "student@mvjce.edu.in",
  "otp": "482916"
}
```

> [!IMPORTANT]
> **This is the critical branching point.** The response tells you whether this is a new user or existing user.

**Handle responses:**

| Status | Response | Frontend Action |
|---|---|---|
| `200` | Has `token` field | **EXISTING USER** → save JWT → go to Dashboard |
| `200` | Has `requiresProfileCompletion: true` | **NEW USER** → go to Profile Form |
| `400` | `"Invalid OTP. 4 attempt(s) remaining."` | Show error + remaining attempts |
| `400` | `"OTP has expired..."` | Show error + "Resend OTP" button |
| `403` | `"Too many wrong attempts..."` | Show lockout message, disable input for 15 mins |

**Frontend logic — the key decision:**
```
async function handleVerifyOTP(email, otp) {
    const res = await fetch(BASE_URL + "/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp })
    });

    const data = await res.json();

    if (res.ok) {
        if (data.token) {
            // ✅ EXISTING USER — already registered
            localStorage.setItem("token", data.token);
            localStorage.setItem("user", JSON.stringify(data.user));
            // Navigate to Dashboard
        } else if (data.requiresProfileCompletion) {
            // 🆕 NEW USER — needs to fill profile
            // Navigate to Profile Form screen
            // Pass email forward (needed for complete-profile)
        }
    } else {
        // Show data.message as error
    }
}
```

---

### Screen 3 — Profile Form (New Users Only)

**What the user sees:** Form with fields: Name, USN, Branch, Year + "Submit" button

> [!NOTE]
> This screen is ONLY shown when `requiresProfileCompletion` is `true`. Existing users never see this screen.

**On submit → call:**

```
POST /api/auth/complete-profile

Body:
{
  "email": "student@mvjce.edu.in",
  "name": "Garv Lakhina",
  "usn": "1MJ21CS001",
  "branch": "Computer Science",
  "year": 3
}
```

**Handle responses:**

| Status | Response | Frontend Action |
|---|---|---|
| `201` | `{ token, user, message }` | Save JWT → go to Dashboard |
| `400` | `{ "message": "All fields are required..." }` | Highlight missing fields |
| `409` | `{ "message": "User already exists" }` | Redirect to login |

**Frontend logic:**
```
async function handleCompleteProfile(email, name, usn, branch, year) {
    const res = await fetch(BASE_URL + "/api/auth/complete-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, usn, branch, year })
    });

    const data = await res.json();

    if (res.ok) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        // Navigate to Dashboard
    } else {
        // Show data.message as error
    }
}
```

---

## JWT Token Usage (After Login)

After login, the frontend has a JWT token. **Every future API call** to protected routes must include it:

```
GET /api/some-protected-route
Headers:
{
  "Authorization": "Bearer eyJhbGciOiJIUzI1NiIs..."
}
```

**If the token is missing or expired**, the backend returns:
```json
{ "status": 401, "message": "Unauthorized" }
```

→ Frontend should redirect to the login screen.

---

## Summary: New User vs Existing User

```mermaid
flowchart LR
    A["Enter Email"] --> B["Enter OTP"]
    B --> C{"Backend checks:\nDoes student exist?"}
    C -->|"YES → token returned"| D["Go to Dashboard"]
    C -->|"NO → requiresProfileCompletion"| E["Fill Profile Form"]
    E --> F["Submit Profile → token returned"]
    F --> D
```

| Scenario | Screens Shown | API Calls |
|---|---|---|
| **Existing user** | Email → OTP → Dashboard | `request-otp` → `verify-otp` |
| **New user** | Email → OTP → Profile Form → Dashboard | `request-otp` → `verify-otp` → `complete-profile` |

---

## Quick Reference: All Error Codes

| Code | Meaning | When |
|---|---|---|
| `200` | Success | OTP sent, OTP verified, login successful |
| `201` | Created | Profile completed |
| `400` | Bad request | Invalid email, wrong OTP, missing fields |
| `403` | Forbidden | Domain blocked, account locked |
| `409` | Conflict | Duplicate user |
| `429` | Too many requests | OTP cooldown (60 seconds) |
| `401` | Unauthorized | Missing/invalid JWT (protected routes) |
| `500` | Server error | Something broke on backend |
