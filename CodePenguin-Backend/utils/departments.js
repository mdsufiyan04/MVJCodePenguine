/**
 * departments.js — Shared Department Constants
 *
 * Single source of truth for department enum values.
 * Must stay in sync with the Postgres department_type enum
 * defined in migration 004_invite_role_column.sql.
 */

const DEPARTMENTS = {
  ISE: "Information Science & Engineering",
  CSE: "Computer Science & Engineering",
  CS_DESIGN: "Computer Science & Design",
  CS_DATA_SCIENCE: "Computer Science & Data Science",
  AI_ML: "Artificial Intelligence & Machine Learning",
  ECE: "Electronics & Communication Engineering",
  EEE: "Electrical & Electronics Engineering",
  MECH: "Mechanical Engineering",
  IOT: "Internet of Things",
};

/** Array of valid department codes (keys of DEPARTMENTS) */
const VALID_DEPARTMENTS = Object.keys(DEPARTMENTS);

/**
 * Get the human-readable display name for a department code.
 * @param {string} code - e.g. "CSE"
 * @returns {string} e.g. "Computer Science & Engineering"
 */
function getDeptDisplayName(code) {
  return DEPARTMENTS[code] || code;
}

module.exports = { DEPARTMENTS, VALID_DEPARTMENTS, getDeptDisplayName };
