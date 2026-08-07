require("dotenv").config();
const globalPool = require("../config/db");
const subjectService = require("../services/subject.service");
(async () => {
    const result = await subjectService.getSubjects(globalPool, {});
    console.log("Response shape:", Object.keys(result));
    console.log("Total:", result.total);
    console.log("Data:", JSON.stringify(result.data?.map(s => ({ id: s.id, name: s.name, display_name: s.display_name })), null, 2));
    process.exit(0);
})();
