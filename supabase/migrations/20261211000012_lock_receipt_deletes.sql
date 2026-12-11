-- Close the receipt delete bypass.
--
-- app.receipts and app.receipt_lines had a per-row delete granted to
-- `authenticated` plus a *_delete_own RLS policy. A user could therefore
-- DELETE /rest/v1/receipts?id=eq… straight through PostgREST with their own
-- JWT, which (a) defeats MAX_RECEIPTS_PER_USER_PER_DAY by looping
-- upload->delete->upload, and (b) removes the row but not the storage object,
-- orphaning the image so expired_receipt_images never sweeps it (breaking the
-- "deleted within 24h" promise on /privacy).
--
-- Deletion is meant to go through DELETE /api/receipts/:id, which runs with the
-- service role and also removes the storage object. Revoke the direct delete so
-- that is the only path. (user_prefs / pantry_items keep their own delete.)

drop policy if exists receipts_delete_own on app.receipts;
drop policy if exists receipt_lines_delete_own on app.receipt_lines;

revoke delete on app.receipts from authenticated;
revoke delete on app.receipt_lines from authenticated;
