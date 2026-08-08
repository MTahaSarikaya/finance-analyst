import type { AgentEvent } from '../../types/agentAnalytics';
import type { RunEvent } from '../../types/database';

export function toAgentEvents(events: RunEvent[]): AgentEvent[] {
  return events.map((event) => ({
    id: event.id,
    title: typeof event.payload.label === 'string' ? event.payload.label : event.event_type,
    detail: typeof event.payload.detail === 'string' ? event.payload.detail : event.event_type,
    status: event.event_type === 'run.completed' ? 'done' : 'running',
    timestamp: formatEventTime(event.created_at),
  }));
}

function formatEventTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}
