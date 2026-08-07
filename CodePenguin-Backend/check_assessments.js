const { Client } = require('pg');
const fs = require('fs');

async function check() {
    const orgClient = new Client({
        connectionString: 'postgresql://neondb_owner:npg_ny6dDP5IwqLx@ep-twilight-union-a1qsm0ot-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require'
    });
    
    await orgClient.connect();
    let out = '';
    const assessments = await orgClient.query('SELECT id, title, status FROM assessments');
    out += "ASSESSMENTS:\n" + JSON.stringify(assessments.rows, null, 2) + "\n\n";
    
    for (const a of assessments.rows) {
        const invitees = await orgClient.query('SELECT user_id, email, full_name, status FROM assessment_invitees WHERE assessment_id = $1', [a.id]);
        out += `INVITEES FOR [${a.title}]:\n` + JSON.stringify(invitees.rows, null, 2) + "\n\n";
    }
    
    fs.writeFileSync('output.txt', out, 'utf-8');
    await orgClient.end();
}

check().catch(console.error);
