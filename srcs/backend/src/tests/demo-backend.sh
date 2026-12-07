#!/bin/bash

set -u

BASE_URL="${BASE_URL:-http://localhost:3000}"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

FAILED=0

run_test() {
    local description="$1"
    local endpoint="$2"
    local expected_status="$3"

    echo ""
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}TEST: $description${NC}"
    echo -e "${BLUE}GET $endpoint${NC}"
    echo -e "${BLUE}========================================${NC}"

    local response
    local status

    if ! response=$(curl -sS -i "$BASE_URL$endpoint"); then
        echo -e "${RED}FAIL: Could not connect to backend${NC}"
        FAILED=$((FAILED + 1))
        return
    fi

    status=$(printf '%s\n' "$response" | head -n 1 | awk '{print $2}')

    echo "$response"

    if [ "$status" = "$expected_status" ]; then
        echo -e "${GREEN}PASS: HTTP $status${NC}"
    else
        echo -e "${RED}FAIL: Expected $expected_status, received $status${NC}"
        FAILED=$((FAILED + 1))
    fi
}

echo "=========================================="
echo "       TRANSCENDENCE BACKEND DEMO"
echo "=========================================="

run_test "Backend health check" "/health" "200"
run_test "Database connectivity" "/health/db" "200"
run_test "Unknown endpoint - 404 handling" "/does-not-exist" "404"

echo ""
echo "=========================================="
echo "             DEMO FINISHED"
echo "=========================================="

if [ "$FAILED" -gt 0 ]; then
    echo -e "${RED}Failed: $FAILED${NC}"
    exit 1
fi

echo -e "${GREEN}All demo tests passed.${NC}"
exit 0