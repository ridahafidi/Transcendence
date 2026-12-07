
#!/usr/bin/env bash

set -Eeuo pipefail

# ============================================================
# BE-03 USER SETTINGS INTEGRATION TESTS
#
# Self-contained integration test runner.
#
# Features:
# - Runs from WSL/host or inside backend container.
# - No separate TypeScript test file.
# - Uses existing Node.js, pg and dotenv dependencies.
# - Detailed HTTP request/response logging.
# - Expected vs received HTTP status.
# - Sensitive values redacted from logs.
# - Snapshots and restores user1 and refresh tokens.
# - Verifies exact database restoration.
#
# Host API:      http://localhost:8080
# Container API: http://host.docker.internal:8080
# ============================================================

SERVICE="backend"

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
PROJECT_ROOT="$(cd -- "$BACKEND_DIR/../.." && pwd)"

log() {
    printf '\n\033[1;34m%s\033[0m\n' "$1"
}

success() {
    printf '\033[1;32m[OK]\033[0m %s\n' "$1"
}

error() {
    printf '\033[1;31m[ERROR]\033[0m %s\n' "$1" >&2
}

die() {
    error "$1"
    exit 1
}

# ============================================================
# ENVIRONMENT DETECTION
# ============================================================

IN_CONTAINER=false

if [[ -f /.dockerenv ]]; then
    IN_CONTAINER=true
fi

log "BE-03 USER SETTINGS INTEGRATION TESTS"

if [[ "$IN_CONTAINER" == false ]]; then

    command -v docker >/dev/null 2>&1 ||
        die "Docker is not available in PATH."

    docker compose version >/dev/null 2>&1 ||
        die "Docker Compose is not available."

    [[ -f "$PROJECT_ROOT/docker-compose.yml" ]] ||
        die "docker-compose.yml not found at $PROJECT_ROOT"

    cd "$PROJECT_ROOT"

    if ! docker compose ps --status running --services |
        grep -qx "$SERVICE"; then
        die "Backend container is not running. Start it with: docker compose up -d backend"
    fi

    success "Host environment detected."
    success "Backend container is running."

else

    success "Backend container environment detected."

fi

# ============================================================
# NODE.JS INTEGRATION TEST RUNNER
# ============================================================

NODE_SCRIPT="$(cat <<'NODE'

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const { Pool } = require('pg');

// ------------------------------------------------------------
// Environment
// ------------------------------------------------------------

require('dotenv').config({ path: '/app/.env' });

const USERNAME = 'user1';

const PASSWORD =
    process.env.TEST_PASSWORD ||
    process.env.SEED_PASSWORD;

const INSIDE_CONTAINER = fs.existsSync('/.dockerenv');

const BASE_URL =
    process.env.BASE_URL ||
    (INSIDE_CONTAINER
        ? 'http://host.docker.internal:8080'
        : 'http://localhost:8080');

if (!PASSWORD) {
    console.error('[ERROR] Seed password is missing.');
    console.error('[ERROR] Define SEED_PASSWORD in /app/.env.');
    process.exit(1);
}

// ------------------------------------------------------------
// Database connection
// ------------------------------------------------------------

const pool = new Pool({
    host: process.env.POSTGRES_HOST,
    port: Number(process.env.POSTGRES_PORT || 5432),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_NAME || process.env.POSTGRES_DB,
});

// ------------------------------------------------------------
// Test data
// ------------------------------------------------------------

const randomId = crypto.randomBytes(6).toString('hex');

const TEMP_USERNAME = `it_${randomId}`;
const TEMP_EMAIL = `user1.it.${randomId}@example.test`;

const NEW_PASSWORD =
    `Integration-${crypto.randomBytes(16).toString('hex')}!`;

const results = [];

let snapshot = null;
let cookieJar = new Map();
let currentEmail = null;
let activeTestName = 'Initialization';

// ============================================================
// LOGGING HELPERS
// ============================================================

function section(title) {
    console.log('\n' + '='.repeat(72));
    console.log(` ${title}`);
    console.log('='.repeat(72));
}

function sanitize(value) {
    if (Array.isArray(value)) {
        return value.map(sanitize);
    }

    if (value && typeof value === 'object') {
        const result = {};

        for (const [key, item] of Object.entries(value)) {
            if (
                /password|token|secret|authorization|cookie|private.?key/i.test(key)
            ) {
                result[key] = '[REDACTED]';
            } else {
                result[key] = sanitize(item);
            }
        }

        return result;
    }

    return value;
}

function pretty(value) {
    if (value === undefined) {
        return '(none)';
    }

    return JSON.stringify(sanitize(value), null, 2);
}

function printIndented(value) {
    console.log(
        pretty(value)
            .split('\n')
            .map(line => `    ${line}`)
            .join('\n')
    );
}

function logRequest(method, url, headers, body) {
    console.log('\n  +-------------------- REQUEST --------------------+');

    console.log(`  Method: ${method}`);
    console.log(`  URL:    ${url}`);

    console.log('  Headers:');
    printIndented(headers);

    console.log('  Body:');

    if (body === undefined) {
        console.log('    (empty)');
    } else {
        printIndented(body);
    }

    console.log('  +-------------------------------------------------+');
}

function logResponse(response) {
    console.log('\n  +-------------------- RESPONSE -------------------+');

    console.log(`  HTTP Status: ${response.status}`);

    console.log('  Response body:');
    printIndented(response.data);

    console.log('  +-------------------------------------------------+');
}

function expectStatus(response, expected, description) {
    console.log('\n  [STATUS ASSERTION]');

    console.log(`  Description: ${description}`);
    console.log(`  Expected:    HTTP ${expected}`);
    console.log(`  Received:    HTTP ${response.status}`);

    if (response.status !== expected) {
        throw new Error(
            `${description}: expected HTTP ${expected}, received HTTP ${response.status}.`
        );
    }

    console.log('  Assertion:   PASSED');
}

// ============================================================
// COOKIE HANDLING
// ============================================================

function updateCookies(response) {
    let cookies = [];

    if (typeof response.headers.getSetCookie === 'function') {
        cookies = response.headers.getSetCookie();
    } else {
        const header = response.headers.get('set-cookie');

        if (header) {
            cookies = [header];
        }
    }

    for (const cookie of cookies) {
        const firstPart = cookie.split(';')[0];
        const separator = firstPart.indexOf('=');

        if (separator === -1) {
            continue;
        }

        const name = firstPart.slice(0, separator).trim();
        const value = firstPart.slice(separator + 1).trim();

        if (!value || /max-age=0/i.test(cookie)) {
            cookieJar.delete(name);
        } else {
            cookieJar.set(name, value);
        }
    }
}

// ============================================================
// HTTP REQUEST HELPER
// ============================================================

async function request(
    path,
    method = 'GET',
    body = undefined,
    authenticated = true
) {
    const url = `${BASE_URL}${path}`;

    const headers = {
        Accept: 'application/json',
    };

    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    if (authenticated && cookieJar.size > 0) {
        headers.Cookie = [...cookieJar.entries()]
            .map(([name, value]) => `${name}=${value}`)
            .join('; ');
    }

    console.log(`\n  Test: ${activeTestName}`);

    logRequest(method, url, headers, body);

    let response;

    try {
        response = await fetch(url, {
            method,
            headers,
            body: body === undefined
                ? undefined
                : JSON.stringify(body),
        });

    } catch (error) {
        console.error('\n  [NETWORK ERROR]');
        console.error(`  ${error.message}`);
        throw error;
    }

    updateCookies(response);

    const text = await response.text();

    let data = null;

    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = text;
    }

    const result = {
        status: response.status,
        data,
    };

    logResponse(result);

    return result;
}

// ============================================================
// TEST REPORTING
// ============================================================

async function test(name, callback) {
    activeTestName = name;

    section(`TEST: ${name}`);

    try {
        await callback();

        results.push({
            name,
            passed: true,
        });

        console.log('\n  RESULT: [PASS]');

    } catch (error) {
        results.push({
            name,
            passed: false,
        });

        console.error('\n  RESULT: [FAIL]');
        console.error(`  Reason: ${error.message}`);
    }
}

// ============================================================
// AUTHENTICATION
// ============================================================

async function login(email, password) {
    return request(
        '/api/v1/auth/login',
        'POST',
        {
            email,
            password,
        },
        false
    );
}

// ============================================================
// DATABASE SNAPSHOT
// ============================================================

async function createSnapshot() {
    section('DATABASE SNAPSHOT');

    console.log('[DATABASE] Reading original user record...');

    const userResult = await pool.query(
        `
        SELECT to_jsonb(u) AS snapshot
        FROM users u
        WHERE u.username = $1
        `,
        [USERNAME]
    );

    if (userResult.rowCount !== 1) {
        throw new Error(
            `Expected exactly one user named ${USERNAME}. Found: ${userResult.rowCount}`
        );
    }

    const user = userResult.rows[0].snapshot;

    console.log('[DATABASE] Reading original refresh tokens...');

    const tokensResult = await pool.query(
        `
        SELECT COALESCE(
            json_agg(to_jsonb(rt) ORDER BY rt.id),
            '[]'::json
        ) AS snapshot
        FROM refresh_tokens rt
        WHERE rt.user_id = $1
        `,
        [user.id]
    );

    console.log('[DATABASE] Reading admin account for duplicate tests...');

    const adminResult = await pool.query(
        `
        SELECT username, email
        FROM users
        WHERE username = 'admin'
        `
    );

    if (adminResult.rowCount !== 1) {
        throw new Error('Seeded admin account was not found.');
    }

    snapshot = {
        user,
        tokens: tokensResult.rows[0].snapshot,
        admin: adminResult.rows[0],
    };

    currentEmail = user.email;

    console.log('\n[DATABASE] Snapshot completed.');
    console.log(`  User ID:          ${user.id}`);
    console.log(`  Username:         ${user.username}`);
    console.log(`  Refresh tokens:   ${snapshot.tokens.length}`);
    console.log('  User data:        SNAPSHOTTED');
    console.log('  Token data:       SNAPSHOTTED');

    return snapshot;
}

// ============================================================
// DATABASE RESTORATION
// ============================================================

async function restoreSnapshot() {
    if (!snapshot) {
        console.log('\n[DATABASE] No snapshot exists. Nothing to restore.');
        return;
    }

    section('DATABASE RESTORATION');

    console.log('[DATABASE] Restoring original user record...');

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        await client.query(
            `
            UPDATE users AS u
            SET
                email = s.email,
                username = s.username,
                password_hash = s.password_hash,
                display_name = s.display_name,
                avatar_file_id = s.avatar_file_id,
                bio = s.bio,
                global_role = s.global_role,
                last_seen_at = s.last_seen_at,
                is_active = s.is_active,
                created_at = s.created_at,
                updated_at = s.updated_at,
                badge_color = s.badge_color
            FROM jsonb_populate_record(
                NULL::users,
                $1::jsonb
            ) AS s
            WHERE u.id = s.id
            `,
            [JSON.stringify(snapshot.user)]
        );

        console.log('[DATABASE] Restoring original refresh tokens...');

        await client.query(
            'DELETE FROM refresh_tokens WHERE user_id = $1',
            [snapshot.user.id]
        );

        await client.query(
            `
            INSERT INTO refresh_tokens
            OVERRIDING SYSTEM VALUE
            SELECT *
            FROM jsonb_populate_recordset(
                NULL::refresh_tokens,
                $1::jsonb
            )
            `,
            [JSON.stringify(snapshot.tokens)]
        );

        await client.query('COMMIT');

    } catch (error) {
        await client.query('ROLLBACK');
        throw error;

    } finally {
        client.release();
    }

    // --------------------------------------------------------
    // Verify user restoration
    // --------------------------------------------------------

    console.log('[DATABASE] Verifying original user record...');

    const userCheck = await pool.query(
        `
        SELECT to_jsonb(u) AS snapshot
        FROM users u
        WHERE u.id = $1
        `,
        [snapshot.user.id]
    );

    if (userCheck.rowCount !== 1) {
        throw new Error(
            'Original user could not be found after restoration.'
        );
    }

    if (
        JSON.stringify(userCheck.rows[0].snapshot) !==
        JSON.stringify(snapshot.user)
    ) {
        throw new Error(
            'Original user data does not match its snapshot.'
        );
    }

    console.log('[DATABASE] User record: VERIFIED.');

    // --------------------------------------------------------
    // Verify token restoration
    // --------------------------------------------------------

    console.log('[DATABASE] Verifying original refresh tokens...');

    const tokenCheck = await pool.query(
        `
        SELECT COALESCE(
            json_agg(to_jsonb(rt) ORDER BY rt.id),
            '[]'::json
        ) AS snapshot
        FROM refresh_tokens rt
        WHERE rt.user_id = $1
        `,
        [snapshot.user.id]
    );

    if (
        JSON.stringify(tokenCheck.rows[0].snapshot) !==
        JSON.stringify(snapshot.tokens)
    ) {
        throw new Error(
            'Original refresh-token data does not match its snapshot.'
        );
    }

    console.log('[DATABASE] Refresh tokens: VERIFIED.');
    console.log('\n[DATABASE] Original database state restored successfully.');
}

// ============================================================
// MAIN TEST SEQUENCE
// ============================================================

async function main() {
    section('CONFIGURATION');

    console.log(`API URL:             ${BASE_URL}`);
    console.log(`Account:             ${USERNAME}`);
    console.log('Password:            Loaded from environment');
    console.log('Database protection: Enabled');
    console.log('Detailed logging:    Enabled');

    await pool.query('SELECT 1');

    await createSnapshot();

    // --------------------------------------------------------
    // TEST 01: LOGIN
    // --------------------------------------------------------

    await test(
        '01 - Login with seeded user1 credentials',
        async () => {
            const response = await login(currentEmail, PASSWORD);

            expectStatus(response, 200, 'Login');

            if (cookieJar.size === 0) {
                throw new Error(
                    'Login succeeded but no authentication cookies were received.'
                );
            }

            console.log(`  Authentication cookies received: ${cookieJar.size}`);
        }
    );

    // --------------------------------------------------------
    // TEST 02: GET CURRENT USER
    // --------------------------------------------------------

    await test(
        '02 - GET /api/v1/me',
        async () => {
            const response = await request('/api/v1/me');

            expectStatus(response, 200, 'Get current user');

            if (response.data.username !== USERNAME) {
                throw new Error(
                    'Unexpected username in current-user response.'
                );
            }

            console.log(`  Returned username: ${response.data.username}`);
        }
    );

    // --------------------------------------------------------
    // TEST 03: PROFILE UPDATE
    // --------------------------------------------------------

    await test(
        '03 - Update profile fields',
        async () => {
            const response = await request(
                '/api/v1/me',
                'PATCH',
                {
                    username: TEMP_USERNAME,
                    displayName: 'Integration Test User',
                    bio: 'Temporary integration test bio',
                    badgeColor: '#3366FF',
                }
            );

            expectStatus(response, 200, 'Profile update');
        }
    );

    // --------------------------------------------------------
    // TEST 04: EMPTY PROFILE UPDATE
    // --------------------------------------------------------

    await test(
        '04 - Reject empty profile update',
        async () => {
            const response = await request(
                '/api/v1/me',
                'PATCH',
                {}
            );

            expectStatus(response, 400, 'Empty profile update');
        }
    );

    // --------------------------------------------------------
    // TEST 05: INVALID BADGE COLOR
    // --------------------------------------------------------

    await test(
        '05 - Reject invalid badge color',
        async () => {
            const response = await request(
                '/api/v1/me',
                'PATCH',
                {
                    badgeColor: '#XYZ',
                }
            );

            expectStatus(response, 400, 'Invalid badge color');
        }
    );

    // --------------------------------------------------------
    // TEST 06: DUPLICATE USERNAME
    // --------------------------------------------------------

    await test(
        '06 - Reject duplicate username',
        async () => {
            const response = await request(
                '/api/v1/me',
                'PATCH',
                {
                    username: snapshot.admin.username,
                }
            );

            expectStatus(response, 409, 'Duplicate username');
        }
    );

    // --------------------------------------------------------
    // TEST 07: INVALID EMAIL
    // --------------------------------------------------------

    await test(
        '07 - Reject invalid email address',
        async () => {
            const response = await request(
                '/api/v1/me/email',
                'PATCH',
                {
                    currentPassword: PASSWORD,
                    newEmail: 'not-an-email',
                }
            );

            expectStatus(response, 400, 'Invalid email');
        }
    );

    // --------------------------------------------------------
    // TEST 08: WRONG PASSWORD FOR EMAIL UPDATE
    // --------------------------------------------------------

    await test(
        '08 - Reject email update with incorrect password',
        async () => {
            const response = await request(
                '/api/v1/me/email',
                'PATCH',
                {
                    currentPassword: 'Incorrect-Password-123!',
                    newEmail: TEMP_EMAIL,
                }
            );

            expectStatus(response, 401, 'Incorrect current password');
        }
    );

    // --------------------------------------------------------
    // TEST 09: DUPLICATE EMAIL
    // --------------------------------------------------------

    await test(
        '09 - Reject duplicate email address',
        async () => {
            const response = await request(
                '/api/v1/me/email',
                'PATCH',
                {
                    currentPassword: PASSWORD,
                    newEmail: snapshot.admin.email,
                }
            );

            expectStatus(response, 409, 'Duplicate email');
        }
    );

    // --------------------------------------------------------
    // TEST 10: UNCHANGED EMAIL
    // --------------------------------------------------------

    await test(
        '10 - Reject unchanged email address',
        async () => {
            const response = await request(
                '/api/v1/me/email',
                'PATCH',
                {
                    currentPassword: PASSWORD,
                    newEmail: currentEmail,
                }
            );

            expectStatus(response, 400, 'Unchanged email');
        }
    );

    // --------------------------------------------------------
    // TEST 11: SUCCESSFUL EMAIL UPDATE
    // --------------------------------------------------------

    await test(
        '11 - Successfully update email address',
        async () => {
            const response = await request(
                '/api/v1/me/email',
                'PATCH',
                {
                    currentPassword: PASSWORD,
                    newEmail: TEMP_EMAIL,
                }
            );

            expectStatus(response, 200, 'Email update');

            currentEmail = TEMP_EMAIL;
        }
    );

    // --------------------------------------------------------
    // TEST 12: INVALID NEW PASSWORD
    // --------------------------------------------------------

    await test(
        '12 - Reject invalid new password',
        async () => {
            const response = await request(
                '/api/v1/me/password',
                'PATCH',
                {
                    currentPassword: PASSWORD,
                    newPassword: 'short',
                }
            );

            expectStatus(response, 400, 'Invalid new password');
        }
    );

    // --------------------------------------------------------
    // TEST 13: INCORRECT CURRENT PASSWORD
    // --------------------------------------------------------

    await test(
        '13 - Reject password update with incorrect current password',
        async () => {
            const response = await request(
                '/api/v1/me/password',
                'PATCH',
                {
                    currentPassword: 'Incorrect-Password-123!',
                    newPassword: NEW_PASSWORD,
                }
            );

            expectStatus(response, 401, 'Incorrect current password');
        }
    );

    // --------------------------------------------------------
    // TEST 14: SUCCESSFUL PASSWORD UPDATE
    // --------------------------------------------------------

    await test(
        '14 - Update password and verify old/new credentials',
        async () => {
            const response = await request(
                '/api/v1/me/password',
                'PATCH',
                {
                    currentPassword: PASSWORD,
                    newPassword: NEW_PASSWORD,
                }
            );

            expectStatus(response, 200, 'Password update');

            console.log('\n  [FOLLOW-UP CHECK 1]');
            console.log('  Attempting login with the old password...');

            const oldLogin = await login(currentEmail, PASSWORD);

            expectStatus(oldLogin, 401, 'Old password login');

            console.log('\n  [FOLLOW-UP CHECK 2]');
            console.log('  Attempting login with the new password...');

            const newLogin = await login(currentEmail, NEW_PASSWORD);

            expectStatus(newLogin, 200, 'New password login');
        }
    );
}

// ============================================================
// FINAL SUMMARY
// ============================================================

async function run() {
    let initializationError = null;
    let restorationError = null;

    try {
        await main();

    } catch (error) {
        initializationError = error;

        console.error('\n[ERROR] Test execution stopped.');
        console.error(error.stack || error);

    } finally {
        try {
            await restoreSnapshot();

        } catch (error) {
            restorationError = error;

            console.error('\n[CRITICAL] DATABASE RESTORATION FAILED!');
            console.error(error.stack || error);
        }

        await pool.end();
    }

    const passed = results.filter(result => result.passed).length;
    const failed = results.filter(result => !result.passed).length;

    section('FINAL INTEGRATION TEST SUMMARY');

    for (const result of results) {
        const status = result.passed
            ? '\x1b[32m[PASS]\x1b[0m'
            : '\x1b[31m[FAIL]\x1b[0m';

        console.log(`${status} ${result.name}`);
    }

    console.log('\n' + '-'.repeat(72));

    console.log(`Total tests:              ${results.length}`);
    console.log(`Passed:                   ${passed}`);
    console.log(`Failed:                   ${failed}`);

    if (initializationError) {
        console.log('Execution error:          YES');
    }

    if (restorationError) {
        console.log('Database restoration:     FAILED');
    } else if (snapshot) {
        console.log('Database restoration:     VERIFIED');
    } else {
        console.log('Database restoration:     NOT STARTED');
    }

    console.log('='.repeat(72));

    if (failed > 0 || initializationError || restorationError) {
        console.log('\nINTEGRATION TESTS FAILED.');
        process.exitCode = 1;

    } else {
        console.log('\nALL INTEGRATION TESTS PASSED.');
        console.log('Original user1 database state was restored.');
    }
}

run().catch(error => {
    console.error('\n[FATAL ERROR]', error);
    process.exitCode = 1;
});

NODE
)"

# ============================================================
# EXECUTE TEST RUNNER
# ============================================================

log "Running integration tests..."

if [[ "$IN_CONTAINER" == true ]]; then

    cd /app
    printf '%s\n' "$NODE_SCRIPT" | node

else

    if [[ -n "${BASE_URL:-}" ]]; then

        printf '%s\n' "$NODE_SCRIPT" |
            docker compose exec -T \
                -e "BASE_URL=$BASE_URL" \
                "$SERVICE" \
                sh -c 'cd /app && node'

    else

        printf '%s\n' "$NODE_SCRIPT" |
            docker compose exec -T \
                "$SERVICE" \
                sh -c 'cd /app && node'

    fi

fi

log "Integration test runner finished."
