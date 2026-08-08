export type JsonRecord = Record<string, unknown>;

export type Profile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  timezone: string;
  created_at: string;
  updated_at: string;
};

export type Conversation = {
  id: string;
  user_id: string;
  title: string;
  status: 'active' | 'archived' | 'deleted';
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  run_id: string | null;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content_text: string;
  content_json: JsonRecord;
  sequence_no: number;
  created_at: string;
};

export type AgentRun = {
  id: string;
  conversation_id: string;
  user_id: string;
  parent_run_id: string | null;
  status: 'queued' | 'running' | 'streaming' | 'extracting' | 'visualizing' | 'completed' | 'failed' | 'cancelled';
  model_name: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  latency_ms: number | null;
  error_code: string | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
};

export type RunEvent = {
  id: string;
  run_id: string;
  event_type:
    | 'run.started'
    | 'message.delta'
    | 'message.completed'
    | 'insight.extraction.started'
    | 'insight.extraction.completed'
    | 'chart.build.started'
    | 'chart.build.completed'
    | 'run.failed'
    | 'run.completed';
  payload: JsonRecord;
  sequence_no: number;
  created_at: string;
};

export type Insight = {
  id: string;
  conversation_id: string;
  run_id: string | null;
  user_id: string;
  insight_type: 'topic' | 'sentiment' | 'action' | 'goal' | 'decision' | 'entity' | 'summary';
  title: string;
  description: string | null;
  payload: JsonRecord;
  confidence: number | null;
  occurred_at: string | null;
  created_at: string;
};

export type ChartSpec = {
  id: string;
  conversation_id: string | null;
  run_id: string | null;
  user_id: string;
  chart_type: 'line' | 'bar' | 'timeline';
  title: string;
  spec_version: string;
  spec_json: JsonRecord;
  source_window: JsonRecord;
  created_at: string;
};

export type Summary = {
  id: string;
  user_id: string;
  conversation_id: string | null;
  summary_type: 'session' | 'weekly' | 'rolling-memory';
  period_start: string | null;
  period_end: string | null;
  content_text: string;
  content_json: JsonRecord;
  source_run_id: string | null;
  created_at: string;
};

export type ToolLog = {
  id: string;
  run_id: string;
  tool_name: string;
  tool_source: 'internal' | 'mcp' | 'frontend';
  input_json: JsonRecord;
  output_json: JsonRecord | null;
  status: 'started' | 'completed' | 'failed';
  created_at: string;
};
