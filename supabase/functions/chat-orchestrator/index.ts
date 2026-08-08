import { createClient } from 'npm:@supabase/supabase-js@2.55.0';

type JsonRecord = Record<string, unknown>;

type Conversation = {
  id: string;
  user_id: string;
  title: string;
};

type Message = {
  id: string;
  conversation_id: string;
  content_text: string;
  sequence_no: number;
};

type StocktwitsSymbolSignal = {
  rank: number;
  symbol: string;
  title: string;
  price: number;
  change: number;
  watchers: number;
};

type MarketAsset = {
  symbol: string;
  name: string;
  type: 'stock' | 'crypto' | 'fund';
  price: number;
  change1m: number;
  change3m: number;
  change6m: number;
  change1y: number;
  watchers: number;
};

type MarketComment = {
  id: string;
  symbol: string;
  date: string;
  sentiment: 'bullish' | 'bearish' | 'neutral';
  topic: 'earnings' | 'macro' | 'technical' | 'news' | 'valuation';
  text: string;
};

type AgentPayload = {
  assistantText: string;
  insight: {
    title: string;
    description: string;
    tags: string[];
    confidence: number;
  };
  chart: {
    title: string;
    labels: string[];
    values: number[];
  };
  summary: {
    contentText: string;
    keyPoints: string[];
  };
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const authorization = req.headers.get('Authorization');

    if (!authorization) {
      return json({ error: 'Missing Authorization header' }, 401);
    }

    const supabase = createClient(getSupabaseUrl(), getSupabasePublishableKey(), {
      global: {
        headers: {
          Authorization: authorization,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return json({ error: userError?.message ?? 'User not found' }, 401);
    }

    const body = (await req.json()) as {
      conversation?: Conversation;
      userMessage?: Message;
      requestedSymbols?: string[];
      assetSnapshot?: MarketAsset[];
      commentSnapshot?: MarketComment[];
      stocktwitsSnapshot?: StocktwitsSymbolSignal[];
    };

    const conversation = body.conversation;
    const userMessage = body.userMessage;
    const requestedSymbols = normalizeSymbols(body.requestedSymbols);
    const assetSnapshot = Array.isArray(body.assetSnapshot) ? body.assetSnapshot : [];
    const staticCommentSnapshot = Array.isArray(body.commentSnapshot) ? body.commentSnapshot : [];
    const stocktwitsSnapshot = Array.isArray(body.stocktwitsSnapshot) ? body.stocktwitsSnapshot : [];

    if (!conversation || !userMessage) {
      return json({ error: 'conversation and userMessage are required' }, 400);
    }

    if (conversation.user_id !== user.id || userMessage.conversation_id !== conversation.id) {
      return json({ error: 'Conversation ownership mismatch' }, 403);
    }

    const liveCommentResult = await fetchLiveComments(requestedSymbols);
    const commentSnapshot = liveCommentResult.comments.length > 0 ? liveCommentResult.comments : staticCommentSnapshot;

    const startedAt = new Date();
    const { data: run, error: runError } = await supabase
      .from('agent_runs')
      .insert({
        conversation_id: conversation.id,
        user_id: user.id,
        status: 'running',
        model_name: getNvidiaModel(),
        started_at: startedAt.toISOString(),
      })
      .select('*')
      .single();

    if (runError) {
      throw runError;
    }

    try {
      const { error: initialEventsError } = await insertEvents(supabase, [
        {
          run_id: run.id,
          event_type: 'run.started',
          payload: { label: 'Run started', detail: `NVIDIA orchestrator started with ${getNvidiaModel()}.` },
          sequence_no: 0,
        },
        {
          run_id: run.id,
          event_type: 'insight.extraction.started',
          payload: {
            label: 'Market context loaded',
            detail: describeMarketSnapshot(assetSnapshot, commentSnapshot, stocktwitsSnapshot, liveCommentResult.note),
          },
          sequence_no: 1,
        },
      ]);

      if (initialEventsError) {
        throw initialEventsError;
      }

      const agentPayload = await callNvidiaAgent(userMessage.content_text, {
        assets: assetSnapshot,
        comments: commentSnapshot,
        requestedSymbols,
        liveCommentNote: liveCommentResult.note,
        trending: stocktwitsSnapshot,
      });

      const { data: assistantMessage, error: assistantMessageError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversation.id,
          run_id: run.id,
          role: 'assistant',
          content_text: agentPayload.assistantText,
          content_json: {
            source: 'nvidia-chat-orchestrator',
            model: getNvidiaModel(),
            asset_symbols: assetSnapshot.map((asset) => asset.symbol),
            requested_symbols: requestedSymbols,
            stocktwits_symbols: stocktwitsSnapshot.map((symbol) => symbol.symbol),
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
          run_id: run.id,
          user_id: user.id,
          insight_type: 'summary',
          title: agentPayload.insight.title,
          description: agentPayload.insight.description,
          payload: {
            source_message_id: userMessage.id,
            tags: agentPayload.insight.tags,
            requested_symbols: requestedSymbols,
            asset_snapshot: assetSnapshot,
            comment_snapshot: commentSnapshot,
            live_comment_note: liveCommentResult.note,
            stocktwits_snapshot: stocktwitsSnapshot,
          },
          confidence: clampConfidence(agentPayload.insight.confidence),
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
          run_id: run.id,
          user_id: user.id,
          chart_type: 'bar',
          title: agentPayload.chart.title,
          spec_json: normalizeChartSpec(agentPayload.chart),
          source_window: {
            conversation_id: conversation.id,
            generated_from: userMessage.id,
            source: 'market-snapshot',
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
          user_id: user.id,
          conversation_id: conversation.id,
          summary_type: 'session',
          content_text: agentPayload.summary.contentText,
          content_json: {
            key_points: agentPayload.summary.keyPoints,
            source_message_id: userMessage.id,
            run_id: run.id,
          },
          source_run_id: run.id,
        })
        .select('*')
        .single();

      if (summaryError) {
        throw summaryError;
      }

      const completedAt = new Date();
      const { error: finalEventsError } = await insertEvents(supabase, [
        {
          run_id: run.id,
          event_type: 'message.completed',
          payload: { label: 'Assistant response saved', detail: agentPayload.assistantText.slice(0, 120) },
          sequence_no: 2,
        },
        {
          run_id: run.id,
          event_type: 'insight.extraction.completed',
          payload: { label: 'Insight saved', detail: agentPayload.insight.title },
          sequence_no: 3,
        },
        {
          run_id: run.id,
          event_type: 'chart.build.completed',
          payload: { label: 'Chart ready', detail: agentPayload.chart.title },
          sequence_no: 4,
        },
        {
          run_id: run.id,
          event_type: 'run.completed',
          payload: { label: 'Run completed', detail: 'NVIDIA orchestrator finished successfully.' },
          sequence_no: 5,
        },
      ]);

      if (finalEventsError) {
        throw finalEventsError;
      }

      const { data: completedRun, error: completedRunError } = await supabase
        .from('agent_runs')
        .update({
          status: 'completed',
          latency_ms: completedAt.getTime() - startedAt.getTime(),
          completed_at: completedAt.toISOString(),
        })
        .eq('id', run.id)
        .select('*')
        .single();

      if (completedRunError) {
        throw completedRunError;
      }

      const { data: events, error: eventsError } = await supabase
        .from('run_events')
        .select('*')
        .eq('run_id', run.id)
        .order('sequence_no', { ascending: true });

      if (eventsError) {
        throw eventsError;
      }

      return json({
        assistantMessage,
        run: completedRun,
        events: events ?? [],
        insight,
        chartSpec,
        summary,
      });
    } catch (error) {
      const completedAt = new Date();
      const message = error instanceof Error ? error.message : 'Agent run failed';

      await insertEvents(supabase, [
        {
          run_id: run.id,
          event_type: 'run.failed',
          payload: { label: 'Run failed', detail: message },
          sequence_no: 99,
        },
      ]);

      await supabase
        .from('agent_runs')
        .update({
          status: 'failed',
          error_code: 'agent_orchestration_failed',
          error_message: message,
          latency_ms: completedAt.getTime() - startedAt.getTime(),
          completed_at: completedAt.toISOString(),
        })
        .eq('id', run.id);

      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected orchestrator failure';
    return json({ error: message }, 500);
  }
});

async function callNvidiaAgent(
  userMessage: string,
  marketContext: {
    assets: MarketAsset[];
    comments: MarketComment[];
    requestedSymbols: string[];
    liveCommentNote: string | null;
    trending: StocktwitsSymbolSignal[];
  },
): Promise<AgentPayload> {
  const response = await fetch(`${getNvidiaBaseUrl().replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getRequiredEnv('NVIDIA_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: getNvidiaModel(),
      temperature: 0.2,
      max_tokens: 900,
      messages: [
        {
          role: 'system',
          content:
            'You are a market conversation analytics agent. Return only strict JSON with keys assistantText, insight, chart, summary. Answer in Turkish when the user writes Turkish; otherwise answer in English. Analyze the assets the user asked about independently from trending symbols. If the user asks for a chart, graph, comparison, or visualization, make chart.labels and chart.values directly reflect that request. For comparison questions, use 1m, 3m, 6m, and 1y asset changes when available. For comment questions, summarize comments for the requested symbol/date, group them by content topic or sentiment, and produce chart values from those groups. Keep prose concise and operational. Do not present the data as live market prices unless the context says it is live.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            task:
              'Analyze the user message together with requested asset snapshots, comment snapshots, and trending Stocktwits symbols. Persistible output must be useful for a dashboard: assistant answer, one summary insight, one bar chart spec, and a short session summary.',
            userMessage,
            marketContext,
            requiredShape: {
              assistantText: 'string',
              insight: { title: 'string', description: 'string', tags: ['string'], confidence: 'number 0..1' },
              chart: { title: 'string', labels: ['string'], values: ['number'] },
              summary: { contentText: 'string', keyPoints: ['string'] },
            },
          }),
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`NVIDIA API failed with ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;

  if (typeof content !== 'string') {
    throw new Error('NVIDIA API returned an empty assistant message.');
  }

  return normalizeAgentPayload(parseJsonObject(content), userMessage, marketContext);
}

function parseJsonObject(content: string): JsonRecord {
  const trimmed = content.trim();

  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);

    if (!match) {
      throw new Error('NVIDIA response did not contain JSON.');
    }

    return JSON.parse(match[0]);
  }
}

function normalizeAgentPayload(
  raw: JsonRecord,
  userMessage: string,
  marketContext: {
    assets: MarketAsset[];
    comments: MarketComment[];
    requestedSymbols: string[];
    liveCommentNote: string | null;
    trending: StocktwitsSymbolSignal[];
  },
): AgentPayload {
  const insight = isRecord(raw.insight) ? raw.insight : {};
  const chart = isRecord(raw.chart) ? raw.chart : {};
  const summary = isRecord(raw.summary) ? raw.summary : {};
  const fallbackLabels =
    marketContext.comments.length > 0
      ? [...new Set(marketContext.comments.map((comment) => comment.topic))]
      : marketContext.assets.length > 0
        ? marketContext.assets.slice(0, 5).map((asset) => asset.symbol)
        : marketContext.requestedSymbols.length > 0
          ? marketContext.requestedSymbols.slice(0, 5)
          : marketContext.trending.slice(0, 5).map((symbol) => symbol.symbol);
  const fallbackValues =
    marketContext.comments.length > 0
      ? fallbackLabels.map((label) => marketContext.comments.filter((comment) => comment.topic === label).length)
      : marketContext.assets.length > 0
        ? marketContext.assets.slice(0, 5).map((asset) => Math.max(0, Math.round(asset.change3m)))
        : marketContext.requestedSymbols.length > 0
          ? marketContext.requestedSymbols.slice(0, 5).map(() => 1)
          : marketContext.trending.slice(0, 5).map((symbol) => Math.max(0, Math.round(symbol.watchers / 1000)));

  return {
    assistantText: asString(raw.assistantText, `I analyzed the market conversation signal: ${userMessage}`),
    insight: {
      title: asString(insight.title, 'Market conversation signal captured'),
      description: asString(insight.description, userMessage.slice(0, 180)),
      tags: asStringArray(insight.tags, ['market', 'conversation']),
      confidence: typeof insight.confidence === 'number' ? insight.confidence : 0.72,
    },
    chart: {
      title: asString(chart.title, 'Stocktwits watcher intensity'),
      labels: asStringArray(chart.labels, fallbackLabels.length > 0 ? fallbackLabels : ['Market signal']),
      values: asNumberArray(chart.values, fallbackValues.length > 0 ? fallbackValues : [1]),
    },
    summary: {
      contentText: asString(summary.contentText, `Session summary: ${userMessage.slice(0, 180)}`),
      keyPoints: asStringArray(summary.keyPoints, ['NVIDIA analysis completed']),
    },
  };
}

function normalizeChartSpec(chart: AgentPayload['chart']) {
  const length = Math.min(chart.labels.length, chart.values.length, 8);
  const labels = chart.labels.slice(0, length);
  const values = chart.values.slice(0, length).map((value) => Math.max(0, value));

  return {
    labels: labels.length > 0 ? labels : ['Market signal'],
    values: values.length > 0 ? values : [1],
  };
}

async function insertEvents(supabase: ReturnType<typeof createClient>, rows: JsonRecord[]) {
  return await supabase.from('run_events').insert(rows).select('*').order('sequence_no', { ascending: true });
}

function getSupabaseUrl() {
  return getRequiredEnv('SUPABASE_URL');
}

function getSupabasePublishableKey() {
  const publishableKeys = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');

  if (publishableKeys) {
    const parsed = JSON.parse(publishableKeys) as Record<string, string>;
    const firstKey = Object.values(parsed)[0];

    if (firstKey) {
      return firstKey;
    }
  }

  return Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? getRequiredEnv('SUPABASE_ANON_KEY');
}

function getNvidiaBaseUrl() {
  return Deno.env.get('NVIDIA_BASE_URL') ?? 'https://integrate.api.nvidia.com/v1';
}

function getNvidiaModel() {
  return Deno.env.get('NVIDIA_MODEL') ?? 'z-ai/glm-5.2';
}

function getStocktwitsApiBaseUrl() {
  return Deno.env.get('STOCKTWITS_API_BASE_URL')?.replace(/\/$/, '') ?? null;
}

function getRequiredEnv(name: string) {
  const value = Deno.env.get(name);

  if (!value) {
    throw new Error(`${name} is not configured.`);
  }

  return value;
}

function describeMarketSnapshot(
  assets: MarketAsset[],
  comments: MarketComment[],
  trending: StocktwitsSymbolSignal[],
  liveCommentNote: string | null,
) {
  const assetPart = assets.length > 0 ? `assets ${assets.map((asset) => asset.symbol).join(', ')}` : 'no requested assets';
  const requestedPart = assets.length === 0 && comments.length === 0 ? 'requested symbols will be analyzed by symbol/comment availability' : null;
  const commentPart = comments.length > 0 ? `${comments.length} comments` : 'no comments';
  const trendPart = trending.length > 0 ? `${trending.length} trending symbols` : 'no trending symbols';

  return `Loaded ${assetPart}, ${commentPart}, and ${trendPart}.${requestedPart ? ` ${requestedPart}.` : ''}${liveCommentNote ? ` ${liveCommentNote}` : ''}`;
}

function normalizeSymbols(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return [
    ...new Set(
      value
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.replace(/^\$/, '').trim().toUpperCase())
        .filter((item) => /^[A-Z][A-Z0-9.]{0,9}$/.test(item)),
    ),
  ];
}

async function fetchLiveComments(symbols: string[]) {
  if (symbols.length === 0) {
    return { comments: [] as MarketComment[], note: null as string | null };
  }

  const comments: MarketComment[] = [];
  const notes: string[] = [];

  for (const symbol of symbols.slice(0, 5)) {
    try {
      const symbolComments = await fetchLiveCommentsForSymbol(symbol);
      comments.push(...symbolComments);
      notes.push(symbolComments.length > 0 ? `${symbol}: ${symbolComments.length} live comments loaded.` : `${symbol}: no live comments returned.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'live fetch failed';
      notes.push(`${symbol}: ${message}`);
    }
  }

  return {
    comments,
    note: notes.join(' '),
  };
}

async function fetchLiveCommentsForSymbol(symbol: string): Promise<MarketComment[]> {
  const providerBaseUrl = getStocktwitsApiBaseUrl();
  const providerKey = Deno.env.get('STOCKTWITS_API_KEY');

  if (providerBaseUrl && providerKey) {
    const start = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const response = await fetch(`${providerBaseUrl}/messages?symbol=${encodeURIComponent(symbol)}&start=${start}&limit=30`, {
      headers: {
        'x-api-key': providerKey,
      },
    });

    if (!response.ok) {
      throw new Error(`provider failed with ${response.status}`);
    }

    const data = await response.json();
    return normalizeExternalMessages(symbol, Array.isArray(data?.messages) ? data.messages : []);
  }

  const response = await fetch(`https://api.stocktwits.com/api/2/streams/symbol/${encodeURIComponent(symbol)}.json?limit=30`);

  if (!response.ok) {
    throw new Error(`Stocktwits public stream failed with ${response.status}; set STOCKTWITS_API_KEY for live app access.`);
  }

  const data = await response.json();
  return normalizeExternalMessages(symbol, Array.isArray(data?.messages) ? data.messages : []);
}

function normalizeExternalMessages(symbol: string, messages: unknown[]): MarketComment[] {
  return messages.slice(0, 30).map((message, index) => {
    const record = isRecord(message) ? message : {};
    const body = asString(record.body ?? record.text, '');
    const sentiment = normalizeSentiment(record.sentiment);

    return {
      id: asString(record.id, `${symbol}-${index}`),
      symbol,
      date: asString(record.created_at, new Date().toISOString()).slice(0, 10),
      sentiment,
      topic: inferTopic(body),
      text: body,
    };
  }).filter((comment) => comment.text.length > 0);
}

function normalizeSentiment(value: unknown): MarketComment['sentiment'] {
  if (isRecord(value) && typeof value.basic === 'string') {
    return normalizeSentiment(value.basic);
  }

  if (typeof value === 'string') {
    const lower = value.toLowerCase();

    if (lower.includes('bull')) {
      return 'bullish';
    }

    if (lower.includes('bear')) {
      return 'bearish';
    }
  }

  return 'neutral';
}

function inferTopic(text: string): MarketComment['topic'] {
  const lower = text.toLowerCase();

  if (lower.includes('earnings') || lower.includes('sales') || lower.includes('margin') || lower.includes('quarter')) {
    return 'earnings';
  }

  if (lower.includes('fed') || lower.includes('china') || lower.includes('macro') || lower.includes('market')) {
    return 'macro';
  }

  if (lower.includes('support') || lower.includes('breakout') || lower.includes('price action') || lower.includes('premarket')) {
    return 'technical';
  }

  if (lower.includes('news') || lower.includes('report') || lower.includes('analyst') || lower.includes('reuters')) {
    return 'news';
  }

  return 'valuation';
}

function clampConfidence(value: number) {
  if (!Number.isFinite(value)) {
    return 0.72;
  }

  return Math.max(0, Math.min(1, value));
}

function json(body: JsonRecord, status = 200) {
  return Response.json(body, {
    status,
    headers: corsHeaders,
  });
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback: string) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function asStringArray(value: unknown, fallback: string[]) {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const strings = value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim());
  return strings.length > 0 ? strings : fallback;
}

function asNumberArray(value: unknown, fallback: number[]) {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const numbers = value
    .map((item) => (typeof item === 'number' ? item : Number(item)))
    .filter((item) => Number.isFinite(item));

  return numbers.length > 0 ? numbers : fallback;
}
