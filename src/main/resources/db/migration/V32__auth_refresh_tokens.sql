-- Refresh token sessions and per-user token_version for silent sliding sessions
-- and instant per-user revocation without disturbing other active users.

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.user_refresh_tokens (
    id                BIGSERIAL PRIMARY KEY,
    user_id           BIGINT       NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token_hash        VARCHAR(64)  NOT NULL UNIQUE,
    family_id         VARCHAR(64)  NOT NULL,
    device_info       VARCHAR(255),
    expires_at        TIMESTAMP    NOT NULL,
    created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at      TIMESTAMP,
    revoked_at        TIMESTAMP,
    replaced_by_hash  VARCHAR(64)
);

CREATE INDEX IF NOT EXISTS idx_user_refresh_tokens_user_id
    ON public.user_refresh_tokens (user_id);

CREATE INDEX IF NOT EXISTS idx_user_refresh_tokens_family_id
    ON public.user_refresh_tokens (family_id);

CREATE INDEX IF NOT EXISTS idx_user_refresh_tokens_expires_at
    ON public.user_refresh_tokens (expires_at);
