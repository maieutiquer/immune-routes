-- Isolated restore only. Run after populating the private temporary table
-- recovery_actions in the same transaction. Abort on missing evidence.
DO $$
BEGIN
  IF EXISTS (
    SELECT FROM pg_temp.recovery_actions
    WHERE action IS NULL OR action NOT IN ('delete-user', 'retire-credentials', 'clear-progress')
       OR user_id IS NULL OR user_id = ''
  ) THEN RAISE EXCEPTION 'Invalid recovery action'; END IF;
END $$;

DELETE FROM public.session;
DELETE FROM public.verification;
DELETE FROM public."rateLimit";

-- A user can have several actions. Deletion wins and cascades to accounts and
-- passkeys. The other two are independent, so apply both if both are listed.
DELETE FROM public."user" WHERE id IN (
  SELECT user_id FROM pg_temp.recovery_actions WHERE action = 'delete-user'
);
-- Retire *all* authentication methods, including linked OAuth.
DELETE FROM public.account WHERE "userId" IN (
  SELECT user_id FROM pg_temp.recovery_actions WHERE action = 'retire-credentials'
);
DELETE FROM public.passkey WHERE "userId" IN (
  SELECT user_id FROM pg_temp.recovery_actions WHERE action = 'retire-credentials'
);
-- Match the app after a reader clears progress. NULL also drops the generation,
-- so the app rejects delayed visits that carry the old one.
UPDATE public."user" SET "studyProgress" = NULL WHERE id IN (
  SELECT user_id FROM pg_temp.recovery_actions WHERE action = 'clear-progress'
);
