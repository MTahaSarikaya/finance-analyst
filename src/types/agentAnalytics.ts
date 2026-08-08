export type AgentEventStatus = 'running' | 'waiting' | 'done';

export type AgentEvent = {
  id: string;
  title: string;
  detail: string;
  status: AgentEventStatus;
  timestamp: string;
};

export type SpecialistAgent = {
  id: string;
  name: string;
  role: string;
  load: number;
};

export type TopicNode = {
  id: string;
  label: string;
  weight: number;
};

export type DecisionMoment = {
  id: string;
  title: string;
  description: string;
  time: string;
};
