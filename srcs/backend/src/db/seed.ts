
import 'dotenv/config';

import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hashPassword } from '@/modules/auth/services/password.service';
import { createUser } from '@/modules/auth/repositories/seed-user.repository';
import { pool } from '@/config/database';

const SEED_PASSWORD = process.env.SEED_PASSWORD;

if (!SEED_PASSWORD) {
    throw new Error('SEED_PASSWORD environment variable is not set.');
}

const seedPasswordHash = await hashPassword(SEED_PASSWORD);
const client = await pool.connect();

const users = [
    ['admin', 'admin@transcendence.local', 'Alex Morgan', 'Platform administrator', 'ADMIN', '#EF4444'],
    ['alice', 'user1@transcendence.local', 'Alice Johnson', 'Product designer and frontend lead', 'USER', '#8B5CF6'],
    ['bob', 'user2@transcendence.local', 'Bob Martinez', 'Full-stack engineer', 'USER', '#3B82F6'],
    ['charlie', 'user3@transcendence.local', 'Charlie Davis', 'Backend engineer', 'USER', '#10B981'],
    ['diana', 'diana@transcendence.local', 'Diana Lee', 'Project manager', 'USER', '#F59E0B'],
    ['files-owner', 'files-owner@transcendence.local', 'Files Owner', 'Files API workspace owner', 'USER', '#AA0000'],
    ['files-uploader', 'files-uploader@transcendence.local', 'Files Uploader', 'Files API uploader', 'USER', '#00AA00'],
    ['files-member', 'files-member@transcendence.local', 'Files Member', 'Files API member', 'USER', '#0000AA'],
    ['files-moderator', 'files-moderator@transcendence.local', 'Files Moderator', 'Files API moderator', 'USER', '#AAAA00'],
    ['files-outsider', 'files-outsider@transcendence.local', 'Files Outsider', 'User outside the Files API workspace', 'USER', '#AA00AA'],
] as const;

async function getUserId(username: string): Promise<string> {
    const result = await client.query<{ id: string }>(
        'SELECT id::TEXT AS id FROM users WHERE username = $1',
        [username],
    );
    if (!result.rows[0]) throw new Error(`Could not find seeded user: ${username}`);
    return result.rows[0].id;
}

async function getOrCreateWorkspace(name: string, ownerId: string, description: string): Promise<string> {
    await client.query(
        `INSERT INTO workspaces (name, description, created_by)
         SELECT $1::VARCHAR, $2::TEXT, $3::BIGINT
         WHERE NOT EXISTS (
             SELECT 1 FROM workspaces
             WHERE name = $1::VARCHAR AND created_by = $3::BIGINT
         )`,
        [name, description, ownerId],
    );
    const result = await client.query<{ id: string }>(
        `SELECT id::TEXT AS id FROM workspaces
         WHERE name = $1::VARCHAR AND created_by = $2::BIGINT
         ORDER BY id LIMIT 1`,
        [name, ownerId],
    );
    if (!result.rows[0]) throw new Error(`Could not create workspace: ${name}`);
    return result.rows[0].id;
}

try {
    await client.query('BEGIN');

    for (const [username, email, displayName, bio, globalRole, badgeColor] of users) {
        const created = await createUser({
            username,
            email,
            passwordHash: seedPasswordHash,
            globalRole,
            badgeColor,
        }, client);
        await client.query(
            `UPDATE users
             SET password_hash = $1,
                 display_name = $2,
                 bio = $3,
                 is_active = TRUE,
                 global_role = $4,
                 badge_color = $5
             WHERE username = $6`,
            [seedPasswordHash, displayName, bio, globalRole, badgeColor, username],
        );
        console.log(`${created ? 'Seeded' : 'Updated'} user: ${username}`);
    }

    const adminId = await getUserId('admin');
    const aliceId = await getUserId('alice');
    const bobId = await getUserId('bob');
    const charlieId = await getUserId('charlie');
    const dianaId = await getUserId('diana');

    const workspaces = [
        {
            name: 'Website Launch',
            description: 'Plan, build, and ship the public launch of the Transcendence platform.',
            ownerId: dianaId,
            members: [[dianaId, 'OWNER'], [aliceId, 'MODERATOR'], [bobId, 'MEMBER'], [charlieId, 'MEMBER']] as const,
        },
        {
            name: 'Product Platform',
            description: 'Core product engineering, infrastructure, and quality improvements.',
            ownerId: aliceId,
            members: [[aliceId, 'OWNER'], [bobId, 'MODERATOR'], [charlieId, 'MEMBER'], [dianaId, 'MEMBER']] as const,
        },
        {
            name: 'Community Ideas',
            description: 'Collect feedback and organize community-requested features.',
            ownerId: bobId,
            members: [[bobId, 'OWNER'], [aliceId, 'MEMBER'], [dianaId, 'MODERATOR']] as const,
        },
    ];

    const workspaceIds = new Map<string, string>();
    for (const workspace of workspaces) {
        const workspaceId = await getOrCreateWorkspace(workspace.name, workspace.ownerId, workspace.description);
        workspaceIds.set(workspace.name, workspaceId);
        await client.query(
            `INSERT INTO conversations (type, workspace_id)
             SELECT 'WORKSPACE_CHANNEL', $1::BIGINT
             WHERE NOT EXISTS (
                 SELECT 1 FROM conversations
                 WHERE type = 'WORKSPACE_CHANNEL' AND workspace_id = $1::BIGINT
             )`,
            [workspaceId],
        );
        for (const [userId, role] of workspace.members) {
            await client.query(
                `INSERT INTO workspace_members (workspace_id, user_id, role)
                 VALUES ($1::BIGINT, $2::BIGINT, $3::VARCHAR)
                 ON CONFLICT (workspace_id, user_id)
                 DO UPDATE SET role = EXCLUDED.role`,
                [workspaceId, userId, role],
            );
        }
    }

    const fileOwnerId = await getUserId('files-owner');
    const fileUploaderId = await getUserId('files-uploader');
    const fileMemberId = await getUserId('files-member');
    const fileModeratorId = await getUserId('files-moderator');
    const fileOutsiderId = await getUserId('files-outsider');
    const filesWorkspaceId = await getOrCreateWorkspace(
        'Files API Test Workspace',
        fileOwnerId,
        'Dedicated workspace for Files API authorization tests.',
    );
    workspaceIds.set('Files API Test Workspace', filesWorkspaceId);
    await client.query(
        `INSERT INTO conversations (type, workspace_id)
         SELECT 'WORKSPACE_CHANNEL', $1::BIGINT
         WHERE NOT EXISTS (
             SELECT 1 FROM conversations
             WHERE type = 'WORKSPACE_CHANNEL' AND workspace_id = $1::BIGINT
         )`,
        [filesWorkspaceId],
    );
    for (const [userId, role] of [
        [fileOwnerId, 'OWNER'],
        [fileUploaderId, 'MEMBER'],
        [fileMemberId, 'MEMBER'],
        [fileModeratorId, 'MODERATOR'],
    ] as const) {
        await client.query(
            `INSERT INTO workspace_members (workspace_id, user_id, role)
             VALUES ($1::BIGINT, $2::BIGINT, $3::VARCHAR)
             ON CONFLICT (workspace_id, user_id)
             DO UPDATE SET role = EXCLUDED.role`,
            [filesWorkspaceId, userId, role],
        );
    }

    await client.query(
        `INSERT INTO friendships (requester_id, adresse_id, status)
         SELECT $1::BIGINT, $2::BIGINT, $3::VARCHAR
         WHERE NOT EXISTS (
             SELECT 1 FROM friendships
             WHERE (requester_id = $1::BIGINT AND adresse_id = $2::BIGINT)
                OR (requester_id = $2::BIGINT AND adresse_id = $1::BIGINT)
         )`,
        [aliceId, bobId, 'ACCEPTED'],
    );
    await client.query(
        `INSERT INTO friendships (requester_id, adresse_id, status)
         SELECT $1::BIGINT, $2::BIGINT, $3::VARCHAR
         WHERE NOT EXISTS (
             SELECT 1 FROM friendships
             WHERE (requester_id = $1::BIGINT AND adresse_id = $2::BIGINT)
                OR (requester_id = $2::BIGINT AND adresse_id = $1::BIGINT)
         )`,
        [charlieId, aliceId, 'ACCEPTED'],
    );
    await client.query(
        `INSERT INTO friendships (requester_id, adresse_id, status)
         SELECT $1::BIGINT, $2::BIGINT, $3::VARCHAR
         WHERE NOT EXISTS (
             SELECT 1 FROM friendships
             WHERE (requester_id = $1::BIGINT AND adresse_id = $2::BIGINT)
                OR (requester_id = $2::BIGINT AND adresse_id = $1::BIGINT)
         )`,
        [dianaId, bobId, 'PENDING'],
    );

    for (const [requesterId, addressId] of [[aliceId, bobId], [charlieId, aliceId]]) {
        await client.query(
            `INSERT INTO conversations (type, friendship_id)
             SELECT 'DIRECT', f.id
             FROM friendships f
             WHERE f.status = 'ACCEPTED'
               AND ((f.requester_id = $1 AND f.adresse_id = $2)
                 OR (f.requester_id = $2 AND f.adresse_id = $1))
             ON CONFLICT (friendship_id) DO NOTHING`,
            [requesterId, addressId],
        );
    }

    const taskSets = [
        [workspaceIds.get('Website Launch')!, dianaId, 'Finalize launch checklist', 'Review redirects, analytics, copy, and release access.', 'IN_PROGRESS', 'URGENT', aliceId, 2],
        [workspaceIds.get('Website Launch')!, aliceId, 'Design release banner', 'Create a responsive announcement banner for the launch page.', 'DONE', 'HIGH', aliceId, -1],
        [workspaceIds.get('Website Launch')!, bobId, 'Run production smoke tests', 'Verify authentication, workspaces, files, and notifications.', 'TODO', 'HIGH', bobId, 4],
        [workspaceIds.get('Product Platform')!, aliceId, 'Improve workspace navigation', 'Polish workspace switching and empty states.', 'IN_PROGRESS', 'HIGH', aliceId, 5],
        [workspaceIds.get('Product Platform')!, bobId, 'Add API key audit logging', 'Record key usage and expose recent activity.', 'TODO', 'MEDIUM', bobId, 8],
        [workspaceIds.get('Product Platform')!, charlieId, 'Fix notification pagination', 'Test unread filtering and cursor behavior.', 'DONE', 'MEDIUM', charlieId, -2],
        [workspaceIds.get('Community Ideas')!, bobId, 'Publish feedback survey', 'Prepare questions and share the survey with the community.', 'TODO', 'MEDIUM', dianaId, 10],
        [workspaceIds.get('Community Ideas')!, dianaId, 'Prioritize community requests', 'Group requests by impact and implementation effort.', 'IN_PROGRESS', 'LOW', dianaId, 7],
    ] as const;

    for (const [workspaceId, creatorId, title, description, status, priority, assigneeId, dueInDays] of taskSets) {
        await client.query(
            `INSERT INTO tasks (
                workspace_id, created_by, title, description,
                status, priority, assignee_id, due_date
             )
             SELECT $1::BIGINT, $2::BIGINT, $3::VARCHAR, $4::TEXT,
                    $5::VARCHAR, $6::VARCHAR, $7::BIGINT,
                    NOW() + ($8::INTEGER * INTERVAL '1 day')
             WHERE NOT EXISTS (
                 SELECT 1 FROM tasks
                 WHERE workspace_id = $1::BIGINT AND title = $3::VARCHAR
             )`,
            [workspaceId, creatorId, title, description, status, priority, assigneeId, dueInDays],
        );
    }

    for (const workspaceName of ['Website Launch', 'Product Platform', 'Community Ideas']) {
        const workspaceId = workspaceIds.get(workspaceName)!;
        const conversation = await client.query<{ id: string }>(
            `SELECT id::TEXT AS id FROM conversations
             WHERE type = 'WORKSPACE_CHANNEL' AND workspace_id = $1`,
            [workspaceId],
        );
        const conversationId = conversation.rows[0]?.id;
        if (!conversationId) continue;
        const senderIds = [dianaId, aliceId, bobId, charlieId];
        const messages = [
            `Welcome to the ${workspaceName} workspace. Share updates and blockers here.`,
            'I added the current priorities and assigned tasks for this week.',
            'The latest review is complete. Please add any remaining feedback.',
        ];
        for (let index = 0; index < messages.length; index++) {
            await client.query(
                `INSERT INTO messages (conversation_id, sender_id, content)
                 SELECT $1::BIGINT, $2::BIGINT, $3::TEXT
                 WHERE NOT EXISTS (
                     SELECT 1 FROM messages
                     WHERE conversation_id = $1::BIGINT
                       AND sender_id = $2::BIGINT AND content = $3::TEXT
                 )`,
                [conversationId, senderIds[index % senderIds.length], messages[index]],
            );
        }
    }

    const aliceBobFriendship = await client.query<{ id: string }>(
        `SELECT id::TEXT AS id FROM friendships
         WHERE status = 'ACCEPTED'
           AND ((requester_id = $1 AND adresse_id = $2)
             OR (requester_id = $2 AND adresse_id = $1))`,
        [aliceId, bobId],
    );
    if (aliceBobFriendship.rows[0]) {
        const conversation = await client.query<{ id: string }>(
            `SELECT id::TEXT AS id FROM conversations
             WHERE friendship_id = $1`,
            [aliceBobFriendship.rows[0].id],
        );
        if (conversation.rows[0]) {
            for (const [senderId, content] of [
                [aliceId, 'The workspace updates are looking great.'],
                [bobId, 'Thanks! I will have the API changes ready after lunch.'],
                [aliceId, 'Perfect, I will update the UI once they are deployed.'],
            ] as const) {
                await client.query(
                    `INSERT INTO messages (conversation_id, sender_id, content)
                     SELECT $1::BIGINT, $2::BIGINT, $3::TEXT
                     WHERE NOT EXISTS (
                         SELECT 1 FROM messages
                         WHERE conversation_id = $1::BIGINT
                           AND sender_id = $2::BIGINT AND content = $3::TEXT
                     )`,
                    [conversation.rows[0].id, senderId, content],
                );
            }
        }
    }

    const websiteWorkspaceId = workspaceIds.get('Website Launch')!;
    const notificationRows = [
        [aliceId, 'TASK_ASSIGNED', 'TASK', websiteWorkspaceId, 'You were assigned a launch checklist task.'],
        [bobId, 'FRIEND_REQUEST', 'USER', dianaId, 'Diana wants to connect with you.'],
        [charlieId, 'DIRECT_MESSAGE', 'CONVERSATION', aliceBobFriendship.rows[0]?.id ?? null, 'Alice sent you a message.'],
        [dianaId, 'TASK_UPDATED', 'WORKSPACE', websiteWorkspaceId, 'The Website Launch workspace has new updates.'],
        [adminId, 'SYSTEM', null, null, 'The demo workspace data is ready to explore.'],
    ] as const;
    for (const [userId, type, entityType, entityId, message] of notificationRows) {
        await client.query(
            `INSERT INTO notifications (user_id, type, entity_type, entity_id, message)
             SELECT $1::BIGINT, $2::VARCHAR, $3::VARCHAR, $4::BIGINT, $5::TEXT
             WHERE NOT EXISTS (
                 SELECT 1 FROM notifications
                 WHERE user_id = $1::BIGINT AND type = $2::VARCHAR
                   AND message = $5::TEXT
             )`,
            [userId, type, entityType, entityId, message],
        );
    }

    const fileStoragePath = process.env.FILE_STORAGE_PATH;
    if (fileStoragePath) {
        const storageDirectory = resolve(process.cwd(), fileStoragePath);
        await mkdir(storageDirectory, { recursive: true });
        const demoFiles = [
            ['demo-launch-checklist.txt', 'Demo launch checklist\n\n- Verify production build\n- Run smoke tests\n- Publish release notes\n', 'text/plain'],
            ['demo-product-brief.txt', 'Product brief\n\nBuild a focused collaboration workspace with clear tasks and useful notifications.\n', 'text/plain'],
            ['demo-community-feedback.txt', 'Community feedback\n\nTop request: improve workspace navigation and task visibility.\n', 'text/plain'],
        ] as const;
        for (const [originalName, content, mimeType] of demoFiles) {
            const storedName = `seed-${originalName}`;
            await writeFile(resolve(storageDirectory, storedName), content, { flag: 'w' });
            await client.query(
                `INSERT INTO files (
                    owner_id, workspace_id, original_name, stored_name,
                    mime_type, size_bytes, storage_path, visibility
                 )
                 SELECT $1::BIGINT, $2::BIGINT, $3::VARCHAR, $4::VARCHAR,
                        $5::VARCHAR, $6::BIGINT, $7::TEXT, 'WORKSPACE'
                 WHERE NOT EXISTS (
                     SELECT 1 FROM files WHERE stored_name = $4::VARCHAR
                 )`,
                [
                    dianaId,
                    websiteWorkspaceId,
                    originalName,
                    storedName,
                    mimeType,
                    Buffer.byteLength(content),
                    storedName,
                ],
            );
        }
    }

    await client.query('COMMIT');

    const fixture = {
        password: SEED_PASSWORD,
        workspaceId: filesWorkspaceId,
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
    console.log('Seeded demo accounts, workspaces, tasks, friendships, chat, notifications, and files.');
    console.log(`Files API workspace ID: ${filesWorkspaceId}`);
} catch (error: unknown) {
    try {
        await client.query('ROLLBACK');
    } catch (rollbackError: unknown) {
        throw new AggregateError([error, rollbackError], 'Error during seeding and rollback');
    }
    throw error;
} finally {
    client.release();
    await pool.end();
}
