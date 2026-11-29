-- Distributed Rate Limiting table & atomic RPC for Next.js API routes
-- Works across multiple serverless instances and survives restarts.

CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  reset_at TIMESTAMPTZ NOT NULL,
  locked_until TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON public.rate_limits (reset_at);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- Service role only: block direct anon/authenticated browser access
REVOKE ALL ON TABLE public.rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_key TEXT,
  p_limit INTEGER,
  p_window_ms BIGINT,
  p_lock_ms BIGINT DEFAULT NULL
)
RETURNS TABLE (
  allowed BOOLEAN,
  retry_after INTEGER,
  current_count INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_window_interval INTERVAL := (p_window_ms || ' milliseconds')::INTERVAL;
  v_lock_interval INTERVAL := (COALESCE(p_lock_ms, p_window_ms) || ' milliseconds')::INTERVAL;
  v_row public.rate_limits%ROWTYPE;
BEGIN
  -- Opportunistic cleanup of expired rows (~1% of calls) to keep table small
  IF random() < 0.01 THEN
    DELETE FROM public.rate_limits
    WHERE reset_at < v_now AND (locked_until IS NULL OR locked_until < v_now);
  END IF;

  SELECT * INTO v_row FROM public.rate_limits WHERE key = p_key FOR UPDATE;

  IF FOUND AND v_row.locked_until IS NOT NULL AND v_row.locked_until > v_now THEN
    RETURN QUERY SELECT
      FALSE,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_row.locked_until - v_now)))::INTEGER),
      v_row.count;
    RETURN;
  END IF;

  IF NOT FOUND OR v_row.reset_at <= v_now THEN
    INSERT INTO public.rate_limits (key, count, reset_at, locked_until, updated_at)
    VALUES (p_key, 1, v_now + v_window_interval, NULL, v_now)
    ON CONFLICT (key) DO UPDATE
      SET count = 1,
          reset_at = v_now + v_window_interval,
          locked_until = NULL,
          updated_at = v_now;

    RETURN QUERY SELECT TRUE, 0, 1;
    RETURN;
  END IF;

  v_row.count := v_row.count + 1;

  IF v_row.count > p_limit THEN
    UPDATE public.rate_limits
      SET count = v_row.count,
          locked_until = v_now + v_lock_interval,
          updated_at = v_now
      WHERE key = p_key;

    RETURN QUERY SELECT
      FALSE,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM v_lock_interval))::INTEGER),
      v_row.count;
    RETURN;
  END IF;

  UPDATE public.rate_limits
    SET count = v_row.count,
        updated_at = v_now
    WHERE key = p_key;

  RETURN QUERY SELECT TRUE, 0, v_row.count;
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(TEXT, INTEGER, BIGINT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(TEXT, INTEGER, BIGINT, BIGINT) TO service_role;
