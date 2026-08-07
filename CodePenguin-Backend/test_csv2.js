const fs = require('fs');

function parseCSVLine(line) {
    const result = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === "," && !inQuotes) {
            result.push(current);
            current = "";
        } else {
            current += char;
        }
    }
    result.push(current);
    return result;
}

function parseCsvToQuestions(csvText) {
    const lines = csvText.split(/\r?\n/).filter(line => line.trim());
    if (lines.length < 2) throw new Error("CSV must have a header row and at least one data row");

    const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
    const requiredHeaders = ["title", "difficulty", "option_a", "option_b", "correct_answer"];
    for (const req of requiredHeaders) {
        if (!headers.includes(req)) {
            throw new Error(`Missing required CSV column: '${req}'`);
        }
    }

    const questions = [];
    for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i]);
        if (values.length === 0 || values.every(v => !v.trim())) continue;

        const row = {};
        headers.forEach((h, idx) => { row[h] = (values[idx] || "").trim(); });

        const optionLetters = ["a", "b", "c", "d", "e", "f"];
        // Ensure row.correct_answer exists before trying to call .toUpperCase() on it
        if (!row.correct_answer) { throw new Error(`Row ${i} missing correct_answer`); }
        const correctAnswers = row.correct_answer.toUpperCase().split(",").map(s => s.trim());
        const options = [];

        for (const letter of optionLetters) {
            const key = `option_${letter}`;
            if (row[key] && row[key].trim()) {
                options.push({
                    text: row[key].trim(),
                    is_correct: correctAnswers.includes(letter.toUpperCase()),
                });
            }
        }

        questions.push({
            title: row.title,
            subject: row.subject || null,
            topic: row.topic || null,
            difficulty: row.difficulty,
            marks: row.marks ? parseFloat(row.marks) : 1,
            negative_marks: row.negative_marks ? parseFloat(row.negative_marks) : 0,
            options,
            explanation: row.explanation || null,
        });
    }

    return questions;
}

try {
    const file = fs.readFileSync('sample_questions.csv', 'utf-8');
    const q = parseCsvToQuestions(file);
    console.log('SUCCESS, count:', q.length);
} catch (e) {
    console.log('ERROR parseCsvToQuestions:', e.message);
}
