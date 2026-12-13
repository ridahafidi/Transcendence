#!/bin/sh

set -eu

BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"
TEST_DIR="$(mktemp -d)"
COOKIE_FILE="$TEST_DIR/cookies.txt"
EMAIL="${FILE_TEST_EMAIL:-}"
PASSWORD="${FILE_TEST_PASSWORD:-}"
FILE_ID=""
WORKSPACE_FILE_ID=""
PASS_COUNT=0

echo "================================"
echo " GENERAL FILE HTTP API TESTS"
echo "================================"

if [ -z "$EMAIL" ] || [ -z "$PASSWORD" ]; then
    echo "[FAIL] FILE_TEST_EMAIL and FILE_TEST_PASSWORD are required."
    exit 1
fi

for command in curl node cmp dd; do
    if ! command -v "$command" >/dev/null 2>&1; then
        echo "[FAIL] Required command not found: $command"
        exit 1
    fi
done

cleanup() {
    if [ -n "$FILE_ID" ]; then
        curl -sS -b "$COOKIE_FILE" -X DELETE "$BASE_URL/files/$FILE_ID" >/dev/null || true
    fi
    if [ -n "$WORKSPACE_FILE_ID" ]; then
        curl -sS -b "$COOKIE_FILE" -X DELETE "$BASE_URL/files/$WORKSPACE_FILE_ID" >/dev/null || true
    fi
    rm -f \
        "$TEST_DIR/cookies.txt" \
        "$TEST_DIR/login.json" \
        "$TEST_DIR/sample.zip" \
        "$TEST_DIR/upload.json" \
        "$TEST_DIR/mine.json" \
        "$TEST_DIR/all.json" \
        "$TEST_DIR/downloaded.zip" \
        "$TEST_DIR/inline.json" \
        "$TEST_DIR/too-large.bin" \
        "$TEST_DIR/large.json" \
        "$TEST_DIR/delete.json" \
        "$TEST_DIR/not-found.json" \
        "$TEST_DIR/workspace-upload.json" \
        "$TEST_DIR/workspace-list.json"
    rmdir "$TEST_DIR"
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

STATUS=$(curl -sS \
    -o "$TEST_DIR/login.json" \
    -w "%{http_code}" \
    -c "$COOKIE_FILE" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" \
    "$BASE_URL/auth/login") || fail "Login request failed"

[ "$STATUS" = "200" ] || fail "Login returned HTTP $STATUS"
pass "Authenticate"

printf 'PK\003\004general-file-api-test' > "$TEST_DIR/sample.zip"
STATUS=$(curl -sS \
    -o "$TEST_DIR/upload.json" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    -F "file=@$TEST_DIR/sample.zip;type=application/zip" \
    "$BASE_URL/files") || fail "File upload request failed"

[ "$STATUS" = "201" ] || {
    cat "$TEST_DIR/upload.json"
    fail "ZIP upload returned HTTP $STATUS"
}
FILE_ID=$(node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).data.id)' "$TEST_DIR/upload.json")
pass "Upload a non-image ZIP file"

for SCOPE in mine all; do
    STATUS=$(curl -sS \
        -o "$TEST_DIR/$SCOPE.json" \
        -w "%{http_code}" \
        -b "$COOKIE_FILE" \
        "$BASE_URL/files?scope=$SCOPE&limit=100") || fail "File list request failed"
    [ "$STATUS" = "200" ] || fail "$SCOPE list returned HTTP $STATUS"
    node -e '
        const body = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
        if (!body.data.files.some((file) => file.id === process.argv[2])) process.exit(1);
    ' "$TEST_DIR/$SCOPE.json" "$FILE_ID" || fail "Uploaded file missing from $SCOPE list"
    pass "List uploaded file under scope=$SCOPE"
done

STATUS=$(curl -sS \
    -o "$TEST_DIR/downloaded.zip" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    "$BASE_URL/files/$FILE_ID") || fail "File download request failed"
[ "$STATUS" = "200" ] || fail "Download returned HTTP $STATUS"
cmp -s "$TEST_DIR/sample.zip" "$TEST_DIR/downloaded.zip" || fail "Downloaded bytes differ"
pass "Download and compare uploaded bytes"

STATUS=$(curl -sS \
    -o "$TEST_DIR/inline.json" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    "$BASE_URL/files/$FILE_ID?inline=true") || fail "Inline request failed"
[ "$STATUS" = "415" ] || fail "ZIP inline request returned HTTP $STATUS instead of 415"
pass "Reject inline preview for ZIP"

dd if=/dev/zero of="$TEST_DIR/too-large.bin" bs=1M count=11 2>/dev/null
STATUS=$(curl -sS \
    -o "$TEST_DIR/large.json" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    -F "file=@$TEST_DIR/too-large.bin" \
    "$BASE_URL/files") || fail "Oversized upload request failed"
[ "$STATUS" = "413" ] || fail "Oversized upload returned HTTP $STATUS instead of 413"
pass "Enforce 10 MiB upload limit"

STATUS=$(curl -sS \
    -o "$TEST_DIR/delete.json" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    -X DELETE \
    "$BASE_URL/files/$FILE_ID") || fail "File deletion request failed"
[ "$STATUS" = "204" ] || fail "Delete returned HTTP $STATUS"
DELETED_FILE_ID="$FILE_ID"
FILE_ID=""
pass "Delete uploaded file"

STATUS=$(curl -sS \
    -o "$TEST_DIR/not-found.json" \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    "$BASE_URL/files/$DELETED_FILE_ID") || fail "Deleted-file lookup failed"
[ "$STATUS" = "404" ] || fail "Deleted file lookup returned HTTP $STATUS instead of 404"
pass "Return 404 for deleted file"

if [ -n "${FILE_TEST_WORKSPACE_ID:-}" ]; then
    STATUS=$(curl -sS \
        -o "$TEST_DIR/workspace-upload.json" \
        -w "%{http_code}" \
        -b "$COOKIE_FILE" \
        -F "file=@$TEST_DIR/sample.zip;type=application/zip" \
        -F "workspaceId=$FILE_TEST_WORKSPACE_ID" \
        "$BASE_URL/files") || fail "Workspace upload request failed"
    [ "$STATUS" = "201" ] || {
        cat "$TEST_DIR/workspace-upload.json"
        fail "Workspace upload returned HTTP $STATUS"
    }
    WORKSPACE_FILE_ID=$(node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).data.id)' "$TEST_DIR/workspace-upload.json")

    STATUS=$(curl -sS \
        -o "$TEST_DIR/workspace-list.json" \
        -w "%{http_code}" \
        -b "$COOKIE_FILE" \
        "$BASE_URL/files?scope=workspace&workspaceId=$FILE_TEST_WORKSPACE_ID") || fail "Workspace list request failed"
    [ "$STATUS" = "200" ] || fail "Workspace list returned HTTP $STATUS"
    node -e '
        const body = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
        if (!body.data.files.some((file) => file.id === process.argv[2])) process.exit(1);
    ' "$TEST_DIR/workspace-list.json" "$WORKSPACE_FILE_ID" || fail "Workspace file missing from its list"
    pass "Upload and list a workspace file"
fi

echo ""
echo "GENERAL FILE API TESTS PASSED ($PASS_COUNT checks)"
