/**
 * ai-client.service.js
 *
 * Unified AI text generation — AWS Bedrock (Claude) via IAM SigV4.
 *
 * Uses @aws-sdk/client-bedrock-runtime with IAM credentials.
 * Model access controlled via Bedrock Console → Model access.
 *
 * Required .env vars:
 *   AWS_ACCESS_KEY_ID     — IAM user access key (AmazonBedrockFullAccess)
 *   AWS_SECRET_ACCESS_KEY — IAM user secret key
 *   AWS_REGION            — us-east-1
 *   BEDROCK_MODEL_ID      — cross-region inference profile ID
 */

const {
    BedrockRuntimeClient,
    InvokeModelCommand,
} = require("@aws-sdk/client-bedrock-runtime");

// Claude Haiku 4.5 — US cross-region inference profile
const DEFAULT_BEDROCK_MODEL = "us.anthropic.claude-haiku-4-5-20251001-v1:0";

let _client = null;

function getClient() {
    if (_client) return _client;

    const region          = process.env.AWS_REGION          || "us-east-1";
    const accessKeyId     = process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

    if (!accessKeyId || !secretAccessKey) {
        throw new Error(
            "AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must be set in .env.local"
        );
    }

    _client = new BedrockRuntimeClient({
        region,
        credentials: { accessKeyId, secretAccessKey },
    });

    return _client;
}

async function generateText(prompt) {
    const modelId = process.env.BEDROCK_MODEL_ID || DEFAULT_BEDROCK_MODEL;
    const client  = getClient();

    console.log(`[AI] Bedrock → model: ${modelId}`);

    const command = new InvokeModelCommand({
        modelId,
        contentType: "application/json",
        accept:      "application/json",
        body: JSON.stringify({
            anthropic_version: "bedrock-2023-05-31",
            max_tokens:        8192,
            temperature:       0.15,
            messages: [{ role: "user", content: prompt }],
        }),
    });

    const response = await client.send(command);
    const parsed   = JSON.parse(Buffer.from(response.body).toString("utf-8"));
    const text     = parsed.content?.[0]?.text || "";

    console.log(`[AI] Used: AWS Bedrock Claude (${modelId})`);
    return text;
}

module.exports = { generateText };
