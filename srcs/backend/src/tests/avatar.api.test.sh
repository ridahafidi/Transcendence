
#!/bin/sh

set -eu

BASE_URL="http://localhost:3000/api/v1"
COOKIE_FILE="./cookies.txt"

mkdir -p /tmp/avatar-api-test

echo "================================"
echo " AVATAR HTTP API TESTS"
echo "================================"

if [ ! -f "$COOKIE_FILE" ]; then
    echo "[FAIL] cookies.txt not found. Log in first and save your cookies."
    exit 1
fi

# Generate two genuine PNG images.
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
    header[10] = 0;
    header[11] = 0;
    header[12] = 0;

    const imageData = Buffer.concat([
        Buffer.from([0, ...pixels.slice(0, 8)]),
        Buffer.from([0, ...pixels.slice(8, 16)])
    ]);

    const png = Buffer.concat([
        signature,
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(imageData)),
        chunk('IEND', Buffer.alloc(0))
    ]);

    writeFileSync(filePath, png);
}

createPNG('/tmp/avatar-api-test/first.png', [
    255, 0, 0, 255, 0, 255, 0, 255,
    0, 0, 255, 255, 255, 255, 0, 255
]);

createPNG('/tmp/avatar-api-test/second.png', [
    0, 0, 0, 255, 255, 255, 255, 255,
    255, 0, 255, 255, 0, 255, 255, 255
]);

console.log('[PASS] Generated two valid PNG images');
NODE

# Upload first avatar.
STATUS=$(curl -sS -o /tmp/avatar-api-test/upload1.json \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    -F "avatar=@/tmp/avatar-api-test/first.png;type=image/png" \
    "$BASE_URL/me/avatar")

[ "$STATUS" = "201" ] || {
    cat /tmp/avatar-api-test/upload1.json
    echo "[FAIL] First upload: HTTP $STATUS"
    exit 1
}
echo "[PASS] Upload first avatar"

# Retrieve first avatar.
STATUS=$(curl -sS -o /tmp/avatar-api-test/retrieved1.png \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    "$BASE_URL/me/avatar")

[ "$STATUS" = "200" ] || {
    echo "[FAIL] First retrieval: HTTP $STATUS"
    exit 1
}

cmp -s /tmp/avatar-api-test/first.png /tmp/avatar-api-test/retrieved1.png
echo "[PASS] Retrieve and compare first avatar"

# Upload replacement.
STATUS=$(curl -sS -o /tmp/avatar-api-test/upload2.json \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    -F "avatar=@/tmp/avatar-api-test/second.png;type=image/png" \
    "$BASE_URL/me/avatar")

[ "$STATUS" = "201" ] || {
    cat /tmp/avatar-api-test/upload2.json
    echo "[FAIL] Replacement upload: HTTP $STATUS"
    exit 1
}
echo "[PASS] Replace avatar"

# Retrieve replacement.
STATUS=$(curl -sS -o /tmp/avatar-api-test/retrieved2.png \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    "$BASE_URL/me/avatar")

[ "$STATUS" = "200" ] || {
    echo "[FAIL] Replacement retrieval: HTTP $STATUS"
    exit 1
}

cmp -s /tmp/avatar-api-test/second.png /tmp/avatar-api-test/retrieved2.png
echo "[PASS] Retrieve and compare replacement avatar"

# Delete avatar.
STATUS=$(curl -sS -o /tmp/avatar-api-test/delete.json \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    -X DELETE \
    "$BASE_URL/me/avatar")

[ "$STATUS" = "200" ] || {
    cat /tmp/avatar-api-test/delete.json
    echo "[FAIL] Delete avatar: HTTP $STATUS"
    exit 1
}
echo "[PASS] Delete avatar"

# Verify avatar no longer exists.
STATUS=$(curl -sS -o /tmp/avatar-api-test/after-delete.json \
    -w "%{http_code}" \
    -b "$COOKIE_FILE" \
    "$BASE_URL/me/avatar")

[ "$STATUS" = "404" ] || {
    echo "[FAIL] Expected 404 after deletion, received HTTP $STATUS"
    exit 1
}
echo "[PASS] Verify deleted avatar returns 404"

echo ""
echo "================================"
echo " ALL AVATAR API TESTS PASSED"
echo "================================"
