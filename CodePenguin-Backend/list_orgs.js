const { Client } = require('pg');

async function listOrgs() {
    const mainClient = new Client({
        connectionString: 'postgresql://neondb_owner:npg_ny6dDP5IwqLx@ep-twilight-union-a1qsm0ot-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full'
    });
    
    await mainClient.connect();
    
    const orgs = await mainClient.query("SELECT id, name, slug FROM organizations");
    console.table(orgs.rows);
    
    await mainClient.end();
}

listOrgs().catch(console.error);
