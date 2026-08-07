const pool = require("../config/db");

/**
 * Generate a random 6-digit OTP
 */
function generateOtp() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Store OTP in database with 5-minute expiry
 */
async function storeOtp(email, otp) {
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    await pool.query(
        `INSERT INTO otp_verification (email, otp, expires_at)
     VALUES ($1, $2, $3)`,
        [email, otp, expiresAt]
    );
}

/**
 * Check if a 60-second cooldown is active for this email.
 * Returns { onCooldown: boolean, waitSeconds: number }
 */
async function checkCooldown(email) {
    const result = await pool.query(
        `SELECT EXTRACT(EPOCH FROM (NOW() - created_at)) AS diff_seconds
         FROM otp_verification
         WHERE email = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [email]
    );

    if (result.rows.length > 0) {
        const diffSeconds = parseFloat(result.rows[0].diff_seconds);

        if (diffSeconds < 60) {
            return { onCooldown: true, waitSeconds: Math.ceil(60 - diffSeconds) };
        }
    }

    return { onCooldown: false, waitSeconds: 0 };
}

/**
 * Validate submitted OTP against stored record.
 * Handles: expiry, is_used, attempt counting, 15-min lockout.
 *
 * Returns:
 *   { valid: true }
 *   { valid: false, reason: string, status: number }
 */
async function validateOtp(email, submittedOtp) {
    // Fetch the latest OTP record for this email
    const result = await pool.query(
        `SELECT * FROM otp_verification
     WHERE email = $1
     ORDER BY created_at DESC
     LIMIT 1`,
        [email]
    );

    if (result.rows.length === 0) {
        return { valid: false, reason: "No OTP found. Please request one first.", status: 400 };
    }

    const record = result.rows[0];

    // Check if account is locked
    if (record.locked_until) {
        const now = new Date();
        const lockedUntil = new Date(record.locked_until);

        if (now < lockedUntil) {
            const minutesLeft = Math.ceil((lockedUntil - now) / 60000);
            return {
                valid: false,
                reason: `Account locked due to multiple failed attempts. Try again in ${minutesLeft} minute(s).`,
                status: 403,
            };
        }
    }

    // Check if already used
    if (record.is_used) {
        return { valid: false, reason: "OTP already used. Please request a new one.", status: 400 };
    }

    // Check if expired
    if (new Date() > new Date(record.expires_at)) {
        return { valid: false, reason: "OTP has expired. Please request a new one.", status: 400 };
    }

    // Check if OTP matches
    if (record.otp !== submittedOtp) {
        const newAttemptCount = record.attempt_count + 1;

        // Lock after 5 failed attempts
        if (newAttemptCount >= 5) {
            await pool.query(
                `UPDATE otp_verification
         SET attempt_count = $1, locked_until = NOW() + INTERVAL '15 minutes'
         WHERE id = $2`,
                [newAttemptCount, record.id]
            );

            return {
                valid: false,
                reason: "Too many wrong attempts. Account locked for 15 minutes.",
                status: 403,
            };
        }

        // Increment attempt count
        await pool.query(
            `UPDATE otp_verification SET attempt_count = $1 WHERE id = $2`,
            [newAttemptCount, record.id]
        );

        return {
            valid: false,
            reason: `Invalid OTP. ${5 - newAttemptCount} attempt(s) remaining.`,
            status: 400,
        };
    }

    // OTP is correct — mark as used
    await pool.query(
        `UPDATE otp_verification SET is_used = true WHERE id = $1`,
        [record.id]
    );

    return { valid: true };
}

module.exports = {
    generateOtp,
    storeOtp,
    checkCooldown,
    validateOtp,
};

