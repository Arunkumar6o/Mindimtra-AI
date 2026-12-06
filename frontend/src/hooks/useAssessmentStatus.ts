import { useState, useEffect, useCallback } from 'react';
import { checkOnboardingStatus } from '../services/assessmentService';
import type {
  AssessmentCompletionState,
  AuthUser,
  OnboardingPhase,
  StoredInitialAssessmentRecord
} from '../types/assessment';

export interface UseAssessmentStatusResult {
  status: AssessmentCompletionState;
  phase: OnboardingPhase;
  assessmentCompleted: boolean;
  chatbotOnboardingCompleted: boolean;
  assessmentRecord: StoredInitialAssessmentRecord | null;
  error: string | null;
  refreshStatus: () => Promise<void>;
  markCompleted: (record: StoredInitialAssessmentRecord) => void;
  markChatbotOnboardingCompleted: () => void;
}

interface InternalStatusState {
  forUserKey: string;
  phase: OnboardingPhase;
  assessmentCompleted: boolean;
  chatbotOnboardingCompleted: boolean;
  assessmentRecord: StoredInitialAssessmentRecord | null;
  error: string | null;
}

function resolvePhase(assessmentCompleted: boolean, chatbotOnboardingCompleted: boolean): OnboardingPhase {
  if (!assessmentCompleted) return 'assessment';
  if (!chatbotOnboardingCompleted) return 'chatbot_onboarding';
  return 'completed';
}

export function useAssessmentStatus(user: AuthUser | null): UseAssessmentStatusResult {
  const userId = user?.id || '';
  const userEmail = user?.email || '';
  const isDemo = Boolean(user?.isDemo);
  const currentUserKey = userEmail ? `${userId}:${userEmail}:${isDemo}` : '';

  const [state, setState] = useState<InternalStatusState>({
    forUserKey: '',
    phase: 'idle',
    assessmentCompleted: false,
    chatbotOnboardingCompleted: false,
    assessmentRecord: null,
    error: null
  });

  const refreshStatus = useCallback(async () => {
    if (!userEmail) {
      setState({
        forUserKey: '',
        phase: 'idle',
        assessmentCompleted: false,
        chatbotOnboardingCompleted: false,
        assessmentRecord: null,
        error: null
      });
      return;
    }

    setState((prev) => ({
      ...prev,
      forUserKey: currentUserKey,
      phase: 'checking',
      error: null
    }));

    const result = await checkOnboardingStatus({
      id: userId,
      email: userEmail,
      name: user?.name || '',
      isDemo
    });

    if (result.error) {
      setState({
        forUserKey: currentUserKey,
        phase: 'error',
        assessmentCompleted: result.assessmentCompleted,
        chatbotOnboardingCompleted: result.chatbotOnboardingCompleted,
        assessmentRecord: result.assessmentRecord,
        error: result.error
      });
      return;
    }

    setState({
      forUserKey: currentUserKey,
      phase: resolvePhase(result.assessmentCompleted, result.chatbotOnboardingCompleted),
      assessmentCompleted: result.assessmentCompleted,
      chatbotOnboardingCompleted: result.chatbotOnboardingCompleted,
      assessmentRecord: result.assessmentRecord,
      error: null
    });
  }, [currentUserKey, userId, userEmail, isDemo, user?.name]);

  useEffect(() => {
    if (!userEmail) {
      return;
    }

    let cancelled = false;

    const runCheck = async () => {
      const result = await checkOnboardingStatus({
        id: userId,
        email: userEmail,
        name: user?.name || '',
        isDemo
      });

      if (cancelled) return;

      if (result.error) {
        setState({
          forUserKey: currentUserKey,
          phase: 'error',
          assessmentCompleted: result.assessmentCompleted,
          chatbotOnboardingCompleted: result.chatbotOnboardingCompleted,
          assessmentRecord: result.assessmentRecord,
          error: result.error
        });
        return;
      }

      setState({
        forUserKey: currentUserKey,
        phase: resolvePhase(result.assessmentCompleted, result.chatbotOnboardingCompleted),
        assessmentCompleted: result.assessmentCompleted,
        chatbotOnboardingCompleted: result.chatbotOnboardingCompleted,
        assessmentRecord: result.assessmentRecord,
        error: null
      });
    };

    void runCheck();

    return () => {
      cancelled = true;
    };
  }, [currentUserKey, userId, userEmail, isDemo, user?.name]);

  const markCompleted = useCallback(
    (record: StoredInitialAssessmentRecord) => {
      setState((prev) => {
        const chatbotDone = prev.forUserKey === currentUserKey ? prev.chatbotOnboardingCompleted : false;
        return {
          forUserKey: currentUserKey,
          phase: chatbotDone ? 'completed' : 'chatbot_onboarding',
          assessmentCompleted: true,
          chatbotOnboardingCompleted: chatbotDone,
          assessmentRecord: record,
          error: null
        };
      });
    },
    [currentUserKey]
  );

  const markChatbotOnboardingCompleted = useCallback(() => {
    setState((prev) => ({
      forUserKey: currentUserKey,
      phase: 'completed',
      assessmentCompleted: true,
      chatbotOnboardingCompleted: true,
      assessmentRecord: prev.assessmentRecord,
      error: null
    }));
  }, [currentUserKey]);

  if (!userEmail) {
    return {
      status: 'idle',
      phase: 'idle',
      assessmentCompleted: false,
      chatbotOnboardingCompleted: false,
      assessmentRecord: null,
      error: null,
      refreshStatus,
      markCompleted,
      markChatbotOnboardingCompleted
    };
  }

  if (state.forUserKey !== currentUserKey) {
    return {
      status: 'checking',
      phase: 'checking',
      assessmentCompleted: false,
      chatbotOnboardingCompleted: false,
      assessmentRecord: null,
      error: null,
      refreshStatus,
      markCompleted,
      markChatbotOnboardingCompleted
    };
  }

  const legacyStatus: AssessmentCompletionState =
    state.phase === 'checking'
      ? 'checking'
      : state.phase === 'error'
        ? 'error'
        : state.assessmentCompleted
          ? 'completed'
          : 'incomplete';

  return {
    status: legacyStatus,
    phase: state.phase,
    assessmentCompleted: state.assessmentCompleted,
    chatbotOnboardingCompleted: state.chatbotOnboardingCompleted,
    assessmentRecord: state.assessmentRecord,
    error: state.error,
    refreshStatus,
    markCompleted,
    markChatbotOnboardingCompleted
  };
}
