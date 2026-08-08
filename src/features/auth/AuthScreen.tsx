import { useState } from 'react';
import { Alert, StatusBar, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { AppScreen } from '../../mobile/AppScreen';
import { appStyles } from '../../styles';
import { signInWithEmail } from './authApi';

export function AuthScreen() {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSignIn() {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      Alert.alert('Email required', 'Enter your email to receive a sign-in link.');
      return;
    }

    setIsSubmitting(true);

    try {
      await signInWithEmail(cleanEmail);
      Alert.alert('Check your email', 'Supabase sent you a magic link to sign in.');
    } catch (error) {
      Alert.alert('Sign-in failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AppScreen>
      <StatusBar barStyle="dark-content" />
      <View style={appStyles.authHero}>
        <Text style={appStyles.eyebrow}>Data Viz Assistant</Text>
        <Text style={appStyles.title}>Conversation intelligence starts here</Text>
        <Text style={appStyles.subtitle}>Sign in to save conversations, agent runs, insights, and charts to Supabase.</Text>
      </View>

      <View style={appStyles.panel}>
        <View style={appStyles.inputGroup}>
          <Text style={appStyles.inputLabel}>Email</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="you@example.com"
            style={appStyles.input}
            value={email}
          />
        </View>

        <TouchableOpacity disabled={isSubmitting} style={appStyles.actionButton} onPress={handleSignIn}>
          <Text style={appStyles.actionButtonText}>{isSubmitting ? 'Sending...' : 'Send magic link'}</Text>
        </TouchableOpacity>
      </View>
    </AppScreen>
  );
}
