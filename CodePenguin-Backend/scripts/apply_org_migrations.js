const { Client } = require("pg");

async function run() {
    const client = new Client({
        connectionString:
            "postgresql://neondb_owner:npg_ZpHX5rQvn7bN@ep-withered-sunset-a1n0z4pu.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
    });

    await client.connect();
    console.log("Connected to MVJCE org DB");

    // Step 1: Create missing enums
    const enumSQL = `
        DO $$ BEGIN
            CREATE TYPE question_type AS ENUM ('mcq', 'code', 'descriptive', 'true_false', 'fill_blank');
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;

        DO $$ BEGIN
            CREATE TYPE invitee_status AS ENUM ('invited', 'started', 'completed', 'disqualified');
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$;
    `;
    await client.query(enumSQL);
    console.log("✅ Enums ready");

    // Step 2: Create missing tables
    const tableSQL = `
        CREATE TABLE IF NOT EXISTS org_student_profiles (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID NOT NULL UNIQUE,
            usn VARCHAR(50) UNIQUE,
            branch VARCHAR(50),
            semester INTEGER,
            section VARCHAR(5),
            phone VARCHAR(20),
            is_active BOOLEAN DEFAULT true,
            created_at TIMESTAMPTZ DEFAULT now(),
            updated_at TIMESTAMPTZ DEFAULT now()
        );

        CREATE INDEX IF NOT EXISTS idx_osp_user ON org_student_profiles(user_id);
        CREATE INDEX IF NOT EXISTS idx_osp_usn ON org_student_profiles(usn);

        CREATE TABLE IF NOT EXISTS subjects (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR(200) NOT NULL,
            code VARCHAR(50),
            department VARCHAR(50),
            semester INTEGER,
            is_active BOOLEAN DEFAULT true,
            created_at TIMESTAMPTZ DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS questions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            subject_id UUID REFERENCES subjects(id),
            question_text TEXT NOT NULL,
            question_type question_type DEFAULT 'mcq',
            difficulty difficulty_level DEFAULT 'medium',
            marks NUMERIC(5,2) DEFAULT 1,
            negative_marks NUMERIC(5,2) DEFAULT 0,
            tags TEXT[],
            created_by UUID,
            is_active BOOLEAN DEFAULT true,
            created_at TIMESTAMPTZ DEFAULT now(),
            updated_at TIMESTAMPTZ DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS question_mcq_options (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
            option_text TEXT NOT NULL,
            is_correct BOOLEAN DEFAULT false,
            sort_order INTEGER DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS assessment_sections (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
            name VARCHAR(200),
            instructions TEXT,
            sort_order INTEGER DEFAULT 0,
            created_at TIMESTAMPTZ DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS assessment_invitees (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
            student_id UUID NOT NULL,
            status invitee_status DEFAULT 'invited',
            invited_at TIMESTAMPTZ DEFAULT now(),
            started_at TIMESTAMPTZ,
            completed_at TIMESTAMPTZ,
            UNIQUE(assessment_id, student_id)
        );

        ALTER TABLE classes ADD COLUMN IF NOT EXISTS department TEXT;

        -- Fix for org DBs created before subject_id was added
        ALTER TABLE assessments ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES subjects(id);

        -- Ensure subjects table has display_name
        ALTER TABLE subjects ADD COLUMN IF NOT EXISTS display_name VARCHAR(200);

        CREATE UNIQUE INDEX IF NOT EXISTS idx_classes_name_dept
        ON classes(name, department) WHERE department IS NOT NULL;
    `;
    await client.query(tableSQL);
    console.log("✅ All tables created");

    // Verify
    const tables = await client.query(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
    );
    console.log("\nAll tables:", tables.rows.map((r) => r.tablename).join(", "));

    await client.end();
}

run().catch((e) => {
    console.error("Error:", e.message);
    process.exit(1);
});
