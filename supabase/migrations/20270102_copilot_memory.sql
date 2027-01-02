-- ZwinCar AI Ops Copilot : Mémoire persistante (historique sessions, notes métier long-terme, audit & idempotency)

CREATE TABLE IF NOT EXISTS public.copilot_sessions (
    context_key TEXT PRIMARY KEY, -- ex: 'booking:ZW-VB1620', 'phone:37065995283', 'global'
    messages JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_by TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.copilot_memory_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope TEXT NOT NULL DEFAULT 'global', -- 'global', 'partner:<id>', 'hub:agadir', 'booking:ZW-...'
    content TEXT NOT NULL,
    created_by TEXT NOT NULL DEFAULT 'admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_copilot_memory_created ON public.copilot_memory_notes (created_at DESC);

CREATE TABLE IF NOT EXISTS public.copilot_executions (
    idempotency_key TEXT PRIMARY KEY,
    context_key TEXT NOT NULL,
    action_type TEXT NOT NULL,
    executed_by TEXT NOT NULL,
    status TEXT NOT NULL,
    result JSONB NOT NULL DEFAULT '{}'::jsonb,
    executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
