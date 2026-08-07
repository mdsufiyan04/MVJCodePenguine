require('dotenv').config({ path: '.env.local' });
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
pool.query("DELETE FROM otp_verification WHERE created_at < NOW() - INTERVAL '1 day' RETURNING email")
  .then(r => { console.log('Deleted', r.rowCount, 'stale OTP rows'); pool.end(); })
  .catch(e => { console.error(e.message); pool.end(); });
