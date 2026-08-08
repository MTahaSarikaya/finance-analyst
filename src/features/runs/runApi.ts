import { supabase } from '../../lib/supabase';
import type { AgentRun, ChartSpec, Conversation, Insight, Message, RunEvent, Summary } from '../../types/database';
import { stocktwitsTrendingSymbols } from '../externalSources/stocktwitsData';
import { commentsForSymbols, extractRequestedSymbols, findMentionedAssets, marketAssets, marketComments } from '../market/marketData';

type AgentResult = {
  assistantMessage: Message;
  run: AgentRun;
  events: RunEvent[];
  insight: Insight;
  chartSpec: ChartSpec;
  summary: Summary;
};

export async function runAgent(conversation: Conversation, userMessage: Message): Promise<AgentResult> {
  const mentionedAssets = findMentionedAssets(userMessage.content_text);
  const symbols = extractRequestedSymbols(userMessage.content_text);
  const assetSnapshot = symbols.length > 0 ? mentionedAssets : marketAssets;

  const { data, error } = await supabase.functions.invoke('chat-orchestrator', {
    body: {
      conversation,
      userMessage,
      requestedSymbols: symbols,
      assetSnapshot,
      commentSnapshot: symbols.length > 0 ? commentsForSymbols(symbols) : marketComments,
      stocktwitsSnapshot: stocktwitsTrendingSymbols,
    },
  });

  if (error) {
    throw error;
  }

  return data as AgentResult;
}

export async function runMockAgent(conversation: Conversation, userMessage: Message): Promise<AgentResult> {
  const startedAt = new Date();

  const { data: run, error: runError } = await supabase
    .from('agent_runs')
    .insert({
      conversation_id: conversation.id,
      user_id: conversation.user_id,
      status: 'running',
      model_name: 'mock-orchestrator-v0',
      started_at: startedAt.toISOString(),
    })
    .select('*')
    .single();

  if (runError) {
    throw runError;
  }

  const agentRun = run as AgentRun;
  const assistantText = buildMockAssistantResponse(userMessage.content_text);
  const eventRows = buildMockRunEvents(agentRun.id, assistantText);

  const { data: events, error: eventsError } = await supabase.from('run_events').insert(eventRows).select('*');

  if (eventsError) {
    throw eventsError;
  }

  const { data: assistantMessage, error: assistantMessageError } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversation.id,
      run_id: agentRun.id,
      role: 'assistant',
      content_text: assistantText,
      content_json: {
        mock: true,
        source: 'local-run-lifecycle',
      },
      sequence_no: userMessage.sequence_no + 1,
    })
    .select('*')
    .single();

  if (assistantMessageError) {
    throw assistantMessageError;
  }

  const now = new Date().toISOString();

  const { data: insight, error: insightError } = await supabase
    .from('insights')
    .insert({
      conversation_id: conversation.id,
      run_id: agentRun.id,
      user_id: conversation.user_id,
      insight_type: 'summary',
      title: 'Conversation signal captured',
      description: userMessage.content_text.slice(0, 160),
      payload: {
        source_message_id: userMessage.id,
        tags: inferSignalTags(userMessage.content_text),
      },
      confidence: 0.72,
      occurred_at: now,
    })
    .select('*')
    .single();

  if (insightError) {
    throw insightError;
  }

  const { data: chartSpec, error: chartSpecError } = await supabase
    .from('chart_specs')
    .insert({
      conversation_id: conversation.id,
      run_id: agentRun.id,
      user_id: conversation.user_id,
      chart_type: 'bar',
      title: 'Topic frequency preview',
      spec_json: {
        labels: ['Decisions', 'Tasks', 'Risks'],
        values: buildTopicPreviewValues(userMessage.content_text),
      },
      source_window: {
        conversation_id: conversation.id,
        generated_from: userMessage.id,
      },
    })
    .select('*')
    .single();

  if (chartSpecError) {
    throw chartSpecError;
  }

  const { data: summary, error: summaryError } = await supabase
    .from('summaries')
    .insert({
      user_id: conversation.user_id,
      conversation_id: conversation.id,
      summary_type: 'session',
      content_text: `Session summary: ${userMessage.content_text.slice(0, 180)}`,
      content_json: {
        source_message_id: userMessage.id,
        run_id: agentRun.id,
      },
      source_run_id: agentRun.id,
    })
    .select('*')
    .single();

  if (summaryError) {
    throw summaryError;
  }

  const completedAt = new Date();

  const { data: completedRun, error: completedRunError } = await supabase
    .from('agent_runs')
    .update({
      status: 'completed',
      latency_ms: completedAt.getTime() - startedAt.getTime(),
      completed_at: completedAt.toISOString(),
    })
    .eq('id', agentRun.id)
    .select('*')
    .single();

  if (completedRunError) {
    throw completedRunError;
  }

  return {
    assistantMessage: assistantMessage as Message,
    run: completedRun as AgentRun,
    events: (events ?? []) as RunEvent[],
    insight: insight as Insight,
    chartSpec: chartSpec as ChartSpec,
    summary: summary as Summary,
  };
}

export async function listLatestRunEvents(conversationId: string) {
  const { data: runs, error: runsError } = await supabase
    .from('agent_runs')
    .select('id')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(1);

  if (runsError) {
    throw runsError;
  }

  const latestRunId = runs?.[0]?.id;

  if (!latestRunId) {
    return [];
  }

  const { data, error } = await supabase
    .from('run_events')
    .select('*')
    .eq('run_id', latestRunId)
    .order('sequence_no', { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as RunEvent[];
}

export async function listRunLogs() {
  const { data, error } = await supabase
    .from('agent_runs')
    .select('*, run_events(*)')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) {
    throw error;
  }

  return (data ?? []).map((run) => ({
    ...run,
    run_events: [...((run as { run_events?: RunEvent[] }).run_events ?? [])].sort((a, b) => a.sequence_no - b.sequence_no),
  })) as (AgentRun & { run_events: RunEvent[] })[];
}

function buildMockRunEvents(runId: string, assistantText: string) {
  return [
    {
      run_id: runId,
      event_type: 'run.started',
      payload: { label: 'Run started', detail: 'Created a local mock orchestrator run.' },
      sequence_no: 0,
    },
    {
      run_id: runId,
      event_type: 'message.delta',
      payload: { label: 'Message delta', detail: assistantText.slice(0, 80) },
      sequence_no: 1,
    },
    {
      run_id: runId,
      event_type: 'insight.extraction.started',
      payload: { label: 'Extracting insights', detail: 'Scanning for topics, tasks, decisions, and risks.' },
      sequence_no: 2,
    },
    {
      run_id: runId,
      event_type: 'insight.extraction.completed',
      payload: { label: 'Insight saved', detail: 'Created one structured summary insight.' },
      sequence_no: 3,
    },
    {
      run_id: runId,
      event_type: 'chart.build.completed',
      payload: { label: 'Chart ready', detail: 'Generated a topic frequency chart spec.' },
      sequence_no: 4,
    },
    {
      run_id: runId,
      event_type: 'run.completed',
      payload: { label: 'Run completed', detail: 'Mock lifecycle finished successfully.' },
      sequence_no: 5,
    },
  ];
}

function buildMockAssistantResponse(input: string) {
  return `I saved this conversation signal and prepared a first analytics pass: ${input}`;
}

function inferSignalTags(input: string) {
  const lower = input.toLowerCase();
  const tags = [];

  if (lower.includes('decide') || lower.includes('karar')) {
    tags.push('decision');
  }

  if (lower.includes('task') || lower.includes('todo') || lower.includes('yap')) {
    tags.push('task');
  }

  if (lower.includes('risk') || lower.includes('blocker') || lower.includes('engel')) {
    tags.push('risk');
  }

  return tags.length > 0 ? tags : ['summary'];
}

function buildTopicPreviewValues(input: string) {
  const tags = inferSignalTags(input);

  return [tags.includes('decision') ? 2 : 1, tags.includes('task') ? 2 : 1, tags.includes('risk') ? 2 : 1];
}
