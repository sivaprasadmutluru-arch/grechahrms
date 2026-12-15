ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS notification_sound_enabled BOOLEAN;
