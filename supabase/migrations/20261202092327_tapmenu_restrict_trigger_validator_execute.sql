-- Trigger-only validator is not an RPC and must not be callable directly.
revoke all on function tapmenu_private.validate_order_table() from public, anon, authenticated;
