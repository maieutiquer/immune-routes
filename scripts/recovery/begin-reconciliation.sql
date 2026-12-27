-- Run immediately after BEGIN on an isolated replacement. Allow time for
-- operator review without changing the app login or later transactions.
SET LOCAL statement_timeout = '5min';
SET LOCAL idle_in_transaction_session_timeout = '15min';
CREATE TEMP TABLE recovery_actions (
  user_id text,
  action text,
  PRIMARY KEY (user_id, action)
) ON COMMIT DROP;
