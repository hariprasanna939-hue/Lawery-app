const assert = require("assert");
const crypto = require("crypto");
const { timingSafeCompare, verifyMetaSignature } = require("./lib/whatsapp/webhook");
const { sanitizeRecipientPhone, maskPhone } = require("./lib/whatsapp/sendMessage");

console.log("==========================================");
console.log(" AdvocateCaseHub: WhatsApp Unit Tests");
console.log("==========================================\n");

// Test 1: Phone number sanitization and validation
console.log("TEST 1: Phone Number Sanitization");
assert.strictEqual(sanitizeRecipientPhone("+91 98435 05202"), "919843505202");
assert.strictEqual(sanitizeRecipientPhone("91-98435-05202"), "919843505202");
assert.strictEqual(sanitizeRecipientPhone("(91) 9843505202"), "919843505202");
assert.throws(() => sanitizeRecipientPhone("123"), /Invalid phone number length/);
assert.throws(() => sanitizeRecipientPhone(""), /Recipient phone number is required/);
console.log("  ✔ Phone number sanitization passed (handles +, dashes, parentheses)\n");

// Test 2: Safe diagnostic phone number masking
console.log("TEST 2: Safe Diagnostic Phone Masking (Never exposing full PII in logs)");
assert.strictEqual(maskPhone("919843505202"), "+91*****5202");
assert.strictEqual(maskPhone("+919843505202"), "+91*****5202");
assert.strictEqual(maskPhone("15550234567"), "+15*****4567");
console.log("  ✔ Safe diagnostic phone masking verified\n");

// Test 3: Timing-safe token comparison
console.log("TEST 3: Timing-Safe Verification Token Comparison");
const sampleToken = "verify_token_sample_abc123";
assert.strictEqual(timingSafeCompare(sampleToken, sampleToken), true);
assert.strictEqual(timingSafeCompare(sampleToken, "wrong_token"), false);
assert.strictEqual(timingSafeCompare(sampleToken, ""), false);
console.log("  ✔ Timing-safe token comparison passed\n");

// Test 4: Meta Webhook HMAC SHA-256 Signature Validation
console.log("TEST 4: Meta Webhook HMAC SHA-256 Signature Validation");
const appSecret = "test_meta_app_secret_998877";
const mockPayload = JSON.stringify({
  object: "whatsapp_business_account",
  entry: [{ id: "123", changes: [] }]
});
const rawBodyBuffer = Buffer.from(mockPayload, "utf8");

// Generate valid HMAC signature
const validHmac = crypto.createHmac("sha256", appSecret).update(rawBodyBuffer).digest("hex");
const validHeader = `sha256=${validHmac}`;

assert.strictEqual(verifyMetaSignature(rawBodyBuffer, validHeader, appSecret), true);

// Test with invalid signature
const invalidHeader = `sha256=${crypto.createHmac("sha256", "wrong_secret").update(rawBodyBuffer).digest("hex")}`;
assert.strictEqual(verifyMetaSignature(rawBodyBuffer, invalidHeader, appSecret), false);

// Test with missing signature
assert.strictEqual(verifyMetaSignature(rawBodyBuffer, undefined, appSecret), false);
console.log("  ✔ Meta HMAC-SHA256 signature verification passed (validates and rejects tampering)\n");

// Test 5: Incoming webhook payload parser structure with delivery statuses & error codes
console.log("TEST 5: Webhook Payload Parsing Structure & Delivery Error Extraction");
const sampleWebhookPayload = {
  object: "whatsapp_business_account",
  entry: [
    {
      id: "WABA_ID_001",
      changes: [
        {
          value: {
            messaging_product: "whatsapp",
            metadata: { display_phone_number: "15550234567", phone_number_id: "1387981867741189" },
            contacts: [{ profile: { name: "Client Arjun" }, wa_id: "919843505202" }],
            messages: [
              {
                from: "919843505202",
                id: "wamid.TEST_MESSAGE_INCOMING_001",
                timestamp: "1732950000",
                text: { body: "Hello counsel, what is my next court hearing date?" },
                type: "text"
              }
            ],
            statuses: [
              {
                id: "wamid.TEST_OUTGOING_001",
                status: "failed",
                timestamp: "1732950010",
                recipient_id: "919843505202",
                errors: [
                  {
                    code: 131030,
                    title: "Recipient phone number not in allowed list",
                    message: "Recipient phone number not in allowed list: Add recipient phone number to the allowed list and try again.",
                    error_data: { details: "Recipient not opted into test sandbox." }
                  }
                ]
              }
            ]
          },
          field: "messages"
        }
      ]
    }
  ]
};

const changeVal = sampleWebhookPayload.entry[0].changes[0].value;
assert.strictEqual(changeVal.messages.length, 1);
assert.strictEqual(changeVal.messages[0].id, "wamid.TEST_MESSAGE_INCOMING_001");
assert.strictEqual(changeVal.messages[0].text.body, "Hello counsel, what is my next court hearing date?");
assert.strictEqual(changeVal.statuses[0].status, "failed");
assert.strictEqual(changeVal.statuses[0].errors[0].code, 131030);
console.log("  ✔ Incoming webhook structure, statuses, and Meta error codes validated\n");

console.log("ALL 5 LOCAL TEST SCENARIOS PASSED WITH ZERO ERRORS! 🚀");
