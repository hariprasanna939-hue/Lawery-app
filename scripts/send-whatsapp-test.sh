#!/bin/bash
# AdvocateCaseHub — WhatsApp Cloud API Notification Script

set -e

# Default values from your configured Meta developer setup
DEFAULT_PHONE_ID="1387981867741189"
DEFAULT_RECIPIENT="919843505202"

echo "=========================================="
echo " AdvocateCaseHub — WhatsApp Cloud API Test"
echo "=========================================="

if [ -z "$WA_TOKEN" ]; then
  read -r -s "WA_TOKEN?Paste your Meta access token: "
  echo ""
fi

read -r "PHONE_ID?Enter Phone Number ID [$DEFAULT_PHONE_ID]: "
PHONE_ID="${PHONE_ID:-$DEFAULT_PHONE_ID}"

read -r "RECIPIENT?Enter recipient number with country code (e.g. 919843505202) [$DEFAULT_RECIPIENT]: "
RECIPIENT="${RECIPIENT:-$DEFAULT_RECIPIENT}"
# Strip non-numeric characters
RECIPIENT=$(echo "$RECIPIENT" | tr -cd '0-9')

echo ""
echo "Sending test 'hello_world' template message to +$RECIPIENT via Phone ID $PHONE_ID..."

RESPONSE=$(curl -s -X POST \
  "https://graph.facebook.com/v21.0/${PHONE_ID}/messages" \
  -H "Authorization: Bearer ${WA_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "messaging_product": "whatsapp",
    "to": "'"${RECIPIENT}"'",
    "type": "template",
    "template": {
      "name": "hello_world",
      "language": {
        "code": "en_US"
      }
    }
  }')

echo ""
echo "API Response:"
echo "$RESPONSE"
echo ""

if echo "$RESPONSE" | grep -q '"message_status":"accepted"'; then
  echo "✅ Message successfully accepted and queued by WhatsApp Cloud API!"
else
  echo "⚠️ Message dispatch returned an error. Check credentials or template permissions."
fi
