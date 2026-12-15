-- Pair with identity-bound JWTs. Legacy subject-only tokens must not survive email reuse.
-- Passwords, roles and employee records are deliberately unchanged.
LOCK TABLE public.users IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.users WHERE email IS NULL OR btrim(email) = '') THEN
        RAISE EXCEPTION 'Email login migration requires every login account to have an email; resolve missing emails first';
    END IF;
    IF EXISTS (SELECT 1 FROM public.users WHERE btrim(email) !~ '^[^[:space:]@]+@[^[:space:]@]+$') THEN
        RAISE EXCEPTION 'Email login migration requires valid email addresses; review invalid legacy accounts first';
    END IF;
    IF EXISTS (SELECT lower(btrim(email)) FROM public.users GROUP BY lower(btrim(email)) HAVING count(*) > 1) THEN
        RAISE EXCEPTION 'Email login migration found duplicate normalized emails; review accounts without merging them automatically';
    END IF;
    IF EXISTS (SELECT 1 FROM public.users WHERE username LIKE '__grecha_email_migration_%') THEN
        RAISE EXCEPTION 'Temporary identity migration namespace is already in use; manual review required';
    END IF;
END $$;

-- Two phases safely release old usernames, including cross-account email swaps.
UPDATE public.users SET username = '__grecha_email_migration_' || id
WHERE username IS DISTINCT FROM lower(btrim(email));
UPDATE public.users SET username = lower(btrim(email)), email = lower(btrim(email))
WHERE username IS DISTINCT FROM lower(btrim(email)) OR email IS DISTINCT FROM lower(btrim(email));

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_normalized_login_email ON public.users (lower(btrim(email)));
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_normalized_login_username ON public.users (lower(btrim(username)));
ALTER TABLE public.users ADD CONSTRAINT ck_users_username_is_email
    CHECK (username = email AND email = lower(btrim(email)) AND btrim(email) <> '');
