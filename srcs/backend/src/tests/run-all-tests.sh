#!/bin/sh

set -u

TEST_DIR="$(dirname "$0")"

TESTS="
local-storage.test.ts
file.repository.test.ts
file.storage-paths.test.ts
avatar.service.test.ts
avatar.api.test.sh
files.api.test.sh
refresh-token.test.ts
refresh-token.http.test.ts
user-settings.integration.sh
test-user-profile.sh
demo-backend.sh
"

PASSED=0
FAILED=0

echo "=================================="
echo "       BACKEND TEST SUITE"
echo "=================================="

for TEST in $TESTS; do
    echo ""
    echo "----------------------------------"
    echo "Running: $TEST"
    echo "----------------------------------"

    if [ ! -f "$TEST_DIR/$TEST" ]; then
        echo "SKIPPED: File not found"
        FAILED=$((FAILED + 1))
        continue
    fi

    case "$TEST" in
        *.ts)
            if npx tsx "$TEST_DIR/$TEST"; then
                PASSED=$((PASSED + 1))
                echo "PASSED: $TEST"
            else
                FAILED=$((FAILED + 1))
                echo "FAILED: $TEST"
            fi
            ;;
            *.sh)
                if bash "$TEST_DIR/$TEST"; then
                PASSED=$((PASSED + 1))
                echo "PASSED: $TEST"
            else
                FAILED=$((FAILED + 1))
                echo "FAILED: $TEST"
            fi
            ;;
    esac
done

echo ""
echo "=================================="
echo "           TEST SUMMARY"
echo "=================================="
echo "Passed: $PASSED"
echo "Failed: $FAILED"
echo "=================================="

if [ "$FAILED" -gt 0 ]; then
    exit 1
fi

exit 0