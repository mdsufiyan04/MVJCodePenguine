-- =============================================
-- CodePenguin — Per-Language Locked Code Templates
-- Run against: GLOBAL DB + each org's Neon DB
-- =============================================
-- Replaces the single `starter_code` TEXT field with a structured
-- JSONB template per supported language.
-- Each language defines three zones:
--   header: shown above editable zone, READ-ONLY in editor
--   body:   the editable region students write their solution in
--   footer: shown below editable zone, READ-ONLY in editor
--
-- Supported languages (matches Judge0 IDs):
--   c, cpp, java, python, javascript
-- =============================================

ALTER TABLE question_code_details
  ADD COLUMN IF NOT EXISTS language_templates JSONB DEFAULT '{}';

-- language_templates shape example:
-- {
--   "python": {
--     "header": "import sys\ninput = sys.stdin.readline\n\n",
--     "body":   "def solve():\n    # Write your solution here\n    pass\n",
--     "footer": "\nif __name__ == '__main__':\n    solve()\n"
--   },
--   "cpp": {
--     "header": "#include<bits/stdc++.h>\nusing namespace std;\n\n",
--     "body":   "int solve() {\n    // Write your solution here\n    return 0;\n}\n",
--     "footer": "\nint main() {\n    // Driver code\n    return 0;\n}\n"
--   },
--   "java": {
--     "header": "import java.util.*;\n\npublic class Solution {\n",
--     "body":   "    public static void main(String[] args) {\n        // Write your solution here\n    }\n",
--     "footer": "}\n"
--   },
--   "c": {
--     "header": "#include <stdio.h>\n#include <stdlib.h>\n\n",
--     "body":   "int solve() {\n    // Write your solution here\n    return 0;\n}\n",
--     "footer": "\nint main() {\n    // Driver code\n    return 0;\n}\n"
--   },
--   "javascript": {
--     "header": "const readline = require('readline');\nconst rl = readline.createInterface({ input: process.stdin });\n\n",
--     "body":   "function solve(input) {\n    // Write your solution here\n}\n",
--     "footer": "\nrl.on('line', (line) => {\n    console.log(solve(line.trim()));\n});\n"
--   }
-- }

COMMENT ON COLUMN question_code_details.language_templates IS
  'Per-language code templates: { lang: { header (locked), body (editable), footer (locked) } }';
