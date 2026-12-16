
import 'dotenv/config';

import { writeFile } from 'node:fs/promises';
import { hashPassword } from '@/modules/auth/services/password.service';
import { createUser } from '@/modules/auth/repositories/seed-user.repository';
import { pool } from '@/config/database';

const SEED_PASSWORD = process.env.SEED_PASSWORD;

if (!SEED_PASSWORD) {
    throw new Error('SEED_PASSWORD environment variable is not set.');
}

const seedPasswordHash = await hashPassword(SEED_PASSWORD);

const seedUsers = [
    {
        email: 'admin@transcendence.local',
        username: 'admin',
        passwordHash: seedPasswordHash,
        globalRole: 'ADMIN' as const,
        badgeColor: '#FF0000',
    },
    {
        email: 'user1@transcendence.local',
        username: 'user1',
        passwordHash: seedPasswordHash,
        globalRole: 'USER' as const,
        badgeColor: '#00FF00',
    },
    {
        email: 'user2@transcendence.local',
        username: 'user2',
        passwordHash: seedPasswordHash,
        globalRole: 'USER' as const,
        badgeColor: '#0000FF',
    },
    {
        email: 'user3@transcendence.local',
        username: 'user3',
        passwordHash: seedPasswordHash,
        globalRole: 'USER' as const,
        badgeColor: '#FFFF00',
    },
];

const fileTestUsers = [
    {
        email: 'files-owner@transcendence.local',
        username: 'files-owner',
        passwordHash: seedPasswordHash,
        globalRole: 'USER' as const,
        badgeColor: '#AA0000',
    },
    {
        email: 'files-uploader@transcendence.local',
        username: 'files-uploader',
        passwordHash: seedPasswordHash,
        globalRole: 'USER' as const,
        badgeColor: '#00AA00',
    },
    {
        email: 'files-member@transcendence.local',
        username: 'files-member',
        passwordHash: seedPasswordHash,
        globalRole: 'USER' as const,
        badgeColor: '#0000AA',
    },
    {
        email: 'files-moderator@transcendence.local',
        username: 'files-moderator',
        passwordHash: seedPasswordHash,
        globalRole: 'USER' as const,
        badgeColor: '#AAAA00',
    },
    {
        email: 'files-outsider@transcendence.local',
        username: 'files-outsider',
        passwordHash: seedPasswordHash,
        globalRole: 'USER' as const,
        badgeColor: '#AA00AA',
    },
];

const client = await pool.connect();

try {
    await client.query('BEGIN');

    // Preserve the original application seed accounts.
    for (const user of seedUsers) {
        const createdUser = await createUser(user, client);

        console.log(
            createdUser
                ? `Seeded user: ${createdUser.username} (${createdUser.email})`
                : `User already exists: ${user.username} (${user.email})`,
        );
    }

    // Prepare dedicated Files API test accounts.
    for (const user of fileTestUsers) {
        await createUser(user, client);

        await client.query(
            `UPDATE users
             SET password_hash = $1,
                 is_active = TRUE
             WHERE email = $2`,
            [seedPasswordHash, user.email],
        );

        console.log(`Prepared Files API account: ${user.email}`);
    }

    // Resolve test user IDs.
    const userIds = new Map<string, string>();

    for (const user of fileTestUsers) {
        const result = await client.query<{ id: string }>(
            `SELECT id::TEXT AS id
             FROM users
             WHERE email = $1`,
            [user.email],
        );

        const id = result.rows[0]?.id;

        if (!id) {
            throw new Error(`Could not find seeded user: ${user.email}`);
        }

        userIds.set(user.email, id);
    }

    const ownerId = userIds.get('files-owner@transcendence.local')!;

    // Create the test workspace if it does not already exist.
    // Explicit casts prevent PostgreSQL from inferring conflicting
    // parameter types for the repeated name parameter.
    await client.query(
        `INSERT INTO workspaces (name, description, created_by)
         SELECT $1::VARCHAR, $2::TEXT, $3
         WHERE NOT EXISTS (
             SELECT 1
             FROM workspaces
             WHERE name = $1::VARCHAR
               AND created_by = $3
         )`,
        [
            'Files API Test Workspace',
            'Dedicated workspace for Files API authorization tests.',
            ownerId,
        ],
    );

    const workspaceResult = await client.query<{ id: string }>(
        `SELECT id::TEXT AS id
         FROM workspaces
         WHERE name = $1::VARCHAR
           AND created_by = $2
         ORDER BY id
         LIMIT 1`,
        ['Files API Test Workspace', ownerId],
    );

    const workspaceId = workspaceResult.rows[0]?.id;

    if (!workspaceId) {
        throw new Error('Could not create or find Files API test workspace.');
    }

    // Ensure the correct membership roles.
    const memberships = [
        {
            email: 'files-owner@transcendence.local',
            role: 'OWNER',
        },
        {
            email: 'files-uploader@transcendence.local',
            role: 'MEMBER',
        },
        {
            email: 'files-member@transcendence.local',
            role: 'MEMBER',
        },
        {
            email: 'files-moderator@transcendence.local',
            role: 'MODERATOR',
        },
    ] as const;

    for (const membership of memberships) {
        const userId = userIds.get(membership.email)!;

        await client.query(
            `INSERT INTO workspace_members (workspace_id, user_id, role)
             VALUES ($1, $2, $3)
             ON CONFLICT (workspace_id, user_id)
             DO UPDATE SET role = EXCLUDED.role`,
            [workspaceId, userId, membership.role],
        );
    }

    // The outsider deliberately receives no workspace membership.

    await client.query('COMMIT');

    // Write the fixture after the database transaction succeeds.
    const fixture = {
        password: SEED_PASSWORD,
        workspaceId,
        owner: { email: 'files-owner@transcendence.local' },
        uploader: { email: 'files-uploader@transcendence.local' },
        member: { email: 'files-member@transcendence.local' },
        moderator: { email: 'files-moderator@transcendence.local' },
        outsider: { email: 'files-outsider@transcendence.local' },
    };

    await writeFile(
        new URL('../tests/.files-api-test.json', import.meta.url),
        JSON.stringify(fixture, null, 2),
        { mode: 0o600 },
    );

    console.log('');
    console.log('Files API test fixtures prepared.');
    console.log(`Workspace ID: ${workspaceId}`);
    console.log('Fixture file: src/tests/.files-api-test.json');
} catch (error: unknown) {
    try {
        await client.query('ROLLBACK');
    } catch (rollbackError: unknown) {
        throw new AggregateError(
            [error, rollbackError],
            'Error during seeding and rollback',
        );
    }

    throw error;
} finally {
    client.release();
    await pool.end();
}
