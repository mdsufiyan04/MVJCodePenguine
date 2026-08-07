require("dotenv").config();
const { Pool } = require("pg");
const p = new Pool({ connectionString: process.env.DATABASE_URL });

p.query(
    "UPDATE assessments SET is_active = true, status = 'draft' WHERE id = 'c81a201e-a0e5-4981-bc05-de304f0a462f' RETURNING id, title, is_active, status"
).then(r => {
    console.log("Reactivated:", r.rows[0]);
    p.end();
}).catch(e => { console.error(e.message); p.end(); });
