
#!/bin/bash
set -euo pipefail

BASE_URL="http://host.docker.internal:8080"
API="$BASE_URL/api/v1"

TMP_DIR=$(mktemp -d)
COOKIE_JAR="$TMP_DIR/cookies.txt"
RESPONSE="$TMP_DIR/response.txt"

trap 'rm -rf "$TMP_DIR"; unset LOGIN_PASSWORD' EXIT

read -rp "Email for user1: " LOGIN_EMAIL
read -rsp "Password: " LOGIN_PASSWORD
echo

# Build login JSON safely using Node.js.
LOGIN_JSON=$(LOGIN_EMAIL="$LOGIN_EMAIL" LOGIN_PASSWORD="$LOGIN_PASSWORD" \
    node -e 'process.stdout.write(JSON.stringify({
        email: process.env.LOGIN_EMAIL,
        password: process.env.LOGIN_PASSWORD
    }))')

echo
echo "=== LOGIN ==="

LOGIN_STATUS=$(curl -sS -o "$RESPONSE" -w '%{http_code}' \
    -c "$COOKIE_JAR" \
    -H "Content-Type: application/json" \
    -X POST "$API/auth/login" \
    -d "$LOGIN_JSON")

unset LOGIN_PASSWORD LOGIN_JSON

if [ "$LOGIN_STATUS" != "200" ]; then
    echo "Login failed: HTTP $LOGIN_STATUS"
    cat "$RESPONSE"
    exit 1
fi

echo "PASS: Login successful"

if ! grep -q 'access_token' "$COOKIE_JAR"; then
    echo "FAIL: Access token cookie not found"
    exit 1
fi

echo "PASS: Access token captured"

# Run an HTTP test and compare its status code.
request() {
    local name="$1"
    local expected="$2"
    shift 2

    local status
    status=$(curl -sS -o "$RESPONSE" -w '%{http_code}' "$@")

    if [ "$status" = "$expected" ]; then
        echo "PASS: $name (HTTP $status)"
    else
        echo "FAIL: $name (expected $expected, got $status)"
    fi

    echo "Response:"
    cat "$RESPONSE"
    echo
    echo "--------------------------------"
}

echo
echo "=== USER PROFILE TESTS ==="

# 1. GET profile
request "GET profile" 200 \
    -b "$COOKIE_JAR" \
    "$API/me"

# 2. Empty body
request "Empty PATCH body" 400 \
    -b "$COOKIE_JAR" \
    -H "Content-Type: application/json" \
    -X PATCH "$API/me" \
    -d '{}'

# 3. Invalid badge color
request "Invalid badge color" 400 \
    -b "$COOKIE_JAR" \
    -H "Content-Type: application/json" \
    -X PATCH "$API/me" \
    -d '{"badgeColor":"not-a-color"}'

# 4. Whitespace-only bio
request "Whitespace-only bio" 200 \
    -b "$COOKIE_JAR" \
    -H "Content-Type: application/json" \
    -X PATCH "$API/me" \
    -d '{"bio":"   "}'

# 5. Explicit null bio
request "Explicit null bio" 200 \
    -b "$COOKIE_JAR" \
    -H "Content-Type: application/json" \
    -X PATCH "$API/me" \
    -d '{"bio":null}'

# 6. Duplicate username (admin belongs to another seed account)
request "Duplicate username" 409 \
    -b "$COOKIE_JAR" \
    -H "Content-Type: application/json" \
    -X PATCH "$API/me" \
    -d '{"username":"admin"}'

# 7. Unauthenticated request
request "Unauthenticated GET" 401 \
    "$API/me"

echo
echo "=== TESTS FINISHED ==="
