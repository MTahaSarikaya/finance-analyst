create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'New conversation',
  status text not null default 'active' check (status in ('active', 'archived', 'deleted')),
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_run_id uuid references public.agent_runs(id) on delete set null,
  status text not null default 'queued' check (
    status in ('queued', 'running', 'streaming', 'extracting', 'visualizing', 'completed', 'failed', 'cancelled')
  ),
  model_name text,
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  error_code text,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  run_id uuid references public.agent_runs(id) on delete set null,
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content_text text not null default '',
  content_json jsonb not null default '{}',
  sequence_no integer not null check (sequence_no >= 0),
  created_at timestamptz not null default now(),
  unique (conversation_id, sequence_no)
);

create table if not exists public.run_events (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs(id) on delete cascade,
  event_type text not null check (
    event_type in (
      'run.started',
      'message.delta',
      'message.completed',
      'insight.extraction.started',
      'insight.extraction.completed',
      'chart.build.started',
      'chart.build.completed',
      'run.failed',
      'run.completed'
    )
  ),
  payload jsonb not null default '{}',
  sequence_no integer not null check (sequence_no >= 0),
  created_at timestamptz not null default now(),
  unique (run_id, sequence_no)
);

create table if not exists public.insights (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  run_id uuid references public.agent_runs(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  insight_type text not null check (insight_type in ('topic', 'sentiment', 'action', 'goal', 'decision', 'entity', 'summary')),
  title text not null,
  description text,
  payload jsonb not null default '{}',
  confidence numeric(4, 3) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  occurred_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.chart_specs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete cascade,
  run_id uuid references public.agent_runs(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  chart_type text not null check (chart_type in ('line', 'bar', 'timeline')),
  title text not null,
  spec_version text not null default '1.0',
  spec_json jsonb not null default '{}',
  source_window jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  summary_type text not null check (summary_type in ('session', 'weekly', 'rolling-memory')),
  period_start timestamptz,
  period_end timestamptz,
  content_text text not null default '',
  content_json jsonb not null default '{}',
  source_run_id uuid references public.agent_runs(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.tool_logs (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.agent_runs(id) on delete cascade,
  tool_name text not null,
  tool_source text not null check (tool_source in ('internal', 'mcp', 'frontend')),
  input_json jsonb not null default '{}',
  output_json jsonb,
  status text not null check (status in ('started', 'completed', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists conversations_user_last_message_idx on public.conversations(user_id, last_message_at desc);
create index if not exists messages_conversation_sequence_idx on public.messages(conversation_id, sequence_no);
create index if not exists agent_runs_user_created_idx on public.agent_runs(user_id, created_at desc);
create index if not exists agent_runs_conversation_created_idx on public.agent_runs(conversation_id, created_at desc);
create index if not exists run_events_run_sequence_idx on public.run_events(run_id, sequence_no);
create index if not exists insights_user_type_created_idx on public.insights(user_id, insight_type, created_at desc);
create index if not exists insights_conversation_created_idx on public.insights(conversation_id, created_at desc);
create index if not exists chart_specs_user_created_idx on public.chart_specs(user_id, created_at desc);
create index if not exists summaries_user_type_created_idx on public.summaries(user_id, summary_type, created_at desc);
create index if not exists tool_logs_run_created_idx on public.tool_logs(run_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.agent_runs enable row level security;
alter table public.messages enable row level security;
alter table public.run_events enable row level security;
alter table public.insights enable row level security;
alter table public.chart_specs enable row level security;
alter table public.summaries enable row level security;
alter table public.tool_logs enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.profiles,
  public.conversations,
  public.agent_runs,
  public.messages,
  public.run_events,
  public.insights,
  public.chart_specs,
  public.summaries,
  public.tool_logs
to authenticated;

revoke truncate, references, trigger on table
  public.profiles,
  public.conversations,
  public.agent_runs,
  public.messages,
  public.run_events,
  public.insights,
  public.chart_specs,
  public.summaries,
  public.tool_logs
from authenticated;

revoke all on table
  public.profiles,
  public.conversations,
  public.agent_runs,
  public.messages,
  public.run_events,
  public.insights,
  public.chart_specs,
  public.summaries,
  public.tool_logs
from anon;

drop policy if exists "Users can select their own profile" on public.profiles;
drop policy if exists "Users can insert their own profile" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;
drop policy if exists "Users can delete their own profile" on public.profiles;

create policy "Users can select their own profile"
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

create policy "Users can insert their own profile"
on public.profiles
for insert
to authenticated
with check ((select auth.uid()) = id);

create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "Users can delete their own profile"
on public.profiles
for delete
to authenticated
using ((select auth.uid()) = id);

drop policy if exists "Users can select their conversations" on public.conversations;
drop policy if exists "Users can insert their conversations" on public.conversations;
drop policy if exists "Users can update their conversations" on public.conversations;
drop policy if exists "Users can delete their conversations" on public.conversations;

create policy "Users can select their conversations"
on public.conversations
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can insert their conversations"
on public.conversations
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can update their conversations"
on public.conversations
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their conversations"
on public.conversations
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can select their agent runs" on public.agent_runs;
drop policy if exists "Users can insert their agent runs" on public.agent_runs;
drop policy if exists "Users can update their agent runs" on public.agent_runs;
drop policy if exists "Users can delete their agent runs" on public.agent_runs;

create policy "Users can select their agent runs"
on public.agent_runs
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can insert their agent runs"
on public.agent_runs
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.conversations
    where conversations.id = agent_runs.conversation_id
    and conversations.user_id = (select auth.uid())
  )
);

create policy "Users can update their agent runs"
on public.agent_runs
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their agent runs"
on public.agent_runs
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can select messages in their conversations" on public.messages;
drop policy if exists "Users can insert messages in their conversations" on public.messages;
drop policy if exists "Users can update messages in their conversations" on public.messages;
drop policy if exists "Users can delete messages in their conversations" on public.messages;

create policy "Users can select messages in their conversations"
on public.messages
for select
to authenticated
using (exists (
  select 1 from public.conversations
  where conversations.id = messages.conversation_id
  and conversations.user_id = (select auth.uid())
));

create policy "Users can insert messages in their conversations"
on public.messages
for insert
to authenticated
with check (
  exists (
    select 1 from public.conversations
    where conversations.id = messages.conversation_id
    and conversations.user_id = (select auth.uid())
  )
  and (
    run_id is null
    or exists (
      select 1 from public.agent_runs
      where agent_runs.id = messages.run_id
      and agent_runs.user_id = (select auth.uid())
    )
  )
);

create policy "Users can update messages in their conversations"
on public.messages
for update
to authenticated
using (exists (
  select 1 from public.conversations
  where conversations.id = messages.conversation_id
  and conversations.user_id = (select auth.uid())
))
with check (exists (
  select 1 from public.conversations
  where conversations.id = messages.conversation_id
  and conversations.user_id = (select auth.uid())
));

create policy "Users can delete messages in their conversations"
on public.messages
for delete
to authenticated
using (exists (
  select 1 from public.conversations
  where conversations.id = messages.conversation_id
  and conversations.user_id = (select auth.uid())
));

drop policy if exists "Users can select events for their runs" on public.run_events;
drop policy if exists "Users can insert events for their runs" on public.run_events;
drop policy if exists "Users can update events for their runs" on public.run_events;
drop policy if exists "Users can delete events for their runs" on public.run_events;

create policy "Users can select events for their runs"
on public.run_events
for select
to authenticated
using (exists (
  select 1 from public.agent_runs
  where agent_runs.id = run_events.run_id
  and agent_runs.user_id = (select auth.uid())
));

create policy "Users can insert events for their runs"
on public.run_events
for insert
to authenticated
with check (exists (
  select 1 from public.agent_runs
  where agent_runs.id = run_events.run_id
  and agent_runs.user_id = (select auth.uid())
));

create policy "Users can update events for their runs"
on public.run_events
for update
to authenticated
using (exists (
  select 1 from public.agent_runs
  where agent_runs.id = run_events.run_id
  and agent_runs.user_id = (select auth.uid())
))
with check (exists (
  select 1 from public.agent_runs
  where agent_runs.id = run_events.run_id
  and agent_runs.user_id = (select auth.uid())
));

create policy "Users can delete events for their runs"
on public.run_events
for delete
to authenticated
using (exists (
  select 1 from public.agent_runs
  where agent_runs.id = run_events.run_id
  and agent_runs.user_id = (select auth.uid())
));

drop policy if exists "Users can select their insights" on public.insights;
drop policy if exists "Users can insert their insights" on public.insights;
drop policy if exists "Users can update their insights" on public.insights;
drop policy if exists "Users can delete their insights" on public.insights;

create policy "Users can select their insights"
on public.insights
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can insert their insights"
on public.insights
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can update their insights"
on public.insights
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their insights"
on public.insights
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can select their chart specs" on public.chart_specs;
drop policy if exists "Users can insert their chart specs" on public.chart_specs;
drop policy if exists "Users can update their chart specs" on public.chart_specs;
drop policy if exists "Users can delete their chart specs" on public.chart_specs;

create policy "Users can select their chart specs"
on public.chart_specs
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can insert their chart specs"
on public.chart_specs
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can update their chart specs"
on public.chart_specs
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their chart specs"
on public.chart_specs
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can select their summaries" on public.summaries;
drop policy if exists "Users can insert their summaries" on public.summaries;
drop policy if exists "Users can update their summaries" on public.summaries;
drop policy if exists "Users can delete their summaries" on public.summaries;

create policy "Users can select their summaries"
on public.summaries
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can insert their summaries"
on public.summaries
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can update their summaries"
on public.summaries
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their summaries"
on public.summaries
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can select tool logs for their runs" on public.tool_logs;
drop policy if exists "Users can insert tool logs for their runs" on public.tool_logs;
drop policy if exists "Users can update tool logs for their runs" on public.tool_logs;
drop policy if exists "Users can delete tool logs for their runs" on public.tool_logs;

create policy "Users can select tool logs for their runs"
on public.tool_logs
for select
to authenticated
using (exists (
  select 1 from public.agent_runs
  where agent_runs.id = tool_logs.run_id
  and agent_runs.user_id = (select auth.uid())
));

create policy "Users can insert tool logs for their runs"
on public.tool_logs
for insert
to authenticated
with check (exists (
  select 1 from public.agent_runs
  where agent_runs.id = tool_logs.run_id
  and agent_runs.user_id = (select auth.uid())
));

create policy "Users can update tool logs for their runs"
on public.tool_logs
for update
to authenticated
using (exists (
  select 1 from public.agent_runs
  where agent_runs.id = tool_logs.run_id
  and agent_runs.user_id = (select auth.uid())
))
with check (exists (
  select 1 from public.agent_runs
  where agent_runs.id = tool_logs.run_id
  and agent_runs.user_id = (select auth.uid())
));

create policy "Users can delete tool logs for their runs"
on public.tool_logs
for delete
to authenticated
using (exists (
  select 1 from public.agent_runs
  where agent_runs.id = tool_logs.run_id
  and agent_runs.user_id = (select auth.uid())
));
