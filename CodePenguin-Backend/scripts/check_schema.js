require('dotenv').config({ path: '.env.test' });
const { Pool } = require('pg');
const fs = require('fs');
async function main() {
    const gp = new Pool({ connectionString: process.env.DATABASE_URL });
    const r = await gp.query("SELECT db_connection_string FROM organizations WHERE slug='mvjce'");
    const op = new Pool({ connectionString: r.rows[0].db_connection_string });
    
    let out = '=== assessment_results ===\n';
    const cols = await op.query(
        "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name='assessment_results' ORDER BY ordinal_position"
    );
    cols.rows.forEach(c => out += c.column_name + ' | ' + c.data_type + ' | nullable=' + c.is_nullable + '\n');
    
    out += '\n=== submissions ===\n';
    const cols2 = await op.query(
        "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name='submissions' ORDER BY ordinal_position"
    );
    cols2.rows.forEach(c => out += c.column_name + ' | ' + c.data_type + ' | nullable=' + c.is_nullable + '\n');
    
    fs.writeFileSync('scripts/schema_dump.txt', out, 'utf8');
    console.log('Written to scripts/schema_dump.txt');
    await op.end();
    await gp.end();
}
main().catch(e => { console.error(e); process.exit(1); });
