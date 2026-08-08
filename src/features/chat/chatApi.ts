import { supabase } from '../../lib/supabase';
import type { Conversation, Message } from '../../types/database';

export async function listConversations() {
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .neq('status', 'deleted')
    .order('last_message_at', { ascending: false, nullsFirst: false });

  if (error) {
    throw error;
  }

  return (data ?? []) as Conversation[];
}

export async function createConversation(userId: string, title = 'New conversation') {
  const { data, error } = await supabase
    .from('conversations')
    .insert({
      user_id: userId,
      title,
      last_message_at: new Date().toISOString(),
    })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  return data as Conversation;
}

export async function deleteConversation(conversationId: string) {
  const { error } = await supabase.from('conversations').delete().eq('id', conversationId);

  if (error) {
    throw error;
  }
}

export async function listMessages(conversationId: string) {
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('sequence_no', { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as Message[];
}

export async function sendUserMessage(conversation: Conversation, contentText: string) {
  const { data: lastMessage, error: sequenceError } = await supabase
    .from('messages')
    .select('sequence_no')
    .eq('conversation_id', conversation.id)
    .order('sequence_no', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (sequenceError) {
    throw sequenceError;
  }

  const sequenceNo = ((lastMessage as Pick<Message, 'sequence_no'> | null)?.sequence_no ?? -1) + 1;
  const createdAt = new Date().toISOString();

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversation.id,
      role: 'user',
      content_text: contentText,
      sequence_no: sequenceNo,
    })
    .select('*')
    .single();

  if (error) {
    throw error;
  }

  const nextTitle = conversation.title === 'New conversation' ? contentText.slice(0, 48) : conversation.title;

  const { data: updatedConversation, error: updateError } = await supabase
    .from('conversations')
    .update({
      last_message_at: createdAt,
      title: nextTitle,
      updated_at: createdAt,
    })
    .eq('id', conversation.id)
    .select('*')
    .single();

  if (updateError) {
    throw updateError;
  }

  return {
    conversation: updatedConversation as Conversation,
    message: data as Message,
  };
}
