const fs = require('fs');
const { parseCsvToQuestions } = require('./controllers/mcq-upload.controller');

try {
    const file = fs.readFileSync('sample_questions.csv', 'utf-8');
    const q = parseCsvToQuestions(file);
    console.log('SUCCESS, count:', q.length);
} catch (e) {
    console.log('ERROR parseCsvToQuestions:', e.stack);
}
