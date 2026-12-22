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
        console.log(`Original ${USERNAME} database state was restored.`);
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
    cd /app || exit 1
    if printf '%s\n' "$NODE_SCRIPT" | TEST_PASSWORD="$TEST_PASSWORD" node; then
        TEST_EXIT_CODE=0
    else
        TEST_EXIT_CODE=$?
    fi
else
    if [[ -n "${BASE_URL:-}" ]]; then
        if printf '%s\n' "$NODE_SCRIPT" |
            docker compose exec -T \
                -e "BASE_URL=$BASE_URL" \
                -e "TEST_PASSWORD=$TEST_PASSWORD" \
                "$SERVICE" \
                sh -c 'cd /app && node'; then
            TEST_EXIT_CODE=0
        else
            TEST_EXIT_CODE=$?
        fi
    else
        if printf '%s\n' "$NODE_SCRIPT" |
            docker compose exec -T \
                -e "TEST_PASSWORD=$TEST_PASSWORD" \
                "$SERVICE" \
                sh -c 'cd /app && node'; then
            TEST_EXIT_CODE=0
        else
            TEST_EXIT_CODE=$?
        fi
    fi
fi

log "Integration test runner finished."
exit "$TEST_EXIT_CODE"
