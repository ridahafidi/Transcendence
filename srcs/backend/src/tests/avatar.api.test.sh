
#!/bin/sh

set -eu

BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"
TEST_DIR="/tmp/avatar-api-test"
COOKIE_FILE="$TEST_DIR/cookies.txt"

EMAIL="${AVATAR_TEST_EMAIL:-avatar_test@example.com}"
PASSWORD="${AVATAR_TEST_PASSWORD:-}"

PASS_COUNT=0


PASS_COUNT=0

echo "================================"
echo " AVATAR HTTP API TESTS"
echo "================================"

# Validate configuration.
if [ -z "$PASSWORD" ]; then
    echo "[FAIL] AVATAR_TEST_PASSWORD is required."
    exit 1
fi

for command in curl node cmp; do
    if ! command -v "$command" >/dev/null 2>&1; then
        echo "[FAIL] Required command not found: $command"
        exit 1
    fi
done

mkdir -p "$TEST_DIR"

cleanup() {
    rm -rf "$TEST_DIR"
}

trap cleanup EXIT HUP INT TERM

pass() {
    echo "[PASS] $1"
    PASS_COUNT=$((PASS_COUNT + 1))
}

fail() {
    echo "[FAIL] $1"
    exit 1
}

# --------------------------------------------------
# 1. Authenticate
# --------------------------------------------------

LOGIN_STATUS=$(curl -sS \
    -o "$TEST_DIR/login.json" \
    -w "%{http_code}" \
    -c "$COOKIE_FILE" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" \
    "$BASE_URL/auth/login") || fail "Login request failed"

if [ "$LOGIN_STATUS" != "200" ]; then
    cat "$TEST_DIR/login.json"
    fail "Login returned HTTP $LOGIN_STATUS"
fi

[ -s "$COOKIE_FILE" ] || fail "Login did not produce a cookie file"

pass "Login and save authentication cookies"

# --------------------------------------------------
# 2. Generate genuine PNG images
# --------------------------------------------------

node --input-type=module <<'NODE'
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

function crc32(buffer) {
    let crc = 0xffffffff;

    for (const byte of buffer) {
        crc ^= byte;

        for (let i = 0; i < 8; i++) {
            crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
    }

    return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
    const name = Buffer.from(type);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);

    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));

    return Buffer.concat([length, name, data, checksum]);
}

function createPNG(filePath, pixels) {
    const signature = Buffer.from([
        137, 80, 78, 71, 13, 10, 26, 10
    ]);

    const header = Buffer.alloc(13);
    header.writeUInt32BE(2, 0);
    header.writeUInt32BE(2, 4);
    header[8] = 8;
    header[9] = 6;

    const imageData = Buffer.concat([
        Buffer.from([0, ...pixels.slice(0, 8)]),
        Buffer.from([0, ...pixels.slice(8, 16)])
    ]);

    writeFileSync(filePath, Buffer.concat([
        signature,
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(imageData)),
        chunk('IEND', Buffer.alloc(0))
    ]));
}

createPNG('/tmp/avatar-api-test/first.png', [
    255, 0, 0, 255, 0, 255, 0, 255,
    0, 0, 255, 255, 255, 255, 0, 255
]);

createPNG('/tmp/avatar-api-test/second.png', [
    0, 0, 0, 255, 255, 255, 255, 255,
    255, 0, 255, 255, 0, 255, 255, 255
]);

console.log('Generated two PNG images');
NODE

pass "Generate two PNG images"

# --------------------------------------------------
# 3. Upload first avatar
# --------------------------------------------------

STATUS=$(curl -sS \
    -o "$TEST_DIR/upload1.json" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    -F "avatar=@$TEST_DIR/first.png;type=image/png" \
    "$BASE_URL/me/avatar") || fail "First upload request failed"

if [ "$STATUS" != "201" ]; then
    cat "$TEST_DIR/upload1.json"
    fail "First upload returned HTTP $STATUS"
fi

pass "Upload first avatar"

# --------------------------------------------------
# 4. Retrieve and compare first avatar
# --------------------------------------------------

STATUS=$(curl -sS \
    -o "$TEST_DIR/retrieved1.png" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    "$BASE_URL/me/avatar") || fail "First retrieval request failed"

[ "$STATUS" = "200" ] || fail "First retrieval returned HTTP $STATUS"

cmp -s "$TEST_DIR/first.png" "$TEST_DIR/retrieved1.png" \
    || fail "Retrieved first avatar does not match uploaded image"

pass "Retrieve and compare first avatar"

# --------------------------------------------------
# 5. Replace avatar
# --------------------------------------------------

STATUS=$(curl -sS \
    -o "$TEST_DIR/upload2.json" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    -F "avatar=@$TEST_DIR/second.png;type=image/png" \
    "$BASE_URL/me/avatar") || fail "Replacement upload request failed"

if [ "$STATUS" != "201" ]; then
    cat "$TEST_DIR/upload2.json"
    fail "Replacement upload returned HTTP $STATUS"
fi

pass "Replace avatar"

# --------------------------------------------------
# 6. Retrieve and compare replacement
# --------------------------------------------------

STATUS=$(curl -sS \
    -o "$TEST_DIR/retrieved2.png" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    "$BASE_URL/me/avatar") || fail "Replacement retrieval request failed"

[ "$STATUS" = "200" ] || fail "Replacement retrieval returned HTTP $STATUS"

cmp -s "$TEST_DIR/second.png" "$TEST_DIR/retrieved2.png" \
    || fail "Retrieved replacement does not match uploaded image"

pass "Retrieve and compare replacement avatar"

# --------------------------------------------------
# 7. Delete avatar
# --------------------------------------------------

STATUS=$(curl -sS \
    -o "$TEST_DIR/delete.json" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    -X DELETE \
    "$BASE_URL/me/avatar") || fail "Delete request failed"

if [ "$STATUS" != "200" ]; then
    cat "$TEST_DIR/delete.json"
    fail "Delete returned HTTP $STATUS"
fi

pass "Delete avatar"

# --------------------------------------------------
# 8. Verify deleted avatar returns 404
# --------------------------------------------------

STATUS=$(curl -sS \
    -o "$TEST_DIR/after-delete.json" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    "$BASE_URL/me/avatar") || fail "Final retrieval request failed"

if [ "$STATUS" != "404" ]; then
    cat "$TEST_DIR/after-delete.json"
    fail "Expected HTTP 404 after deletion, received HTTP $STATUS"
fi

pass "Deleted avatar returns HTTP 404"

# --------------------------------------------------
# Summary
# --------------------------------------------------

echo ""
echo "================================"
echo " AVATAR API TESTS PASSED"
echo " Passed: $PASS_COUNT"
echo " Failed: 0"
echo "================================"
