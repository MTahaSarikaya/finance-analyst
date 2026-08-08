import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Hourglass, SendHorizontal, Trash2 } from 'lucide-react-native';

import { Panel } from '../../components/Panel';
import { AgentEventList } from '../../components/AgentEventList';
import { appStyles } from '../../styles';
import { colors } from '../../theme';
import type { Conversation, Message, RunEvent } from '../../types/database';
import { listLatestRunEvents, runAgent } from '../runs/runApi';
import { toAgentEvents } from '../runs/runEventAdapters';
import { createConversation, deleteConversation, listConversations, listMessages, sendUserMessage } from './chatApi';

type ChatScreenProps = {
  devMode?: boolean;
  userId: string;
};

export function ChatScreen({ devMode = false, userId }: ChatScreenProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [runEvents, setRunEvents] = useState<RunEvent[]>([]);
  const [draft, setDraft] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null);
  const [hoveredConversationId, setHoveredConversationId] = useState<string | null>(null);
  const hoverHideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (devMode) {
      setIsLoading(false);
      return;
    }

    refreshConversations();
  }, [devMode]);

  useEffect(
    () => () => {
      if (hoverHideTimeoutRef.current) {
        clearTimeout(hoverHideTimeoutRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!selectedConversation) {
      setMessages([]);
      return;
    }

    if (devMode) {
      return;
    }

    listMessages(selectedConversation.id)
      .then(setMessages)
      .catch((error) => Alert.alert('Messages failed', error.message));

    listLatestRunEvents(selectedConversation.id)
      .then(setRunEvents)
      .catch((error) => Alert.alert('Run events failed', error.message));
  }, [selectedConversation]);

  async function refreshConversations() {
    if (devMode) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    try {
      const nextConversations = await listConversations();
      setConversations(nextConversations);
      setSelectedConversation((current) => current ?? nextConversations[0] ?? null);
    } catch (error) {
      Alert.alert('Conversations failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleNewConversation() {
    try {
      if (devMode) {
        const conversation = createLocalConversation(userId);
        setConversations((current) => [conversation, ...current]);
        setSelectedConversation(conversation);
        setMessages([]);
        setRunEvents([]);
        return;
      }

      const conversation = await createConversation(userId);
      setConversations((current) => [conversation, ...current]);
      setSelectedConversation(conversation);
    } catch (error) {
      Alert.alert('Conversation failed', error instanceof Error ? error.message : 'Please try again.');
    }
  }

  async function handleSend() {
    const contentText = draft.trim();

    if (!contentText || isSending) {
      return;
    }

    setIsSending(true);
    setDraft('');

    if (devMode) {
      const conversation = selectedConversation ?? createLocalConversation(userId, contentText.slice(0, 48));
      const userMessage = createLocalMessage(conversation.id, 'user', contentText, messages.length);

      setSelectedConversation(conversation);
      setConversations((current) => {
        const exists = current.some((item) => item.id === conversation.id);
        return exists ? current : [conversation, ...current];
      });

      setTimeout(() => {
        const assistantMessage = createLocalMessage(
          conversation.id,
          'assistant',
          buildLocalDevAnswer(contentText),
          userMessage.sequence_no + 1,
        );

        setMessages((current) => [...current, userMessage, assistantMessage]);
        setRunEvents(buildLocalRunEvents());
        setIsSending(false);
      }, 700);

      return;
    }

    try {
      const conversation = selectedConversation ?? (await createConversation(userId, contentText.slice(0, 48)));
      const { conversation: updatedConversation, message } = await sendUserMessage(conversation, contentText);
      const result = await runAgent(updatedConversation, message);

      setDraft('');
      setSelectedConversation(updatedConversation);
      setMessages((current) => [...current, message, result.assistantMessage]);
      setRunEvents(result.events);
      await refreshConversations();
    } catch (error) {
      Alert.alert('Send failed', error instanceof Error ? error.message : 'Please try again.');
      setDraft(contentText);
    } finally {
      setIsSending(false);
    }
  }

  function showConversationActions(conversationId: string) {
    if (hoverHideTimeoutRef.current) {
      clearTimeout(hoverHideTimeoutRef.current);
      hoverHideTimeoutRef.current = null;
    }

    setHoveredConversationId(conversationId);
  }

  function hideConversationActions(conversationId: string) {
    if (hoverHideTimeoutRef.current) {
      clearTimeout(hoverHideTimeoutRef.current);
    }

    hoverHideTimeoutRef.current = setTimeout(() => {
      setHoveredConversationId((current) => (current === conversationId ? null : current));
    }, 180);
  }

  function handleComposerKeyPress(event: { nativeEvent: { key?: string; shiftKey?: boolean }; preventDefault?: () => void }) {
    if (event.nativeEvent.key !== 'Enter' || event.nativeEvent.shiftKey) {
      return;
    }

    event.preventDefault?.();
    handleSend();
  }

  function requestDeleteConversation(conversation: Conversation) {
    Alert.alert('Delete chat?', 'This will delete the chat, messages, agent runs, logs, insights, charts, and summaries connected to it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => handleDeleteConversation(conversation),
      },
    ]);
  }

  async function handleDeleteConversation(conversation: Conversation) {
    setDeletingConversationId(conversation.id);

    try {
      if (devMode) {
        setConversations((current) => current.filter((item) => item.id !== conversation.id));

        if (selectedConversation?.id === conversation.id) {
          setSelectedConversation(null);
          setMessages([]);
          setRunEvents([]);
        }

        return;
      }

      await deleteConversation(conversation.id);

      setConversations((current) => {
        const nextConversations = current.filter((item) => item.id !== conversation.id);

        if (selectedConversation?.id === conversation.id) {
          setSelectedConversation(nextConversations[0] ?? null);
          setMessages([]);
          setRunEvents([]);
        }

        return nextConversations;
      });
    } catch (error) {
      Alert.alert('Delete failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setDeletingConversationId(null);
    }
  }

  return (
    <View style={appStyles.featureStack}>
      <Panel>
        <View style={appStyles.panelHeader}>
          <View>
            <Text style={appStyles.panelTitle}>Conversations</Text>
            <Text style={appStyles.panelSubtitle}>Saved to Supabase under your user id</Text>
          </View>
          <TouchableOpacity style={appStyles.actionButton} onPress={handleNewConversation}>
            <Text style={appStyles.actionButtonText}>New</Text>
          </TouchableOpacity>
        </View>

        {isLoading ? <Text style={appStyles.note}>Loading conversations...</Text> : null}

        <View style={appStyles.chipRow}>
          {conversations.map((conversation) => (
            <Pressable
              key={conversation.id}
              style={[appStyles.conversationChip, selectedConversation?.id === conversation.id && appStyles.conversationChipActive]}
              onHoverIn={() => showConversationActions(conversation.id)}
              onHoverOut={() => hideConversationActions(conversation.id)}
              onPress={() => setSelectedConversation(conversation)}
            >
              <Text
                numberOfLines={1}
                style={[
                  appStyles.conversationChipText,
                  selectedConversation?.id === conversation.id && appStyles.conversationChipTextActive,
                ]}
              >
                {conversation.title}
              </Text>
              {hoveredConversationId === conversation.id || deletingConversationId === conversation.id ? (
                <Pressable
                  disabled={deletingConversationId === conversation.id}
                  style={appStyles.conversationDeleteButton}
                  onHoverIn={() => showConversationActions(conversation.id)}
                  onHoverOut={() => hideConversationActions(conversation.id)}
                  onPress={(event) => {
                    event.stopPropagation();
                    requestDeleteConversation(conversation);
                  }}
                >
                  <Trash2 color={colors.danger} size={14} strokeWidth={2.4} />
                </Pressable>
              ) : null}
            </Pressable>
          ))}
        </View>
      </Panel>

      <Panel>
        <View>
          <Text style={appStyles.panelTitle}>{selectedConversation?.title ?? 'Start a conversation'}</Text>
          <Text style={appStyles.panelSubtitle}>Phase 5: NVIDIA-backed agent lifecycle with persisted AG-UI style events.</Text>
        </View>

        <View style={appStyles.messageList}>
          {messages.length === 0 ? <Text style={appStyles.note}>Send the first message to create a durable chat thread.</Text> : null}
          {messages.map((message) => (
            <View key={message.id} style={appStyles.messageBubble}>
              <Text style={appStyles.messageRole}>{message.role}</Text>
              <Text style={appStyles.messageText}>{message.content_text}</Text>
            </View>
          ))}
          {isSending ? <Text style={appStyles.note}>Preparing the answer...</Text> : null}
        </View>

        <View style={appStyles.composer}>
          <View style={appStyles.composerBox}>
            <TextInput
              multiline
              editable={!isSending}
              onChangeText={setDraft}
              onKeyPress={handleComposerKeyPress}
              placeholder={isSending ? 'Preparing the answer...' : 'What did you decide, plan, or notice today?'}
              style={[appStyles.input, appStyles.composerInput, appStyles.composerInputWithButton]}
              value={draft}
            />
            <Pressable disabled={isSending || !draft.trim()} style={[appStyles.iconButton, (isSending || !draft.trim()) && appStyles.iconButtonDisabled]} onPress={handleSend}>
              {isSending ? (
                <Hourglass color={colors.textStrong} size={18} strokeWidth={2.5} />
              ) : (
                <SendHorizontal color={colors.surface} size={18} strokeWidth={2.5} />
              )}
            </Pressable>
          </View>
        </View>
      </Panel>

      <Panel>
        <View>
          <Text style={appStyles.panelTitle}>Latest run events</Text>
          <Text style={appStyles.panelSubtitle}>Persisted in Supabase `run_events` for the selected conversation</Text>
        </View>
        {runEvents.length > 0 ? <AgentEventList events={toAgentEvents(runEvents)} /> : <Text style={appStyles.note}>Send a message to create the first run event stream.</Text>}
      </Panel>
    </View>
  );
}

function createLocalConversation(userId: string, title = 'New conversation'): Conversation {
  const now = new Date().toISOString();

  return {
    id: `local-conversation-${Date.now()}`,
    user_id: userId,
    title,
    status: 'active',
    created_at: now,
    updated_at: now,
    last_message_at: now,
  };
}

function createLocalMessage(conversationId: string, role: Message['role'], contentText: string, sequenceNo: number): Message {
  return {
    id: `local-message-${Date.now()}-${sequenceNo}`,
    conversation_id: conversationId,
    run_id: null,
    role,
    content_text: contentText,
    content_json: {},
    sequence_no: sequenceNo,
    created_at: new Date().toISOString(),
  };
}

function buildLocalRunEvents(): RunEvent[] {
  const now = new Date().toISOString();
  const runId = `local-run-${Date.now()}`;
  const eventTypes: RunEvent['event_type'][] = [
    'run.started',
    'insight.extraction.started',
    'insight.extraction.completed',
    'chart.build.started',
    'chart.build.completed',
    'run.completed',
  ];

  return eventTypes.map((eventType, index) => ({
    id: `${runId}-${index}`,
    run_id: runId,
    event_type: eventType,
    sequence_no: index,
    payload: {
      label: eventType,
      detail: 'Local development event generated without Supabase auth.',
    },
    created_at: now,
  }));
}

function buildLocalDevAnswer(input: string) {
  const normalizedInput = input.toLowerCase();
  const wantsChart = normalizedInput.includes('graph') || normalizedInput.includes('chart') || normalizedInput.includes('visualize');
  const chartLine = wantsChart
    ? 'I also prepared a chart-ready result: NVDA +8.4%, BTC +5.1%, TSLA -2.7% over the sample 3 month window.'
    : 'Ask for a graph or comparison and I will return a chart-ready sample immediately in local dev mode.';

  return `Local dev response: I can answer quickly now because auth is bypassed. ${chartLine} Once Supabase auth or a backend dev user is re-enabled, this same chat path will persist real agent runs, logs, insights, and chart specs.`;
}
