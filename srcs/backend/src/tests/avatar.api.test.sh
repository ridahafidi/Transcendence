
#!/bin/sh

set -eu

BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"
TEST_DIR="$(mktemp -d)"

EMAIL="${FILE_TEST_EMAIL:-}"
PASSWORD="${FILE_TEST_PASSWORD:-}"

WORKSPACE_ID="${FILE_TEST_WORKSPACE_ID:-}"
MEMBER_EMAIL="${FILE_TEST_MEMBER_EMAIL:-}"
MEMBER_PASSWORD="${FILE_TEST_MEMBER_PASSWORD:-}"
PRIVILEGED_EMAIL="${FILE_TEST_PRIVILEGED_EMAIL:-}"
PRIVILEGED_PASSWORD="${FILE_TEST_PRIVILEGED_PASSWORD:-}"
NON_MEMBER_EMAIL="${FILE_TEST_NON_MEMBER_EMAIL:-}"
NON_MEMBER_PASSWORD="${FILE_TEST_NON_MEMBER_PASSWORD:-}"

PRIMARY_COOKIE="$TEST_DIR/primary.cookies"
MEMBER_COOKIE="$TEST_DIR/member.cookies"
PRIVILEGED_COOKIE="$TEST_DIR/privileged.cookies"
NON_MEMBER_COOKIE="$TEST_DIR/non-member.cookies"

PRIVATE_FILE_ID=""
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

pass() {
    echo "[PASS] $1"
    PASS_COUNT=$((PASS_COUNT + 1))
}

fail() {
    echo "[FAIL] $1"
    exit 1
}

login() {
    login_email="$1"
    login_password="$2"
    cookie_file="$3"
    response_file="$4"

    status=$(curl -sS \
        -o "$response_file" \
        -w "%{http_code}" \
        -c "$cookie_file" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"$login_email\",\"password\":\"$login_password\"}" \
        "$BASE_URL/auth/login") || fail "Login request failed"

    [ "$status" = "200" ] || {
        cat "$response_file"
        fail "Login returned HTTP $status"
    }
}

get_file_id() {
    node -e '
        const body = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
        if (!body.data || !body.data.id) process.exit(1);
        process.stdout.write(String(body.data.id));
    ' "$1"
}

contains_file() {
    node -e '
        const body = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
        const id = process.argv[2];
        if (!body.data || !Array.isArray(body.data.files)) process.exit(1);
        if (!body.data.files.some((file) => String(file.id) === id)) process.exit(1);
    ' "$1" "$2"
}

cleanup() {
    if [ -n "$WORKSPACE_FILE_ID" ]; then
        if [ -f "$PRIVILEGED_COOKIE" ]; then
            curl -sS -b "$PRIVILEGED_COOKIE" \
                -X DELETE "$BASE_URL/files/$WORKSPACE_FILE_ID" >/dev/null || true
        fi
        if [ -f "$PRIMARY_COOKIE" ]; then
            curl -sS -b "$PRIMARY_COOKIE" \
                -X DELETE "$BASE_URL/files/$WORKSPACE_FILE_ID" >/dev/null || true
        fi
    fi

    if [ -n "$PRIVATE_FILE_ID" ] && [ -f "$PRIMARY_COOKIE" ]; then
        curl -sS -b "$PRIMARY_COOKIE" \
            -X DELETE "$BASE_URL/files/$PRIVATE_FILE_ID" >/dev/null || true
    fi

    rm -rf "$TEST_DIR"
}
trap cleanup EXIT HUP INT TERM

# ---------------------------------------------------------
# 1. Authenticate the primary test user
# ---------------------------------------------------------

login "$EMAIL" "$PASSWORD" "$PRIMARY_COOKIE" "$TEST_DIR/login.json"
pass "Authenticate primary test user"

# ---------------------------------------------------------
# 2. Private file upload
# ---------------------------------------------------------

printf 'PK\003\004general-file-api-test' > "$TEST_DIR/sample.zip"

STATUS=$(curl -sS \
    -o "$TEST_DIR/upload.json" \
    -w "%{http_code}" \
    -b "$PRIMARY_COOKIE" \
    -F "file=@$TEST_DIR/sample.zip;type=application/zip" \
    "$BASE_URL/files") || fail "Private upload request failed"

[ "$STATUS" = "201" ] || {
    cat "$TEST_DIR/upload.json"
    fail "Private ZIP upload returned HTTP $STATUS"
}

PRIVATE_FILE_ID=$(get_file_id "$TEST_DIR/upload.json") \
    || fail "Upload response did not contain data.id"

pass "Upload a private ZIP file"

# ---------------------------------------------------------
# 3. Private file listing and pagination
# ---------------------------------------------------------

for SCOPE in mine all; do
    STATUS=$(curl -sS \
        -o "$TEST_DIR/$SCOPE.json" \
        -w "%{http_code}" \
        -b "$PRIMARY_COOKIE" \
        "$BASE_URL/files?scope=$SCOPE&limit=100") \
        || fail "$SCOPE list request failed"

    [ "$STATUS" = "200" ] || fail "$SCOPE list returned HTTP $STATUS"

    contains_file "$TEST_DIR/$SCOPE.json" "$PRIVATE_FILE_ID" \
        || fail "Private file missing from scope=$SCOPE"

    pass "List private file under scope=$SCOPE"
done

STATUS=$(curl -sS \
    -o "$TEST_DIR/pagination.json" \
    -w "%{http_code}" \
    -b "$PRIMARY_COOKIE" \
    "$BASE_URL/files?page=1&limit=10") \
    || fail "Paginated list request failed"

[ "$STATUS" = "200" ] || fail "Paginated list returned HTTP $STATUS"
pass "Accept valid pagination parameters"

STATUS=$(curl -sS \
    -o "$TEST_DIR/invalid-limit.json" \
    -w "%{http_code}" \
    -b "$PRIMARY_COOKIE" \
    "$BASE_URL/files?limit=101") \
    || fail "Invalid pagination request failed"

[ "$STATUS" = "400" ] || fail "Invalid limit returned HTTP $STATUS instead of 400"
pass "Reject a page limit greater than 100"

STATUS=$(curl -sS \
    -o "$TEST_DIR/invalid-scope.json" \
    -w "%{http_code}" \
    -b "$PRIMARY_COOKIE" \
    "$BASE_URL/files?scope=invalid") \
    || fail "Invalid scope request failed"

[ "$STATUS" = "400" ] || fail "Invalid scope returned HTTP $STATUS instead of 400"
pass "Reject an invalid file scope"

# ---------------------------------------------------------
# 4. Download and inline preview
# ---------------------------------------------------------

STATUS=$(curl -sS \
    -o "$TEST_DIR/downloaded.zip" \
    -w "%{http_code}" \
    -b "$PRIMARY_COOKIE" \
    "$BASE_URL/files/$PRIVATE_FILE_ID") \
    || fail "File download request failed"

[ "$STATUS" = "200" ] || fail "Download returned HTTP $STATUS"

cmp -s "$TEST_DIR/sample.zip" "$TEST_DIR/downloaded.zip" \
    || fail "Downloaded bytes differ from uploaded bytes"

pass "Download and compare original file bytes"

STATUS=$(curl -sS \
    -o "$TEST_DIR/inline.json" \
    -w "%{http_code}" \
    -b "$PRIMARY_COOKIE" \
    "$BASE_URL/files/$PRIVATE_FILE_ID?inline=true") \
    || fail "Inline preview request failed"

[ "$STATUS" = "415" ] || fail "ZIP inline preview returned HTTP $STATUS instead of 415"
pass "Reject inline preview for ZIP"

# ---------------------------------------------------------
# 5. Upload validation and size limit
# ---------------------------------------------------------

dd if=/dev/zero of="$TEST_DIR/too-large.bin" bs=1M count=11 2>/dev/null

STATUS=$(curl -sS \
    -o "$TEST_DIR/large.json" \
    -w "%{http_code}" \
    -b "$PRIMARY_COOKIE" \
    -F "file=@$TEST_DIR/too-large.bin" \
    "$BASE_URL/files") \
    || fail "Oversized upload request failed"

[ "$STATUS" = "413" ] || fail "Oversized upload returned HTTP $STATUS instead of 413"
pass "Reject uploads larger than 10 MiB"

# ---------------------------------------------------------
# 6. Private file deletion
# ---------------------------------------------------------

STATUS=$(curl -sS \
    -o "$TEST_DIR/delete.json" \
    -w "%{http_code}" \
    -b "$PRIMARY_COOKIE" \
    -X DELETE \
    "$BASE_URL/files/$PRIVATE_FILE_ID") \
    || fail "Private file deletion request failed"

[ "$STATUS" = "204" ] || fail "Private file deletion returned HTTP $STATUS"

DELETED_PRIVATE_FILE_ID="$PRIVATE_FILE_ID"
PRIVATE_FILE_ID=""

pass "Delete own private file"

STATUS=$(curl -sS \
    -o "$TEST_DIR/not-found.json" \
    -w "%{http_code}" \
    -b "$PRIMARY_COOKIE" \
    "$BASE_URL/files/$DELETED_PRIVATE_FILE_ID") \
    || fail "Deleted-file lookup failed"

[ "$STATUS" = "404" ] || fail "Deleted file lookup returned HTTP $STATUS instead of 404"
pass "Return 404 for a deleted file"

# ---------------------------------------------------------
# 7. Optional workspace authorization integration tests
#
# Fixture requirements:
# - Primary user: MEMBER of the workspace.
# - Member account: another MEMBER of the workspace.
# - Privileged account: OWNER or MODERATOR of the workspace.
# - Non-member account: not a member of the workspace.
# ---------------------------------------------------------

WORKSPACE_TEST_CONFIGURED=false

if [ -n "$WORKSPACE_ID" ] &&
   [ -n "$MEMBER_EMAIL" ] && [ -n "$MEMBER_PASSWORD" ] &&
   [ -n "$PRIVILEGED_EMAIL" ] && [ -n "$PRIVILEGED_PASSWORD" ] &&
   [ -n "$NON_MEMBER_EMAIL" ] && [ -n "$NON_MEMBER_PASSWORD" ]; then
    WORKSPACE_TEST_CONFIGURED=true
fi

if [ "$WORKSPACE_TEST_CONFIGURED" = true ]; then
    login "$MEMBER_EMAIL" "$MEMBER_PASSWORD" \
        "$MEMBER_COOKIE" "$TEST_DIR/member-login.json"
    login "$PRIVILEGED_EMAIL" "$PRIVILEGED_PASSWORD" \
        "$PRIVILEGED_COOKIE" "$TEST_DIR/privileged-login.json"
    login "$NON_MEMBER_EMAIL" "$NON_MEMBER_PASSWORD" \
        "$NON_MEMBER_COOKIE" "$TEST_DIR/non-member-login.json"

    pass "Authenticate workspace member, privileged user, and non-member"

    # Primary user uploads a workspace file.
    STATUS=$(curl -sS \
        -o "$TEST_DIR/workspace-upload.json" \
        -w "%{http_code}" \
        -b "$PRIMARY_COOKIE" \
        -F "file=@$TEST_DIR/sample.zip;type=application/zip" \
        -F "workspaceId=$WORKSPACE_ID" \
        "$BASE_URL/files") || fail "Workspace upload request failed"

    [ "$STATUS" = "201" ] || {
        cat "$TEST_DIR/workspace-upload.json"
        fail "Workspace upload returned HTTP $STATUS"
    }

    WORKSPACE_FILE_ID=$(get_file_id "$TEST_DIR/workspace-upload.json") \
        || fail "Workspace upload response did not contain data.id"

    pass "Upload a file to a workspace"

    # Workspace scope listing.
    STATUS=$(curl -sS \
        -o "$TEST_DIR/workspace-list.json" \
        -w "%{http_code}" \
        -b "$PRIMARY_COOKIE" \
        "$BASE_URL/files?scope=workspace&workspaceId=$WORKSPACE_ID") \
        || fail "Workspace list request failed"

    [ "$STATUS" = "200" ] || fail "Workspace list returned HTTP $STATUS"

    contains_file "$TEST_DIR/workspace-list.json" "$WORKSPACE_FILE_ID" \
        || fail "Workspace file missing from workspace list"

    pass "List files in a workspace"

    # Another workspace member can list and download.
    STATUS=$(curl -sS \
        -o "$TEST_DIR/member-list.json" \
        -w "%{http_code}" \
        -b "$MEMBER_COOKIE" \
        "$BASE_URL/files?scope=workspace&workspaceId=$WORKSPACE_ID") \
        || fail "Member workspace list request failed"

    [ "$STATUS" = "200" ] || fail "Member workspace list returned HTTP $STATUS"

    contains_file "$TEST_DIR/member-list.json" "$WORKSPACE_FILE_ID" \
        || fail "Workspace member cannot see uploaded file"

    pass "Allow another workspace member to list the file"

    STATUS=$(curl -sS \
        -o "$TEST_DIR/member-download.zip" \
        -w "%{http_code}" \
        -b "$MEMBER_COOKIE" \
        "$BASE_URL/files/$WORKSPACE_FILE_ID") \
        || fail "Member download request failed"

    [ "$STATUS" = "200" ] || fail "Member download returned HTTP $STATUS"

    cmp -s "$TEST_DIR/sample.zip" "$TEST_DIR/member-download.zip" \
        || fail "Member downloaded different file bytes"

    pass "Allow another workspace member to download the file"

    # A non-member cannot upload into the workspace.
    STATUS=$(curl -sS \
        -o "$TEST_DIR/non-member-upload.json" \
        -w "%{http_code}" \
        -b "$NON_MEMBER_COOKIE" \
        -F "file=@$TEST_DIR/sample.zip;type=application/zip" \
        -F "workspaceId=$WORKSPACE_ID" \
        "$BASE_URL/files") \
        || fail "Non-member upload request failed"

    [ "$STATUS" = "403" ] || fail "Non-member upload returned HTTP $STATUS instead of 403"
    pass "Reject workspace upload by a non-member"

    # A non-member cannot list this specific workspace.
    STATUS=$(curl -sS \
        -o "$TEST_DIR/non-member-list.json" \
        -w "%{http_code}" \
        -b "$NON_MEMBER_COOKIE" \
        "$BASE_URL/files?scope=workspace&workspaceId=$WORKSPACE_ID") \
        || fail "Non-member workspace list request failed"

    [ "$STATUS" = "403" ] || fail "Non-member workspace list returned HTTP $STATUS instead of 403"
    pass "Reject workspace listing by a non-member"

    # A non-member cannot download the workspace file.
    STATUS=$(curl -sS \
        -o "$TEST_DIR/non-member-download.json" \
        -w "%{http_code}" \
        -b "$NON_MEMBER_COOKIE" \
        "$BASE_URL/files/$WORKSPACE_FILE_ID") \
        || fail "Non-member download request failed"

    [ "$STATUS" = "404" ] || fail "Non-member download returned HTTP $STATUS instead of 404"
    pass "Hide workspace file from a non-member"

    # A non-member cannot delete the workspace file.
    STATUS=$(curl -sS \
        -o "$TEST_DIR/non-member-delete.json" \
        -w "%{http_code}" \
        -b "$NON_MEMBER_COOKIE" \
        -X DELETE \
        "$BASE_URL/files/$WORKSPACE_FILE_ID") \
        || fail "Non-member delete request failed"

    [ "$STATUS" = "404" ] || fail "Non-member delete returned HTTP $STATUS instead of 404"
    pass "Reject deletion attempt by a non-member"

    # A regular member who did not upload the file cannot delete it.
    STATUS=$(curl -sS \
        -o "$TEST_DIR/member-delete.json" \
        -w "%{http_code}" \
        -b "$MEMBER_COOKIE" \
        -X DELETE \
        "$BASE_URL/files/$WORKSPACE_FILE_ID") \
        || fail "Regular member delete request failed"

    [ "$STATUS" = "403" ] || fail "Regular member delete returned HTTP $STATUS instead of 403"
    pass "Reject deletion by a regular member who is not the uploader"

    # Workspace owner/moderator can delete another member's file.
    STATUS=$(curl -sS \
        -o "$TEST_DIR/privileged-delete.json" \
        -w "%{http_code}" \
        -b "$PRIVILEGED_COOKIE" \
        -X DELETE \
        "$BASE_URL/files/$WORKSPACE_FILE_ID") \
        || fail "Privileged delete request failed"

    [ "$STATUS" = "204" ] || fail "Owner/moderator delete returned HTTP $STATUS"

    WORKSPACE_FILE_ID=""
    pass "Allow workspace owner/moderator to delete another member's file"

    echo "[INFO] Workspace authorization tests completed."
else
    echo "[SKIP] Workspace authorization matrix."
    echo "       Configure FILE_TEST_WORKSPACE_ID and all three role accounts to run it."
fi

echo ""
echo "GENERAL FILE API TESTS PASSED ($PASS_COUNT checks)"
