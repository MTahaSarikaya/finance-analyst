# Data Viz Assistant

React Native / Expo and Supabase starter for an agentic analytics assistant.

The product turns conversations, tasks, tool calls, approvals, and decision flow into live charts, timelines, topic maps, and summary panels.

## Setup

1. Copy `.env.example` to `.env`.
2. Fill in your Supabase project URL and publishable key.
3. For backend or Edge Function work, fill in the NVIDIA variables too:

```env
NVIDIA_API_KEY=your-nvidia-api-key
NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1
NVIDIA_MODEL=z-ai/glm-5.2

# Optional live Stocktwits-style provider for Edge Functions
STOCKTWITS_API_BASE_URL=
STOCKTWITS_API_KEY=
```

Do not prefix `NVIDIA_API_KEY` with `EXPO_PUBLIC_`; it must not be read by mobile/client code.
For deployed Supabase Edge Functions, set these same NVIDIA values as project/function secrets before invoking `chat-orchestrator`.
If you want live historical/comment search beyond the built-in snapshot, also set `STOCKTWITS_API_BASE_URL` and `STOCKTWITS_API_KEY` as Edge Function secrets.
4. Install dependencies:

```powershell
npm.cmd install
```

5. Run the app:

```powershell
npm.cmd run start
```

## Supabase Tables

Use `supabase/schema.sql` as the first database schema.

Open your Supabase project, go to SQL Editor, paste the full file, and run it. This creates:

- `profiles`
- `conversations`
- `messages`
- `agent_runs`
- `run_events`
- `insights`
- `chart_specs`
- `summaries`
- `tool_logs`

RLS is enabled on every table. Direct user-owned tables are scoped with `(select auth.uid()) = user_id` or profile `id`; conversation-scoped tables verify ownership through their parent rows.

## Project Structure

- `App.tsx`: Thin root component.
- `index.ts`: Expo registration entry.
- `src/app`: App-level screens and composition.
- `src/api`: Supabase query functions.
- `src/components`: Reusable UI components.
- `src/constants`: App constants.
- `src/data`: Temporary sample data.
- `src/lib`: Shared clients such as Supabase.
- `src/mobile`: Mobile layout wrappers.
- `src/types`: Shared TypeScript types.
