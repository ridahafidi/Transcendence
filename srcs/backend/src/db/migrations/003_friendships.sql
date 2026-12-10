CREATE TABLE friendships (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    requester_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    adresse_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'ACCEPTED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT friendships_no_self
        CHECK (requester_id <> adresse_id)
);

CREATE UNIQUE INDEX idx_friendships_unique_pair
    ON friendships (
        LEAST(requester_id, adresse_id),
        GREATEST(requester_id, adresse_id)
    );


CREATE INDEX idx_friendships_adresse_status
    ON friendships(adresse_id, status);

CREATE INDEX idx_friendships_requester_status
    ON friendships(requester_id, status);