import type { AgentEvent, DecisionMoment, SpecialistAgent, TopicNode } from '../types/agentAnalytics';
import type { MetricPoint } from '../types/metrics';

export const assistantMetrics: MetricPoint[] = [
  { label: 'Mon', value: 18 },
  { label: 'Tue', value: 31 },
  { label: 'Wed', value: 27 },
  { label: 'Thu', value: 44 },
  { label: 'Fri', value: 39 },
  { label: 'Sat', value: 52 },
];

export const agentEvents: AgentEvent[] = [
  {
    id: 'event-1',
    title: 'Conversation ingest',
    detail: 'Parsing recent chats, tasks, and unresolved questions.',
    status: 'done',
    timestamp: '09:12',
  },
  {
    id: 'event-2',
    title: 'Tool call',
    detail: 'Fetching task state and metadata through MCP connectors.',
    status: 'running',
    timestamp: '09:14',
  },
  {
    id: 'event-3',
    title: 'Approval needed',
    detail: 'Waiting before creating the weekly decision report.',
    status: 'waiting',
    timestamp: '09:18',
  },
];

export const specialistAgents: SpecialistAgent[] = [
  {
    id: 'analysis-agent',
    name: 'Analysis Agent',
    role: 'Finds patterns in conversations and tasks',
    load: 76,
  },
  {
    id: 'visual-agent',
    name: 'Visualization Agent',
    role: 'Turns patterns into charts and maps',
    load: 58,
  },
  {
    id: 'report-agent',
    name: 'Reporting Agent',
    role: 'Builds summaries and briefings',
    load: 41,
  },
];

export const topicNodes: TopicNode[] = [
  { id: 'decisions', label: 'Decisions', weight: 92 },
  { id: 'tasks', label: 'Tasks', weight: 74 },
  { id: 'risks', label: 'Risks', weight: 61 },
  { id: 'followups', label: 'Follow-ups', weight: 48 },
];

export const decisionMoments: DecisionMoment[] = [
  {
    id: 'decision-1',
    title: 'Prioritize mobile MVP',
    description: 'Shifted scope toward Expo-first analytics views.',
    time: 'Yesterday',
  },
  {
    id: 'decision-2',
    title: 'Use Supabase as source of truth',
    description: 'Auth, realtime events, storage, and edge functions stay in one backend.',
    time: 'Today',
  },
  {
    id: 'decision-3',
    title: 'Separate specialist agents',
    description: 'Analysis, visualization, and reporting work as separate agent lanes.',
    time: 'Next',
  },
];
