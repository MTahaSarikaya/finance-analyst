import http from 'node:http';
import { spawn } from 'node:child_process';

const port = Number(process.env.MCP_PORT || 8797);
const stocktwitsMcpUrl = process.env.STOCKTWITS_MCP_URL || 'https://mcp.stocktwits.com/mcp';
const stocktwitsAccessToken = process.env.STOCKTWITS_MCP_ACCESS_TOKEN || '';
const stocktwitsTransport = process.env.STOCKTWITS_MCP_TRANSPORT || (stocktwitsAccessToken ? 'http' : 'stdio');
const communityCache = new Map();

class RedditStdioClient {
  constructor() {
    this.command = process.env.REDDIT_MCP_COMMAND || 'python';
    this.args = process.env.REDDIT_MCP_ARGS_JSON ? JSON.parse(process.env.REDDIT_MCP_ARGS_JSON) : ['-m', 'mcp_server_reddit'];
    this.cwd = process.env.REDDIT_MCP_CWD || process.cwd();
    this.startupTimeoutMs = Number(process.env.REDDIT_MCP_STARTUP_TIMEOUT_MS || 30000);
    this.toolTimeoutMs = Number(process.env.REDDIT_MCP_TOOL_TIMEOUT_MS || 60000);
    this.process = null; this.buffer = ''; this.nextId = 1; this.pending = new Map(); this.tools = []; this.connected = false; this.lastError = null; this.starting = null;
  }
  async start() {
    if (this.connected && this.process && !this.process.killed) return;
    if (this.starting) return this.starting;
    this.starting = new Promise((resolve, reject) => {
      console.info(`Reddit MCP starting via ${this.command} ${this.args.join(' ')} in ${this.cwd}`);
      const child = spawn(this.command, this.args, { cwd: this.cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, shell: false });
      this.process = child; this.buffer = '';
      const fail = (error) => { this.connected = false; this.lastError = error instanceof Error ? error.message : String(error); for (const item of this.pending.values()) item.reject(error); this.pending.clear(); };
      child.stdout.on('data', (chunk) => this.onData(chunk));
      child.stderr.on('data', (chunk) => { const message = chunk.toString().trim(); if (message) console.warn(`Reddit MCP: ${message.slice(0, 300)}`); });
      child.on('error', fail);
      child.on('exit', (code, signal) => { console.warn(`Reddit MCP process exited code=${code ?? 'null'} signal=${signal ?? 'null'}`); fail(new Error(`Reddit MCP process exited (${code ?? signal ?? 'unknown'})`)); });
      this.initialize().then(() => { this.connected = true; this.lastError = null; console.info(`Reddit MCP connected; tools/list returned ${this.tools.length} tools`); resolve(); }).catch((error) => { fail(error); try { child.kill(); } catch {} reject(error); });
    }).finally(() => { this.starting = null; });
    return this.starting;
  }
  onData(chunk) {
    this.buffer += chunk.toString(); const lines = this.buffer.split(/\r?\n/); this.buffer = lines.pop() || '';
    for (const line of lines) { if (!line.trim()) continue; let message; try { message = JSON.parse(line); } catch (error) { console.warn(`Reddit MCP JSON parse error: ${error.message}`); continue; } const pending = this.pending.get(message.id); if (!pending) continue; this.pending.delete(message.id); if (message.error) pending.reject(new Error(message.error.message || 'Reddit MCP request failed')); else pending.resolve(message); }
  }
  request(method, params = {}, timeoutMs = this.toolTimeoutMs) {
    if (!this.process || this.process.killed) return Promise.reject(new Error('Reddit MCP process is not running.'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => { const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`Reddit MCP ${method} timed out.`)); }, timeoutMs); this.pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } }); this.process.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
  }
  async initialize() { await this.request('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'investment-mcp-gateway', version: '0.2.0' } }, this.startupTimeoutMs); this.process.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} })}\n`); const response = await this.request('tools/list', {}, this.startupTimeoutMs); this.tools = response.result?.tools || []; }
  async call(name, args) { await this.start(); const discovered = this.tools.find((tool) => tool.name === name); if (!discovered) throw new Error(`Reddit MCP tool ${name} was not returned by tools/list.`); console.info(`Reddit MCP call ${name} ${JSON.stringify(args)}`); const startedAt = Date.now(); try { const response = await this.request('tools/call', { name, arguments: args }); if (response.result?.isError) throw new Error(response.result.content?.find((item) => item.type === 'text')?.text || `${name} failed`); console.info(`Reddit MCP ${name} completed in ${Date.now() - startedAt}ms`); return response.result?.structuredContent || JSON.parse(response.result?.content?.find((item) => item.type === 'text')?.text || '{}'); } catch (error) { this.connected = false; this.lastError = error instanceof Error ? error.message : String(error); throw error; } }
  diagnostics() { return { transport: 'stdio', connected: this.connected, processAlive: Boolean(this.process && !this.process.killed && this.process.exitCode === null), tools: this.tools.map((tool) => tool.name), lastError: this.lastError }; }
}
const redditClient = new RedditStdioClient();

let oauthProxy = null;
let oauthProxyBuffer = '';
let oauthProxyRequestId = 1;
let oauthProxyInitialized = false;
const oauthProxyPending = new Map();

function rejectOAuthProxyRequests(error) {
  for (const pending of oauthProxyPending.values()) pending.reject(error);
  oauthProxyPending.clear();
}

function handleOAuthProxyOutput(chunk) {
  oauthProxyBuffer += chunk.toString();
  const lines = oauthProxyBuffer.split(/\r?\n/);
  oauthProxyBuffer = lines.pop() || '';
  for (const line of lines) {
    if (!line.trim()) continue;
    let message;
    try { message = JSON.parse(line); } catch { continue; }
    if (message.id === undefined || message.id === null) continue;
    const pending = oauthProxyPending.get(message.id);
    if (!pending) continue;
    oauthProxyPending.delete(message.id);
    if (message.error) pending.reject(new Error(message.error.message || 'OAuth MCP proxy request failed'));
    else pending.resolve(message);
  }
}

function ensureOAuthProxy() {
  if (oauthProxy && !oauthProxy.killed) return oauthProxy;
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  oauthProxy = spawn(command, ['-y', 'mcp-remote', stocktwitsMcpUrl], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, shell: process.platform === 'win32' });
  oauthProxyInitialized = false;
  oauthProxyBuffer = '';
  oauthProxy.stdout.on('data', handleOAuthProxyOutput);
  oauthProxy.stderr.on('data', (chunk) => {
    const message = chunk.toString().trim();
    if (message && !message.includes('Please authorize this client')) console.warn(`Stocktwits OAuth proxy: ${message}`);
  });
  oauthProxy.on('error', (error) => rejectOAuthProxyRequests(error));
  oauthProxy.on('exit', (code) => {
    oauthProxy = null;
    oauthProxyInitialized = false;
    rejectOAuthProxyRequests(new Error(`Stocktwits OAuth proxy exited with code ${code ?? 'unknown'}`));
  });
  return oauthProxy;
}

function oauthProxyCall(method, params = {}) {
  const proxy = ensureOAuthProxy();
  const id = oauthProxyRequestId++;
  return new Promise((resolve, reject) => {
    oauthProxyPending.set(id, { resolve, reject });
    proxy.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`, (error) => {
      if (error) {
        oauthProxyPending.delete(id);
        reject(error);
      }
    });
  });
}

function oauthProxyNotify(method, params = {}) {
  const proxy = ensureOAuthProxy();
  proxy.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
}

async function marketChart(symbol, range = '5y', interval = '1d') {
  const response = await fetch(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}&events=div%2Csplits`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Market provider returned ${response.status}`);
  const payload = await response.json();
  const result = payload.chart?.result?.[0];
  const quote = result?.indicators?.quote?.[0];
  if (!result?.timestamp?.length || !quote) throw new Error('Market provider returned no chart data');
  const rows = result.timestamp.map((timestamp, index) => ({ timestamp, open: quote.open?.[index], close: quote.close?.[index], volume: quote.volume?.[index], high: quote.high?.[index], low: quote.low?.[index] })).filter((row) => Number.isFinite(row.close));
  return { meta: result.meta || {}, rows };
}

async function readMcpResponse(response) {
  const text = await response.text();
  if (!response.ok) throw new Error(`Remote Stocktwits MCP returned ${response.status}: ${text.slice(0, 240)}`);
  if ((response.headers.get('content-type') || '').includes('text/event-stream')) {
    const dataLine = text.split('\n').find((line) => line.startsWith('data:'));
    return dataLine ? JSON.parse(dataLine.slice(5).trim()) : {};
  }
  return text ? JSON.parse(text) : {};
}

async function remoteMcpCall(name, args) {
  if (stocktwitsTransport === 'stdio') {
    if (!oauthProxyInitialized) {
      await oauthProxyCall('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'investment-mcp-gateway', version: '0.1.0' } });
      oauthProxyNotify('notifications/initialized', {});
      oauthProxyInitialized = true;
    }
    const response = await oauthProxyCall('tools/call', { name, arguments: args });
    if (response.result?.isError) throw new Error(response.result.content?.[0]?.text || 'Remote Stocktwits tool failed');
    return response.result?.structuredContent || JSON.parse(response.result?.content?.find((item) => item.type === 'text')?.text || '{}');
  }
  const baseHeaders = { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json', ...(stocktwitsAccessToken ? { Authorization: `Bearer ${stocktwitsAccessToken}` } : {}) };
  const initialize = await fetch(stocktwitsMcpUrl, { method: 'POST', headers: baseHeaders, signal: AbortSignal.timeout(10000), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'investment-mcp-gateway', version: '0.1.0' } } }) });
  const initialized = await readMcpResponse(initialize);
  const sessionId = initialize.headers.get('mcp-session-id');
  const callHeaders = sessionId ? { ...baseHeaders, 'Mcp-Session-Id': sessionId } : baseHeaders;
  await fetch(stocktwitsMcpUrl, { method: 'POST', headers: callHeaders, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }) });
  const response = await fetch(stocktwitsMcpUrl, { method: 'POST', headers: callHeaders, signal: AbortSignal.timeout(10000), body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }) });
  const payload = await readMcpResponse(response);
  if (payload.error) throw new Error(payload.error.message || 'Remote Stocktwits MCP tool failed');
  return payload.result?.structuredContent || JSON.parse(payload.result?.content?.find((item) => item.type === 'text')?.text || '{}');
}

async function remoteRedditCall(name, args) {
  return redditClient.call(name, args);
}

const defaultSubreddits = ['stocks', 'investing', 'wallstreetbets', 'options', 'pennystocks', 'SecurityAnalysis', 'ValueInvesting', 'smallstreetbets', 'thetagang'];
const stockTerms = /\b(stock|shares|earnings|revenue|guidance|valuation|market cap|price target|support|resistance|calls|puts|options|short interest|dilution|partnership|contract|profitability|cash flow|margin|growth|bullish|bearish)\b/i;
function communityText(value) { return String(value || '').replace(/\s+/g, ' ').trim(); }
function escapeRegExp(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function communityRelevance(ticker, aliases, text) { const value = text.toLowerCase(); const tickerValue = ticker.toLowerCase(); const cashtag = new RegExp(`\\$${escapeRegExp(tickerValue)}\\b`, 'i').test(text); const exact = aliases.some((alias) => { const normalized = String(alias).trim().toLowerCase(); if (!normalized) return false; if (normalized.startsWith('$')) return value.includes(normalized); return new RegExp(`(?:^|\\b)${escapeRegExp(normalized)}(?:\\b|$)`, 'i').test(text); }); const bareTicker = new RegExp(`\\b${escapeRegExp(tickerValue)}\\b`, 'i').test(text); const contextualTicker = bareTicker && stockTerms.test(text); return Math.min(1, (cashtag ? 0.75 : 0) + (exact ? 0.55 : 0) + (contextualTicker ? 0.25 : 0) + (stockTerms.test(text) && exact ? 0.1 : 0)); }
function communityQuality(text) { let score = Math.min(1, text.length / 500); if (stockTerms.test(text)) score += 0.15; if (/because|however|risk|catalyst|revenue|margin|support|resistance/i.test(text)) score += 0.15; if (/^(buy|sell|moon|🚀|💎)\W*$/i.test(text)) score -= 0.4; return Math.max(0, Math.min(1, score)); }
function normalizeRedditItems(data, ticker, aliases, subreddit) {
  const rows = Array.isArray(data) ? data : data.posts || data.items || data.results || [];
  return rows.map((row, index) => { const item = row || {}; const title = communityText(item.title); const text = communityText(item.content ?? item.selftext ?? item.text ?? item.body); const createdAt = item.created_at ?? item.createdAt ?? item.created ?? item.timestamp; return { id: String(item.id ?? `${subreddit}-${ticker}-${index}`), source: 'reddit', itemType: 'post', ticker, title: title || undefined, text: [title, text].filter(Boolean).join('\n'), author: item.author ?? item.author_name ?? undefined, community: item.subreddit ?? subreddit, createdAt: createdAt ? new Date(createdAt).toISOString() : undefined, url: item.url ?? item.permalink ?? undefined, engagementScore: Number(item.score ?? item.upvotes ?? 0), replyCount: Number(item.comment_count ?? item.num_comments ?? 0), relevanceScore: communityRelevance(ticker, aliases, [title, text].join(' ')), qualityScore: communityQuality([title, text].join(' ')) }; }).filter((item) => item.text && item.relevanceScore >= 0.35 && item.qualityScore >= 0.2);
}
function normalizeRedditComments(data, ticker, aliases, parentId) { const rows = Array.isArray(data) ? data : data.comments || data.items || data.results || []; return rows.map((row, index) => { const item = row || {}; const text = communityText(item.content ?? item.body ?? item.text); return { id: String(item.id ?? `${parentId}-comment-${index}`), source: 'reddit', itemType: 'comment', ticker, text, author: item.author ?? item.author_name ?? undefined, createdAt: item.created_at ?? item.createdAt, url: item.url ?? undefined, engagementScore: Number(item.score ?? item.upvotes ?? 0), replyCount: Number(item.reply_count ?? item.replies ?? 0), parentId, relevanceScore: Math.max(0.35, communityRelevance(ticker, aliases, text)), qualityScore: communityQuality(text) }; }).filter((item) => item.text && item.qualityScore >= 0.25); }
function normalizeStocktwitsItems(data, ticker, cutoff) { return (data.messages || []).map((message) => { const text = communityText(message.body); const createdAt = Date.parse(message.created_at); return { id: `stocktwits-${message.id}`, source: 'stocktwits', itemType: 'post', ticker, text, author: message.user?.username, createdAt: Number.isFinite(createdAt) ? new Date(createdAt).toISOString() : undefined, url: message.url, engagementScore: Number(message.likes || 0), replyCount: Number(message.replies || 0), sourceSentimentLabel: ['bullish', 'bearish'].includes(String(message.sentiment).toLowerCase()) ? String(message.sentiment).toLowerCase() : 'neutral', relevanceScore: text ? 1 : 0, qualityScore: communityQuality(text) }; }).filter((item) => item.text && Date.parse(item.createdAt || '') >= cutoff && item.qualityScore >= 0.2); }
function dedupeCommunity(items) { const seen = new Set(); return items.filter((item) => { const key = item.id || item.text.toLowerCase().replace(/\W+/g, ' ').trim(); if (seen.has(key)) return false; seen.add(key); return true; }); }
function emptySource() { return { summary: '', topics: [], bullishThesis: [], bearishThesis: [], catalysts: [], risks: [], rumors: [], sentiment: { label: 'neutral', confidence: 0 } }; }
async function communityStockAnalysis(ticker, requestedTimeRange = '24h', forceRefresh = false, companyName = '') {
  const now = new Date(); const cutoff = now.getTime() - (requestedTimeRange === '7d' ? 7 : requestedTimeRange === '3d' ? 3 : 1) * 86400000; const key = `${ticker}:${communityText(companyName).toLowerCase()}:${requestedTimeRange}`;
  if (!forceRefresh && communityCache.has(key) && communityCache.get(key).expires > Date.now()) return communityCache.get(key).value;
  const knownNames = { MU: 'Micron Technology', AMD: 'Advanced Micro Devices', NVDA: 'NVIDIA', AAPL: 'Apple', SPCX: 'SpaceX' }; const resolvedCompanyName = communityText(companyName) || knownNames[ticker] || ''; const aliases = [`$${ticker}`, ticker, `${ticker} stock`, resolvedCompanyName, resolvedCompanyName ? `${resolvedCompanyName} stock` : ''].filter(Boolean); const subreddits = defaultSubreddits.slice(0, Number(process.env.REDDIT_SUBREDDIT_LIMIT || 9));
  const redditResult = await Promise.allSettled(subreddits.flatMap((subreddit) => ['get_subreddit_hot_posts', 'get_subreddit_top_posts', 'get_subreddit_new_posts'].map((tool) => remoteRedditCall(tool, { subreddit_name: subreddit, limit: Number(process.env.REDDIT_POST_LIMIT || 30) }))));
  const redditItems = dedupeCommunity(redditResult.flatMap((result, index) => result.status === 'fulfilled' ? normalizeRedditItems(result.value, ticker, aliases, subreddits[Math.floor(index / 3)]) : []));
  const commentCandidates = redditItems.filter((item) => (item.replyCount || 0) > 0).sort((a, b) => (b.replyCount || 0) - (a.replyCount || 0)).slice(0, Number(process.env.REDDIT_COMMENT_POST_LIMIT || 5));
  const commentResults = await Promise.allSettled(commentCandidates.map((item) => remoteRedditCall('get_post_comments', { post_id: item.id, limit: Number(process.env.REDDIT_COMMENT_LIMIT || 20) })));
  const redditComments = dedupeCommunity(commentResults.flatMap((result, index) => result.status === 'fulfilled' ? normalizeRedditComments(result.value, ticker, aliases, commentCandidates[index].id) : []));
  redditItems.push(...redditComments);
  let stocktwitsItems = []; let stocktwitsError;
  try { stocktwitsItems = dedupeCommunity(normalizeStocktwitsItems(await fetchResearchMessages(ticker), ticker, cutoff)); } catch (error) { stocktwitsError = error instanceof Error ? error.message : String(error); }
  if (!redditItems.length && !stocktwitsItems.length) throw new ResearchError('EMPTY_RESULT', `No meaningful Reddit or Stocktwits content was available for ${ticker}.`);
  const payload = { ticker, aliases, actualTimeRange: { from: new Date(cutoff).toISOString(), to: now.toISOString() }, redditItems: redditItems.slice(0, 120), stocktwitsItems: stocktwitsItems.slice(0, 50) };
  const prompt = `Write a detailed markdown community analysis for ${ticker}. Use only the supplied Reddit posts/comments and Stocktwits messages. Do not invent facts, do not present community claims as verified, and explicitly label interpretations and rumors. Preserve bullish and bearish disagreement. Use exactly this order and headings: ## 1. Analysis; ## 2. Most interacted posts; ## 3. Data used. In Analysis, explain the main themes, evidence, risks, catalysts, disagreements, and what is fact-like versus interpretation or rumor. In Most interacted posts, select 2 or 3 items based on substantive content and engagement; identify each by source and item ID, summarize why it matters, and do not quote long passages. In Data used, state the exact Reddit post count, Reddit comment count, Stocktwits post count, and total analyzed item count. Keep the report detailed but concise. DATA: ${JSON.stringify(payload)}`;
  let modelResult; let modelWarning = null; try { const modelContent = await callCommunityGlm(prompt); modelResult = buildCommunityFallback(payload); modelResult.combinedAnalysis.overallSummary = modelContent; modelResult.combinedAnalysis.dataQualityWarnings = []; } catch (error) { modelWarning = `AI synthesis failed; returned content-derived fallback: ${error instanceof Error ? error.message : String(error)}`; console.warn(modelWarning); modelResult = buildCommunityFallback(payload); }
  modelResult = normalizeCommunityModel(modelResult, payload);
  const evidence = [...redditItems, ...stocktwitsItems].sort((a, b) => (b.engagementScore || 0) - (a.engagementScore || 0)).slice(0, 3);
  const result = { ...modelResult, ticker, generatedAt: new Date().toISOString(), requestedTimeRange, actualTimeRange: payload.actualTimeRange, evidence, sources: { reddit: { status: redditItems.length ? 'success' : 'failed', retrievedPosts: redditItems.filter((item) => item.itemType === 'post').length, retrievedComments: redditComments.length, relevantItems: redditItems.length, analyzedItems: redditItems.length, duplicateItems: 0, lowQualityItems: 0, ...(redditItems.length ? {} : { error: redditResult.find((item) => item.status === 'rejected')?.reason?.message || 'Reddit MCP unavailable' }) }, stocktwits: { status: stocktwitsItems.length ? 'success' : 'failed', retrievedPosts: stocktwitsItems.length, retrievedComments: 0, relevantItems: stocktwitsItems.length, analyzedItems: stocktwitsItems.length, duplicateItems: 0, lowQualityItems: 0, ...(stocktwitsError ? { error: stocktwitsError } : {}) } }, combinedAnalysis: { ...(modelResult.combinedAnalysis || {}), dataQualityWarnings: [...(modelResult.combinedAnalysis?.dataQualityWarnings || []), ...(modelWarning ? [modelWarning] : []), ...(stocktwitsError ? [`Stocktwits unavailable: ${stocktwitsError}`] : []), ...(!redditItems.length ? ['Reddit MCP unavailable or returned no relevant posts.'] : [])] } };
  communityCache.set(key, { expires: Date.now() + 15 * 60 * 1000, value: result }); return result;
}
async function callCommunityGlm(prompt) { if (!process.env.NVIDIA_API_KEY) throw new ResearchError('MODEL_NOT_CONFIGURED', 'GLM analysis is not configured.'); const response = await fetch(`${process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1'}/chat/completions`, { method: 'POST', signal: AbortSignal.timeout(Number(process.env.NVIDIA_API_TIMEOUT_MS || 90000)), headers: { Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: process.env.NVIDIA_MODEL || 'z-ai/glm-5.2', temperature: 0.2, max_tokens: 4500, messages: [{ role: 'system', content: 'You are a careful financial community research analyst. Return a detailed markdown report only. Use only supplied user-written content. Never invent facts.' }, { role: 'user', content: prompt }] }) }); if (!response.ok) throw new Error(`GLM returned HTTP ${response.status}`); const data = await response.json(); const content = data.choices?.[0]?.message?.content; if (!content) throw new Error('GLM returned an empty analysis.'); return content.trim(); }
function parseCommunityJson(content) { const cleaned = String(content).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, ''); try { return JSON.parse(cleaned); } catch {} const start = cleaned.indexOf('{'); const end = cleaned.lastIndexOf('}'); if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)); throw new Error('Community model response did not contain valid JSON.'); }
function buildCommunityFallback(payload) {
  const makeSource = (items, name) => { const bullish = items.filter((item) => item.sourceSentimentLabel === 'bullish' || /bullish|positive|upside|growth|strong|beat|catalyst/i.test(item.text)).slice(0, 5).map((item) => item.text.slice(0, 180)); const bearish = items.filter((item) => item.sourceSentimentLabel === 'bearish' || /bearish|risk|downside|weak|miss|dilution|concern/i.test(item.text)).slice(0, 5).map((item) => item.text.slice(0, 180)); const topic = { title: `${name} content-derived discussion`, summary: `${items.length} filtered user-written ${name} items were available for traceable review.`, bullishArguments: bullish, bearishArguments: bearish, repeatedClaims: [], disagreements: [], redditItemCount: name === 'Reddit' ? items.length : 0, stocktwitsItemCount: name === 'Stocktwits' ? items.length : 0, totalUniqueItemCount: items.length, confidence: items.length ? 0.35 : 0, evidenceItemIds: items.slice(0, 10).map((item) => item.id), classification: 'mixed' }; return { summary: `${name}: ${items.length} relevant items; fallback uses only retrieved text and does not verify community claims.`, topics: items.length ? [topic] : [], bullishThesis: bullish, bearishThesis: bearish, catalysts: [], risks: bearish, rumors: items.filter((item) => /rumou?r|unconfirmed|alleged|speculation/i.test(item.text)).slice(0, 5).map((item) => item.text.slice(0, 180)), sentiment: { label: bullish.length && bearish.length ? 'mixed' : bullish.length ? 'bullish' : bearish.length ? 'bearish' : 'neutral', confidence: items.length ? 0.3 : 0 } }; };
  const reddit = makeSource(payload.redditItems, 'Reddit'); const stocktwits = makeSource(payload.stocktwitsItems, 'Stocktwits'); const shared = reddit.topics.length && stocktwits.topics.length ? ['Both sources contained relevant discussion, but topic overlap requires model review.'] : []; const combined = { overallSummary: `Content-derived fallback for ${payload.ticker}: Reddit contributed ${payload.redditItems.length} items and Stocktwits contributed ${payload.stocktwitsItems.length} items.`, ...makeSource([...payload.redditItems, ...payload.stocktwitsItems], 'combined'), sharedThemes: shared, agreements: [], disagreements: [], redditOnlyThemes: payload.redditItems.length ? ['Reddit source available'] : [], stocktwitsOnlyThemes: payload.stocktwitsItems.length ? ['Stocktwits source available'] : [], contentSentiment: { label: 'mixed', score: 0, confidence: 0.2 }, discussionQuality: { score: Math.min(1, ([...payload.redditItems, ...payload.stocktwitsItems].length / 50)), speculationRatio: 0, sourceDiversityScore: payload.redditItems.length && payload.stocktwitsItems.length ? 1 : 0.5 }, dataQualityWarnings: ['AI synthesis failed; this is a content-derived fallback. Community claims are not externally verified.'] }; return { companyName: payload.ticker, redditAnalysis: reddit, stocktwitsAnalysis: stocktwits, combinedAnalysis: combined, portfolioResearchSignal: { signal: 'research_further', confidence: 0.2, reasons: ['Meaningful source content was retrieved.'], warnings: ['AI synthesis was unavailable; research further.'] } };
}
function normalizeCommunityModel(value, payload) { const fallback = buildCommunityFallback(payload); const source = (value && typeof value === 'object') ? value : {}; const mergeSource = (candidate, base) => ({ ...base, ...(candidate && typeof candidate === 'object' ? candidate : {}), sentiment: { ...base.sentiment, ...(candidate?.sentiment || {}) }, topics: Array.isArray(candidate?.topics) ? candidate.topics : base.topics }); const redditAnalysis = mergeSource(source.redditAnalysis, fallback.redditAnalysis); const stocktwitsAnalysis = mergeSource(source.stocktwitsAnalysis, fallback.stocktwitsAnalysis); const combinedAnalysis = { ...fallback.combinedAnalysis, ...(source.combinedAnalysis && typeof source.combinedAnalysis === 'object' ? source.combinedAnalysis : {}), topics: Array.isArray(source.combinedAnalysis?.topics) ? source.combinedAnalysis.topics : fallback.combinedAnalysis.topics, dataQualityWarnings: Array.isArray(source.combinedAnalysis?.dataQualityWarnings) ? source.combinedAnalysis.dataQualityWarnings : fallback.combinedAnalysis.dataQualityWarnings }; return { ...fallback, ...source, companyName: source.companyName || payload.ticker, redditAnalysis, stocktwitsAnalysis, combinedAnalysis, portfolioResearchSignal: { ...fallback.portfolioResearchSignal, ...(source.portfolioResearchSignal && typeof source.portfolioResearchSignal === 'object' ? source.portfolioResearchSignal : {}) } }; }

async function stocktwitsPulse(symbol) {
  const pulse = await remoteMcpCall('get_symbol_pulse', { symbol });
  return { symbol, price: pulse.price, change: pulse.change, open: pulse.open ?? pulse.day_open, high: pulse.high ?? pulse.day_high, low: pulse.low ?? pulse.day_low, previousClose: pulse.previous_close ?? pulse.prev_close, marketCap: pulse.market_cap, peRatio: pulse.pe_ratio ?? pulse.pe, volume: pulse.volume ?? pulse.volume_today, sentiment: pulse.sentiment, messageVolume: pulse.message_volume, watchers: pulse.watchers, messages: (pulse.posts || []).map((message) => ({ id: String(message.id), author: message.user?.username || 'unknown', createdAt: message.created_at, text: message.body, sentiment: String(message.sentiment || 'unclassified').toLowerCase(), likes: message.likes || 0, replies: message.replies || 0, reposts: message.reshares || 0, source: message.source || 'stocktwits' })) };
}
async function stocktwitsTrending() {
  const data = await remoteMcpCall('get_trending_symbols', { asset_class: 'equities', limit: 5 });
  const symbols = (data.symbols || []).slice(0, 5).map((item) => ({ symbol: item.symbol, title: item.title, price: item.price, change: item.change, spark: item.spark || [], watchers: item.watchers || 0 }));
  if (symbols.length >= 5) return { symbols };
  const candidates = ['NVDA', 'AAPL', 'MSFT', 'AMZN', 'TSLA', 'META', 'AMD', 'SPY', 'QQQ'].filter((symbol) => !symbols.some((item) => item.symbol === symbol));
  const recovered = await Promise.allSettled(candidates.map((symbol) => remoteMcpCall('get_symbol_pulse', { symbol })));
  for (const result of recovered) {
    if (symbols.length >= 5 || result.status !== 'fulfilled') continue;
    const pulse = result.value;
    if (!pulse?.symbol || symbols.some((item) => item.symbol === pulse.symbol)) continue;
    symbols.push({ symbol: pulse.symbol, title: pulse.title || pulse.symbol, price: pulse.price || 0, change: pulse.change || 0, spark: [], watchers: pulse.watchers?.count || 0 });
  }
  return { symbols: symbols.slice(0, 5) };
}
class ResearchError extends Error { constructor(code, message) { super(message); this.code = code; } }

function normalizeResearchMessages(data, symbol, cutoff) {
  if (!data || !Array.isArray(data.messages)) throw new ResearchError('INVALID_RESPONSE', 'Stocktwits returned an invalid message response.');
  const seen = new Set();
  return data.messages.map((message) => {
    const text = String(message.body || '').replace(/\s+/g, ' ').trim();
    const createdAtMs = Date.parse(message.created_at);
    const sentiment = String(message.sentiment || message.entities?.sentiment?.basic || 'neutral').toLowerCase();
    return { id: String(message.id || `${symbol}-${createdAtMs}`), author: message.user?.username || 'unknown', createdAt: Number.isFinite(createdAtMs) ? new Date(createdAtMs).toISOString() : '', text, sentiment: ['bullish', 'bearish'].includes(sentiment) ? sentiment : 'neutral', likes: Number(message.likes || 0), replies: Number(message.replies || 0), reposts: Number(message.reshares || 0) };
  }).filter((message) => {
    if (!Number.isFinite(new Date(message.createdAt).getTime()) || new Date(message.createdAt).getTime() < cutoff) return false;
    if (message.text.length < 12 || /^https?:\/\/\S+$/i.test(message.text)) return false;
    const withoutTicker = message.text.replace(new RegExp(`\\$?${symbol}\\b`, 'gi'), '').replace(/[\s\W_]+/g, ' ').trim();
    if (!withoutTicker) return false;
    const fingerprint = message.text.toLowerCase().replace(/https?:\/\/\S+/g, '').replace(/\W+/g, ' ').trim();
    if (!fingerprint || seen.has(fingerprint)) return false;
    seen.add(fingerprint);
    return true;
  });
}

async function fetchResearchMessages(symbol) {
  const providerBaseUrl = (process.env.STOCKTWITS_API_BASE_URL || '').replace(/\/$/, '');
  const providerKey = process.env.STOCKTWITS_API_KEY || '';
  const start = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const providerUrl = providerBaseUrl && providerKey ? `${providerBaseUrl}/messages?symbol=${encodeURIComponent(symbol)}&start=${start}&limit=50` : null;
  try {
    let data;
    if (process.env.STOCKTWITS_MCP_PREFER_REMOTE === 'true' || !providerUrl) {
      data = await Promise.race([remoteMcpCall('get_symbol_messages', { symbol, limit: 50 }), new Promise((_, reject) => setTimeout(() => reject(new ResearchError('TIMEOUT', 'Stocktwits MCP timed out.')), 12000))]);
      console.info(`Stocktwits MCP get_symbol_messages returned ${Array.isArray(data.messages) ? data.messages.length : 0} messages for ${symbol}`);
    } else {
      const response = await fetch(providerUrl, { headers: { Accept: 'application/json', 'x-api-key': providerKey }, signal: AbortSignal.timeout(15000) });
      const text = await response.text();
      if (response.status === 401 || response.status === 403) throw new ResearchError('AUTHENTICATION', 'Stocktwits authentication failed.');
      if (response.status === 429) throw new ResearchError('RATE_LIMIT', 'Stocktwits rate limit reached.');
      if (!response.ok) throw new ResearchError('PROVIDER', `Stocktwits provider returned HTTP ${response.status}.`);
      try { data = JSON.parse(text); } catch { throw new ResearchError('INVALID_RESPONSE', 'Stocktwits returned invalid JSON.'); }
      console.info(`Stocktwits message provider returned ${Array.isArray(data.messages) ? data.messages.length : 0} messages for ${symbol}`);
    }
    return data;
  } catch (error) {
    console.error(`Stocktwits raw message retrieval failed for ${symbol}`, { code: error.code || 'UNKNOWN', message: error.message });
    throw error instanceof ResearchError ? error : new ResearchError('GATEWAY', 'Stocktwits message retrieval failed.');
  }
}

async function callGlm(symbol, prompt, maxTokens = 1400) {
  if (!process.env.NVIDIA_API_KEY) throw new ResearchError('MODEL_NOT_CONFIGURED', 'GLM analysis is not configured.');
  let response;
  try {
    response = await fetch(`${process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1'}/chat/completions`, { method: 'POST', signal: AbortSignal.timeout(Number(process.env.NVIDIA_API_TIMEOUT_MS || 90000)), headers: { Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: process.env.NVIDIA_MODEL || 'z-ai/glm-5.2', temperature: 0.1, max_tokens: maxTokens, messages: [{ role: 'system', content: 'You are a careful financial-community research analyst. Analyze only the supplied live Stocktwits post text. Never invent facts, never use Stocktwits sentiment scores, and never give financial advice.' }, { role: 'user', content: prompt }] }) });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new ResearchError('MODEL_TIMEOUT', 'GLM analysis timed out.');
    throw new ResearchError('MODEL_CONNECTION', 'GLM analysis could not connect.');
  }
  if (response.status === 429) throw new ResearchError('MODEL_RATE_LIMIT', 'GLM rate limit reached.');
  if (!response.ok) throw new ResearchError('MODEL', `GLM analysis returned HTTP ${response.status}.`);
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new ResearchError('MODEL_RESPONSE', 'GLM returned an empty analysis.');
  return content;
}

async function getMarketMovement(symbol) {
  try {
    const chart = await marketChart(symbol, '1d', '5m');
    const rows = chart.rows.filter((row) => Number.isFinite(row.close));
    if (rows.length < 2) return null;
    const first = rows[0].close;
    const last = rows[rows.length - 1].close;
    const high = Math.max(...rows.map((row) => row.high ?? row.close));
    const low = Math.min(...rows.map((row) => row.low ?? row.close));
    return { first, last, high, low, changePercent: ((last - first) / first) * 100, points: rows.length };
  } catch (error) {
    console.warn(`Market movement unavailable for ${symbol}`, error instanceof Error ? error.message : String(error));
    return null;
  }
}

async function stocktwitsResearchBrief(symbol) {
  const now = new Date();
  const cutoff = now.getTime() - 24 * 60 * 60 * 1000;
  const data = await fetchResearchMessages(symbol);
  const messages = normalizeResearchMessages(data, symbol, cutoff);
  if (!messages.length) throw new ResearchError('EMPTY_RESULT', `No live Stocktwits posts could be retrieved for ${symbol}.`);
  const counts = { bullish: messages.filter((message) => message.sentiment === 'bullish').length, bearish: messages.filter((message) => message.sentiment === 'bearish').length, neutral: messages.filter((message) => message.sentiment === 'neutral').length };
  const marketMovement = await getMarketMovement(symbol);
  const format = (items) => items.map((message, index) => `${index + 1}. [${message.sentiment}] @${message.author} (${message.createdAt}; likes ${message.likes}, replies ${message.replies}): ${message.text}`).join('\n');
  const context = format(messages);
  const movementContext = marketMovement ? `Market movement during the same window: first observed close ${marketMovement.first.toFixed(2)}, latest close ${marketMovement.last.toFixed(2)}, change ${marketMovement.changePercent.toFixed(2)}%, intraday high ${marketMovement.high.toFixed(2)}, intraday low ${marketMovement.low.toFixed(2)}, based on ${marketMovement.points} market points.` : 'Market movement data was unavailable; do not invent price movement.';
  const summary = await callGlm(symbol, `Analyze these ${messages.length} deduplicated Stocktwits posts published between ${new Date(cutoff).toISOString()} and ${now.toISOString()}. Use the market movement context only to explain how the discussion relates to the observed move; do not treat community claims as facts and do not create a price forecast. Return Markdown in exactly this structure:\n\n### AI Analysis · Last 24 Hours\n\n**Analyzed posts:** ${messages.length}\n**Time range:** ${new Date(cutoff).toISOString()} – ${now.toISOString()}\n**Data source:** Live Stocktwits posts\n**Market movement:** [brief factual observed move]\n\n#### 1. [topic title]\n\n* Shared community viewpoint.\n* Main supporting arguments and repeated claims.\n* Contrasting or opposing views.\n* Explain whether this topic appears related to the observed price movement.\n* Approximately N posts discussed this topic.\n\nCreate 2–5 non-overlapping topic clusters. End with **Overall summary** containing one or two paragraphs about the dominant narratives, the observed price movement, and disagreements. Do not list posts individually and do not copy Stocktwits sentiment percentages.\n\n${movementContext}\n\n${context}`);
  const evidence = messages.sort((a, b) => (b.likes + b.replies * 2 + b.reposts * 3) - (a.likes + a.replies * 2 + a.reposts * 3)).slice(0, 5);
  return { symbol, window: '24h', summary, provider: 'nvidia-agent', messageCount: messages.length, timeRange: { from: new Date(cutoff).toISOString(), to: now.toISOString() }, marketMovement, sentimentBreakdown: counts, topics: [], evidence, generatedAt: new Date().toISOString() };
}

async function callTool(name, args) {
  if (name.startsWith('get_') && redditClient.tools.some((tool) => tool.name === name)) return remoteRedditCall(name, args);
  if (name === 'market_chart') return marketChart(String(args.symbol).toUpperCase(), String(args.range || '5y'), String(args.interval || '1d'));
  if (name === 'stocktwits_pulse') return stocktwitsPulse(String(args.symbol).toUpperCase());
  if (name === 'stocktwits_trending') return stocktwitsTrending();
  if (name === 'stocktwits_research_brief') return stocktwitsResearchBrief(String(args.symbol).toUpperCase());
  if (name === 'community_stock_analysis') return communityStockAnalysis(String(args.ticker).toUpperCase(), String(args.requestedTimeRange || '24h'), Boolean(args.forceRefresh), String(args.companyName || ''));
  throw new Error(`Unknown MCP tool: ${name}`);
}

function send(response, body, status = 200) { response.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id' }); response.end(status === 204 ? '' : JSON.stringify(body)); }
const server = http.createServer(async (request, response) => {
  if (request.method === 'OPTIONS') return send(response, {}, 204);
  if (request.method === 'GET' && request.url === '/health') return send(response, { ok: true, version: '0.4.0', service: 'investment-mcp-gateway', tools: ['market_chart', 'stocktwits_pulse', 'stocktwits_trending', 'stocktwits_research_brief', 'community_stock_analysis'], reddit: redditClient.diagnostics(), stocktwits: { transport: stocktwitsTransport, connected: Boolean(stocktwitsAccessToken) || stocktwitsTransport === 'stdio', tools: ['get_symbol_pulse', 'get_trending_symbols', 'get_symbol_messages'] }, stocktwitsAuthConfigured: Boolean(stocktwitsAccessToken) || stocktwitsTransport === 'stdio', stocktwitsTransport });
  if (request.method !== 'POST' || request.url !== '/mcp') return send(response, { error: 'Not found' }, 404);
  let raw = ''; for await (const chunk of request) raw += chunk;
  let message;
  try {
    message = JSON.parse(raw);
    if (message.method === 'initialize') return send(response, { jsonrpc: '2.0', id: message.id, result: { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'investment-mcp-gateway', version: '0.1.0' } } });
    if (message.method === 'tools/list') return send(response, { jsonrpc: '2.0', id: message.id, result: { tools: [{ name: 'market_chart', description: 'Provider-neutral market chart data', inputSchema: { type: 'object', properties: { symbol: { type: 'string' } }, required: ['symbol'] } }, { name: 'stocktwits_pulse', description: 'Normalized Stocktwits community messages', inputSchema: { type: 'object', properties: { symbol: { type: 'string' } }, required: ['symbol'] } }, { name: 'stocktwits_trending', description: 'Top five currently trending equity symbols', inputSchema: { type: 'object', properties: {}, required: [] } }, { name: 'stocktwits_research_brief', description: 'Explainable AI summary of the last 24 hours of community messages', inputSchema: { type: 'object', properties: { symbol: { type: 'string' } }, required: ['symbol'] } }, { name: 'community_stock_analysis', description: 'Combined Reddit and Stocktwits content analysis', inputSchema: { type: 'object', properties: { ticker: { type: 'string' }, requestedTimeRange: { type: 'string', enum: ['24h', '3d', '7d'] }, forceRefresh: { type: 'boolean' } }, required: ['ticker'] } }] } });
    if (message.method === 'notifications/initialized') return response.writeHead(202).end();
    if (message.method !== 'tools/call') return send(response, { jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Method not found' } }, 404);
    const data = await callTool(message.params?.name, message.params?.arguments || {});
    return send(response, { jsonrpc: '2.0', id: message.id, result: { structuredContent: data, content: [{ type: 'text', text: JSON.stringify(data) }] } });
  } catch (error) {
    console.error('MCP request failed', { method: message?.method || 'unknown', tool: message?.params?.name || 'unknown', code: error.code || 'UNKNOWN', message: error.message || String(error) });
    return send(response, { jsonrpc: '2.0', id: message?.id ?? null, error: { code: error.code || -32000, message: error instanceof Error ? error.message : String(error) } }, 502);
  }
});
server.listen(port, '0.0.0.0', async () => { console.log(`Investment MCP gateway listening on http://localhost:${port}/mcp`); try { await redditClient.start(); } catch (error) { console.error(`Reddit MCP startup failed: ${error instanceof Error ? error.message : String(error)}`); } });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { try { redditClient.process?.kill(); } finally { server.close(() => process.exit(0)); } });
