/**
 * domainHelper.js
 *
 * Centralized email domain validation for organization-level operations.
 * Used by: auth, invite, organization controllers.
 */

/**
 * Check if an email belongs to one of the allowed domains.
 * Exact match only, case-insensitive.
 *
 * @param {string} email - The email to check
 * @param {string[]} allowedDomains - Array of allowed domains (e.g. ["mvjce.edu.in"])
 * @returns {boolean} true if allowed (or if no domain restriction)
 */
function isEmailDomainAllowed(email, allowedDomains) {
    if (!allowedDomains || allowedDomains.length === 0) return true;
    const domain = email.toLowerCase().split("@")[1];
    return allowedDomains.some(
        (allowed) => domain === allowed.toLowerCase()
    );
}

/**
 * Build a user-facing error message for domain mismatch.
 * @param {string[]} allowedDomains
 * @returns {string}
 */
function domainErrorMessage(allowedDomains) {
    return `Email must belong to ${allowedDomains.join(" or ")} domain`;
}

module.exports = { isEmailDomainAllowed, domainErrorMessage };
