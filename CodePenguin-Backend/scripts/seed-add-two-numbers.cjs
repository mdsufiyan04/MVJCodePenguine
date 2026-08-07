/**
 * seed-add-two-numbers.cjs
 *
 * Rephrased, validates and seeds "Add Two Numbers" (Linked List) into the
 * CodePenguin question bank.
 *
 * Usage:  node scripts/seed-add-two-numbers.cjs
 * Requires: .env.local with DATABASE_URL, JUDGE0_BASE_URL
 */

"use strict";

require("dotenv").config({ path: ".env.local" });
const fetch  = (...a) => import("node-fetch").then(m => m.default(...a));
const { Pool } = require("pg");

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
});

const JUDGE0_SELF   = process.env.JUDGE0_BASE_URL;
const JUDGE0_PUBLIC = "https://ce.judge0.com";   // official public CE fallback
const J0_KEY        = process.env.JUDGE0_API_KEY || "";
const LANG_IDS = { python: 71, java: 62, javascript: 63, cpp: 76, c: 75 };

let J0_BASE = JUDGE0_SELF;   // resolved after health-check

// ── Question metadata ────────────────────────────────────────────────────────

const TITLE       = "Linked List Sum";
const DIFFICULTY  = "medium";
const DESCRIPTION = `Imagine each digit of a number is stored as a separate node in a singly linked list, **least significant digit first** (ones place at the head). You receive two such linked lists, each representing a non-negative whole number. Your task is to add the two numbers and return the result as a linked list following the same least-significant-first ordering.

You can assume neither input number has unnecessary leading zeroes (the only exception is the number zero itself, represented as a single node with value 0).

**Illustration 1**
\`\`\`
List A : 2 → 4 → 3   (represents 342)
List B : 5 → 6 → 4   (represents 465)
Result : 7 → 0 → 8   (represents 807,  since 342 + 465 = 807)
\`\`\`

**Illustration 2**
\`\`\`
List A : 0
List B : 0
Result : 0
\`\`\`

**Illustration 3**
\`\`\`
List A : 9 → 9 → 9 → 9 → 9 → 9 → 9   (represents 9 999 999)
List B : 9 → 9 → 9 → 9               (represents 9 999)
Result : 8 → 9 → 9 → 9 → 0 → 0 → 0 → 1   (represents 10 009 998)
\`\`\``;

const CONSTRAINTS = [
    "The number of nodes in each list is in the range [1, 100].",
    "0 ≤ Node.val ≤ 9",
    "Each list represents a number that does not have leading zeros.",
];

const TAGS = ["linked-list", "math", "recursion"];

// ── Test cases (l1_arr, l2_arr, expected_arr) ────────────────────────────────
// 342 + 465 = 807
// 0 + 0 = 0
// 9999999 + 9999 = 10009998
// 1 + 99 = 100
// 5 + 5 = 10
// 81 + 0 = 81
// 9 + 9999999991 = 10000000000
// 42 + 465 = 507
// 73 + 128 = 201
// 321 + 654 = 975

const TEST_CASES = [
    { l1: [2,4,3],           l2: [5,6,4],                 exp: [7,0,8]                  },
    { l1: [0],               l2: [0],                     exp: [0]                      },
    { l1: [9,9,9,9,9,9,9],   l2: [9,9,9,9],               exp: [8,9,9,9,0,0,0,1]        },
    { l1: [1],               l2: [9,9],                   exp: [0,0,1]                  },
    { l1: [5],               l2: [5],                     exp: [0,1]                    },
    { l1: [1,8],             l2: [0],                     exp: [1,8]                    },
    { l1: [9],               l2: [1,9,9,9,9,9,9,9,9,9],  exp: [0,0,0,0,0,0,0,0,0,0,1] },
    { l1: [2,4],             l2: [5,6,4],                 exp: [7,0,5]                  },
    { l1: [3,7],             l2: [8,2,1],                 exp: [1,0,2]                  },
    { l1: [1,2,3],           l2: [4,5,6],                 exp: [5,7,9]                  },
];

// ── Reference solution + test runner per language ────────────────────────────

function buildPython(cases) {
    const caseLines = cases.map(c =>
        `    (${JSON.stringify(c.l1)}, ${JSON.stringify(c.l2)}, ${JSON.stringify(c.exp)})`
    ).join(",\n");

    return `class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

class Solution:
    def addTwoNumbers(self, l1, l2):
        dummy = ListNode(0)
        curr = dummy
        carry = 0
        while l1 or l2 or carry:
            val = carry
            if l1: val += l1.val; l1 = l1.next
            if l2: val += l2.val; l2 = l2.next
            carry, rem = divmod(val, 10)
            curr.next = ListNode(rem)
            curr = curr.next
        return dummy.next

def make_list(arr):
    dummy = ListNode(0); curr = dummy
    for v in arr: curr.next = ListNode(v); curr = curr.next
    return dummy.next

def to_arr(head):
    r = []
    while head: r.append(head.val); head = head.next
    return r

TEST_CASES = [
${caseLines}
]

sol = Solution()
print("START_RUNNER")
for i, (l1a, l2a, expected) in enumerate(TEST_CASES):
    result = to_arr(sol.addTwoNumbers(make_list(l1a), make_list(l2a)))
    if result == expected:
        print(f"CASE_{i}_ACCEPTED")
    else:
        print(f"CASE_{i}_FAILED: expected {expected}, got {result}")
`;
}

function buildJava(cases) {
    const caseBlock = cases.map((c, i) => {
        const l1s = `new int[]{${c.l1.join(",")}}`;
        const l2s = `new int[]{${c.l2.join(",")}}`;
        const exs = `new int[]{${c.exp.join(",")}}`;
        return `        { ${l1s}, ${l2s}, ${exs} }`;
    }).join(",\n");

    return `import java.util.*;
class ListNode {
    int val; ListNode next;
    ListNode() {} ListNode(int v) { val=v; } ListNode(int v,ListNode n){val=v;next=n;}
}
class Solution {
    public ListNode addTwoNumbers(ListNode l1, ListNode l2) {
        ListNode dummy = new ListNode(0), curr = dummy;
        int carry = 0;
        while (l1 != null || l2 != null || carry != 0) {
            int val = carry;
            if (l1 != null) { val += l1.val; l1 = l1.next; }
            if (l2 != null) { val += l2.val; l2 = l2.next; }
            carry = val / 10;
            curr.next = new ListNode(val % 10);
            curr = curr.next;
        }
        return dummy.next;
    }
}
public class Main {
    static ListNode makeList(int[] a) {
        ListNode d=new ListNode(0),c=d;
        for(int v:a){c.next=new ListNode(v);c=c.next;}
        return d.next;
    }
    static List<Integer> toArr(ListNode h) {
        List<Integer> r=new ArrayList<>();
        while(h!=null){r.add(h.val);h=h.next;}
        return r;
    }
    public static void main(String[] args) {
        int[][][] tc = {
${caseBlock}
        };
        Solution sol = new Solution();
        System.out.println("START_RUNNER");
        for(int i=0;i<tc.length;i++){
            List<Integer> exp=new ArrayList<>(); for(int v:tc[i][2])exp.add(v);
            List<Integer> res=toArr(sol.addTwoNumbers(makeList(tc[i][0]),makeList(tc[i][1])));
            System.out.println(res.equals(exp)?"CASE_"+i+"_ACCEPTED":"CASE_"+i+"_FAILED: exp="+exp+" got="+res);
        }
    }
}`;
}

function buildJavaScript(cases) {
    const caseLines = cases.map(c =>
        `  [${JSON.stringify(c.l1)}, ${JSON.stringify(c.l2)}, ${JSON.stringify(c.exp)}]`
    ).join(",\n");

    return `class ListNode {
    constructor(val=0,next=null){this.val=val;this.next=next;}
}
class Solution {
    addTwoNumbers(l1,l2){
        const dummy=new ListNode(0); let curr=dummy,carry=0;
        while(l1||l2||carry){
            let val=carry;
            if(l1){val+=l1.val;l1=l1.next;}
            if(l2){val+=l2.val;l2=l2.next;}
            carry=Math.floor(val/10); curr.next=new ListNode(val%10); curr=curr.next;
        }
        return dummy.next;
    }
}
function makeList(a){const d=new ListNode(0);let c=d;for(const v of a){c.next=new ListNode(v);c=c.next;}return d.next;}
function toArr(h){const r=[];while(h){r.push(h.val);h=h.next;}return r;}
const TC=[
${caseLines}
];
const sol=new Solution();
console.log("START_RUNNER");
for(let i=0;i<TC.length;i++){
    const[l1a,l2a,exp]=TC[i];
    const res=toArr(sol.addTwoNumbers(makeList(l1a),makeList(l2a)));
    console.log(JSON.stringify(res)===JSON.stringify(exp)?\`CASE_\${i}_ACCEPTED\`:\`CASE_\${i}_FAILED\`);
}`;
}

function buildCpp(cases) {
    const l1Lines  = cases.map(c => `    {${c.l1.join(",")}}`).join(",\n");
    const l1Lens   = cases.map(c => c.l1.length).join(",");
    const l2Lines  = cases.map(c => `    {${c.l2.join(",")}}`).join(",\n");
    const l2Lens   = cases.map(c => c.l2.length).join(",");
    const expLines = cases.map(c => `    {${c.exp.join(",")}}`).join(",\n");
    const expLens  = cases.map(c => c.exp.length).join(",");

    return `#include<iostream>
#include<vector>
using namespace std;
struct ListNode{int val;ListNode*next;ListNode():val(0),next(nullptr){}ListNode(int x):val(x),next(nullptr){}};
class Solution{public:
    ListNode*addTwoNumbers(ListNode*l1,ListNode*l2){
        ListNode*dummy=new ListNode(0),*curr=dummy; int carry=0;
        while(l1||l2||carry){
            int val=carry;
            if(l1){val+=l1->val;l1=l1->next;}
            if(l2){val+=l2->val;l2=l2->next;}
            carry=val/10; curr->next=new ListNode(val%10); curr=curr->next;
        }
        return dummy->next;
    }
};
ListNode*makeList(int*a,int n){ListNode*d=new ListNode(0),*c=d;for(int i=0;i<n;i++){c->next=new ListNode(a[i]);c=c->next;}return d->next;}
vector<int>toArr(ListNode*h){vector<int>r;while(h){r.push_back(h->val);h=h->next;}return r;}
int main(){
    int l1s[10][12]={
${l1Lines}
    };
    int l1l[10]={${l1Lens}};
    int l2s[10][12]={
${l2Lines}
    };
    int l2l[10]={${l2Lens}};
    int exs[10][12]={
${expLines}
    };
    int exl[10]={${expLens}};
    Solution sol;
    cout<<"START_RUNNER"<<endl;
    for(int i=0;i<10;i++){
        vector<int>l1v(l1s[i],l1s[i]+l1l[i]),l2v(l2s[i],l2s[i]+l2l[i]),expv(exs[i],exs[i]+exl[i]);
        ListNode*l1=makeList(l1s[i],l1l[i]),*l2=makeList(l2s[i],l2l[i]);
        vector<int>res=toArr(sol.addTwoNumbers(l1,l2));
        cout<<(res==expv?"CASE_"+to_string(i)+"_ACCEPTED":"CASE_"+to_string(i)+"_FAILED")<<endl;
    }
    return 0;
}`;
}

function buildC(cases) {
    // Build static arrays for C
    const l1ArrLines  = cases.map((c,i) => `    {${c.l1.join(",")}}`).join(",\n");
    const l1LenLines  = cases.map(c => c.l1.length).join(",");
    const l2ArrLines  = cases.map((c,i) => `    {${c.l2.join(",")}}`).join(",\n");
    const l2LenLines  = cases.map(c => c.l2.length).join(",");
    const expArrLines = cases.map((c,i) => `    {${c.exp.join(",")}}`).join(",\n");
    const expLenLines = cases.map(c => c.exp.length).join(",");

    return `#include<stdio.h>
#include<stdlib.h>
struct ListNode{int val;struct ListNode*next;};
struct ListNode*cn(int v){struct ListNode*n=(struct ListNode*)malloc(sizeof(struct ListNode));n->val=v;n->next=NULL;return n;}
struct ListNode*addTwoNumbers(struct ListNode*l1,struct ListNode*l2){
    struct ListNode*dummy=cn(0),*curr=dummy; int carry=0;
    while(l1||l2||carry){
        int val=carry;
        if(l1){val+=l1->val;l1=l1->next;}
        if(l2){val+=l2->val;l2=l2->next;}
        carry=val/10;curr->next=cn(val%10);curr=curr->next;
    }
    return dummy->next;
}
struct ListNode*makeList(int*a,int n){struct ListNode*d=cn(0),*c=d;for(int i=0;i<n;i++){c->next=cn(a[i]);c=c->next;}return d->next;}
int toArr(struct ListNode*h,int*r){int n=0;while(h){r[n++]=h->val;h=h->next;}return n;}
int arrEq(int*a,int na,int*b,int nb){if(na!=nb)return 0;for(int i=0;i<na;i++)if(a[i]!=b[i])return 0;return 1;}
int main(){
    int l1s[10][12]={
${l1ArrLines}
    };
    int l1l[10]={${l1LenLines}};
    int l2s[10][12]={
${l2ArrLines}
    };
    int l2l[10]={${l2LenLines}};
    int exs[10][12]={
${expArrLines}
    };
    int exl[10]={${expLenLines}};
    printf("START_RUNNER\\n");
    for(int i=0;i<10;i++){
        struct ListNode*l1=makeList(l1s[i],l1l[i]),*l2=makeList(l2s[i],l2l[i]);
        struct ListNode*res=addTwoNumbers(l1,l2);
        int r[20]; int rn=toArr(res,r);
        printf(arrEq(r,rn,exs[i],exl[i])?"CASE_%d_ACCEPTED\\n":"CASE_%d_FAILED\\n",i);
    }
    return 0;
}`;
}

// ── Judge0 helpers (sequential — falls back to public CE if self-hosted broken) ─

async function j0(path, opts={}, baseOverride=null) {
    const base    = baseOverride || J0_BASE;
    const headers = { "Content-Type": "application/json" };
    // Only send auth token to own instance — public CE doesn't need it
    if (J0_KEY && base === JUDGE0_SELF) headers["X-Auth-Token"] = J0_KEY;
    const res = await fetch(`${base}${path}`, { headers, ...opts });
    if (!res.ok) throw new Error(`Judge0 ${res.status}: ${await res.text()}`);
    return res.json();
}

/** Probe the self-hosted instance with a trivial hello-world.
 *  If status_id !== 3 (Accepted), switch to the public CE instance. */
async function selectJudge0() {
    console.log(`  🔍 Probing ${JUDGE0_SELF} ...`);
    try {
        const sub = await j0("/submissions?base64_encoded=false&wait=false", {
            method: "POST",
            body: JSON.stringify({ source_code: "print('ok')", language_id: 71, stdin: "" }),
        }, JUDGE0_SELF);

        if (!sub.token) throw new Error("No token returned");

        // poll up to 15 s
        const start = Date.now();
        while (Date.now() - start < 15000) {
            await new Promise(r => setTimeout(r, 2000));
            const p = await j0(`/submissions/${sub.token}?base64_encoded=false&fields=status_id,stdout`, {}, JUDGE0_SELF);
            if (p.status_id >= 3) {
                if (p.status_id === 3 && p.stdout?.includes("ok")) {
                    console.log("  ✅ Self-hosted Judge0 is healthy — using it.");
                    J0_BASE = JUDGE0_SELF;
                    return;
                }
                break;  // status >= 3 but not Accepted (broken)
            }
        }
    } catch (_) { /* fall through */ }

    console.log(`  ⚠️  Self-hosted Judge0 broken — switching to public CE (${JUDGE0_PUBLIC})`);
    J0_BASE = JUDGE0_PUBLIC;
}

async function submitOne(code, langId) {
    const res = await j0("/submissions?base64_encoded=false&wait=false", {
        method: "POST",
        body: JSON.stringify({ source_code: code, language_id: langId, stdin: "" }),
    });
    return res.token;
}

async function pollOne(token, maxMs=60000) {
    const start = Date.now();
    while (Date.now() - start < maxMs) {
        await new Promise(r => setTimeout(r, 2000));
        const res = await j0(`/submissions/${token}?base64_encoded=false&fields=status_id,stdout,stderr,compile_output`);
        if (res.status_id >= 3) return res;
    }
    throw new Error(`Judge0 poll timed out for token ${token}`);
}

async function runAllLangs(subs) {
    const results = [];
    for (const sub of subs) {
        process.stdout.write(`    submitting ${sub.lang}... `);
        const token = await submitOne(sub.code, sub.langId);
        const res   = await pollOne(token);
        const snippet = (res.stdout || "").slice(0, 80).replace(/\n/g, "|");
        console.log(`done (status_id=${res.status_id}) stdout: ${snippet}`);
        if (res.compile_output) console.log(`       compile: ${res.compile_output.slice(0,200)}`);
        if (res.stderr) console.log(`       stderr:  ${res.stderr.slice(0,200)}`);
        results.push({ ...res, lang: sub.lang });
    }
    return results;
}

function checkOutput(stdout) {
    const missing = [];
    for (let i = 0; i < 10; i++) if (!stdout?.includes(`CASE_${i}_ACCEPTED`)) missing.push(i);
    return { passed: missing.length === 0, details: missing.length ? `Failed cases: ${missing.join(", ")}` : "All 10 passed" };
}

// ── DB save ──────────────────────────────────────────────────────────────────

async function saveQuestion(programs) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        // Check for duplicate
        const dup = await client.query("SELECT id FROM questions WHERE title=$1 AND type='coding'", [TITLE]);
        if (dup.rows.length > 0) {
            console.log(`  ⚠️  Question "${TITLE}" already exists (id=${dup.rows[0].id}), skipping insert.`);
            await client.query("ROLLBACK");
            return dup.rows[0].id;
        }

        const qRes = await client.query(
            `INSERT INTO questions (type,difficulty,title,description,tags,is_reusable,created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
            ["coding", DIFFICULTY, TITLE, DESCRIPTION, TAGS, true, null]
        );
        const questionId = qRes.rows[0].id;

        // Build language templates (shown in editor) + per-lang reference solutions
        const langs = ["python","java","javascript","cpp","c"];
        const stubs = {
            python:     "class ListNode:\n    def __init__(self, val=0, next=None):\n        self.val = val\n        self.next = next\n\nclass Solution:\n    def addTwoNumbers(self, l1, l2):\n        # Write your solution here\n        pass\n",
            java:       "class Solution {\n    public ListNode addTwoNumbers(ListNode l1, ListNode l2) {\n        // Write your solution here\n        return null;\n    }\n}\n",
            javascript: "class Solution {\n    addTwoNumbers(l1, l2) {\n        // Write your solution here\n        return null;\n    }\n}\n",
            cpp:        "class Solution {\npublic:\n    ListNode* addTwoNumbers(ListNode* l1, ListNode* l2) {\n        // Write your solution here\n        return nullptr;\n    }\n};\n",
            c:          "struct ListNode* addTwoNumbers(struct ListNode* l1, struct ListNode* l2) {\n    // Write your solution here\n    return NULL;\n}\n",
        };

        const languageTemplates = {};
        const solutionCodePerLang = {};
        for (const lang of langs) {
            languageTemplates[lang] = { header: "", body: stubs[lang], footer: "", runner: programs[lang] };
            solutionCodePerLang[lang] = programs[lang]; // full validated reference solution + test runner
        }

        const testCases = Array.from({ length: 10 }, (_, i) => ({
            input: "", expected_output: `CASE_${i}_ACCEPTED`, is_hidden: i > 1,
        }));

        const expectedOut = "START_RUNNER\n" + Array.from({length:10},(_,i)=>`CASE_${i}_ACCEPTED`).join("\n") + "\n";

        await client.query(
            `INSERT INTO question_code_details
               (question_id, expected_output, test_cases,
                constraints, input_format, output_format, cpu_time_limit, memory_limit,
                language_templates, solution_code_per_lang)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [
                questionId,
                expectedOut,
                JSON.stringify(testCases),
                CONSTRAINTS.join("\n"),
                "Two linked lists each representing a non-negative integer (least significant digit first).",
                "A linked list representing the sum in the same least-significant-digit-first order.",
                5.0,
                256000,
                JSON.stringify(languageTemplates),
                JSON.stringify(solutionCodePerLang),
            ]
        );

        await client.query("COMMIT");
        return questionId;
    } catch (err) {
        await client.query("ROLLBACK");
        throw err;
    } finally {
        client.release();
    }
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`📝  Seeding: "${TITLE}"`);
    console.log("=".repeat(60));

    // Auto-detect working Judge0 instance
    await selectJudge0();
    console.log(`  📡 Using Judge0: ${J0_BASE}`);

    const programs = {
        python:     buildPython(TEST_CASES),
        java:       buildJava(TEST_CASES),
        javascript: buildJavaScript(TEST_CASES),
        cpp:        buildCpp(TEST_CASES),
        c:          buildC(TEST_CASES),
    };

    const langs = Object.keys(LANG_IDS);
    const subs  = langs.map(lang => ({ lang, code: programs[lang], langId: LANG_IDS[lang] }));

    console.log("  ⏳ Submitting to Judge0 (sequential)...");
    const results = await runAllLangs(subs);

    let allPassed = true;
    for (let i = 0; i < langs.length; i++) {
        const lang   = langs[i];
        const stdout = results[i].stdout || "";
        const stderr = results[i].stderr || results[i].compile_output || "";
        const check  = checkOutput(stdout);
        console.log(`  ${check.passed?"✅":"❌"} ${lang.padEnd(12)} → ${check.details}`);
        if (!check.passed && stderr) console.log(`       stderr: ${stderr.slice(0,300)}`);
        if (!check.passed) allPassed = false;
    }

    if (!allPassed) {
        console.log("\n  ⚠️  Validation failed — not saving to DB.");
        await pool.end();
        process.exit(1);
    }

    console.log("\n  💾 All languages passed — saving to question bank...");
    const id = await saveQuestion(programs);
    console.log(`  ✅ Saved!  question_id = ${id}`);

    await pool.end();
    console.log("\n✅ Done.");
}

main().catch(err => { console.error("Fatal:", err); pool.end(); process.exit(1); });
