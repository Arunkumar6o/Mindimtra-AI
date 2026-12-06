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
  rankingOnboardingCompleted: boolean;
  assessmentRecord: StoredInitialAssessmentRecord | null;
  error: string | null;
  refreshStatus: () => Promise<void>;
  markCompleted: (record: StoredInitialAssessmentRecord) => void;
  markChatbotOnboardingCompleted: () => void;
  markRankingOnboardingCompleted: () => void;
}

interface InternalStatusState {
  forUserKey: string;
  phase: OnboardingPhase;
  assessmentCompleted: boolean;
  chatbotOnboardingCompleted: boolean;
  rankingOnboardingCompleted: boolean;
  assessmentRecord: StoredInitialAssessmentRecord | null;
  error: string | null;
}

function resolvePhase(
  assessmentCompleted: boolean,
  chatbotOnboardingCompleted: boolean,
  rankingOnboardingCompleted: boolean
): OnboardingPhase {
  if (!assessmentCompleted) return 'assessment';
  if (!chatbotOnboardingCompleted) return 'chatbot_onboarding';
  if (!rankingOnboardingCompleted) return 'ranking_summary';
  return 'completed';
}

export function useAssessmentStatus(user: AuthUser | null): UseAssessmentStatusResult {
  const userId = user?.id || '';
  const userEmail = user?.email || '';
  const currentUserKey = userEmail ? `${userId}:${userEmail}` : '';

  const [state, setState] = useState<InternalStatusState>({
    forUserKey: '',
    phase: 'idle',
    assessmentCompleted: false,
    chatbotOnboardingCompleted: false,
    rankingOnboardingCompleted: false,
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
        rankingOnboardingCompleted: false,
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
      name: user?.name || ''
    });

    if (result.error) {
      setState({
        forUserKey: currentUserKey,
        phase: 'error',
        assessmentCompleted: result.assessmentCompleted,
        chatbotOnboardingCompleted: result.chatbotOnboardingCompleted,
        rankingOnboardingCompleted: result.rankingOnboardingCompleted,
        assessmentRecord: result.assessmentRecord,
        error: result.error
      });
      return;
    }

    setState({
      forUserKey: currentUserKey,
      phase: resolvePhase(
        result.assessmentCompleted,
        result.chatbotOnboardingCompleted,
        result.rankingOnboardingCompleted
      ),
      assessmentCompleted: result.assessmentCompleted,
      chatbotOnboardingCompleted: result.chatbotOnboardingCompleted,
      rankingOnboardingCompleted: result.rankingOnboardingCompleted,
      assessmentRecord: result.assessmentRecord,
      error: null
    });
  }, [currentUserKey, userId, userEmail, user?.name]);

  useEffect(() => {
    if (!userEmail) {
      return;
    }

    let cancelled = false;

    const runCheck = async () => {
      const result = await checkOnboardingStatus({
        id: userId,
        email: userEmail,
        name: user?.name || ''
      });

      if (cancelled) return;

      if (result.error) {
        setState({
          forUserKey: currentUserKey,
          phase: 'error',
          assessmentCompleted: result.assessmentCompleted,
          chatbotOnboardingCompleted: result.chatbotOnboardingCompleted,
          rankingOnboardingCompleted: result.rankingOnboardingCompleted,
          assessmentRecord: result.assessmentRecord,
          error: result.error
        });
        return;
      }

      setState({
        forUserKey: currentUserKey,
        phase: resolvePhase(
          result.assessmentCompleted,
          result.chatbotOnboardingCompleted,
          result.rankingOnboardingCompleted
        ),
        assessmentCompleted: result.assessmentCompleted,
        chatbotOnboardingCompleted: result.chatbotOnboardingCompleted,
        rankingOnboardingCompleted: result.rankingOnboardingCompleted,
        assessmentRecord: result.assessmentRecord,
        error: null
      });
    };

    void runCheck();

    return () => {
      cancelled = true;
    };
  }, [currentUserKey, userId, userEmail, user?.name]);

  const markCompleted = useCallback(
    (record: StoredInitialAssessmentRecord) => {
      setState((prev) => {
        const chatbotDone = prev.forUserKey === currentUserKey ? prev.chatbotOnboardingCompleted : false;
        const rankingDone = prev.forUserKey === currentUserKey ? prev.rankingOnboardingCompleted : false;
        return {
          forUserKey: currentUserKey,
          phase: resolvePhase(true, chatbotDone, rankingDone),
          assessmentCompleted: true,
          chatbotOnboardingCompleted: chatbotDone,
          rankingOnboardingCompleted: rankingDone,
          assessmentRecord: record,
          error: null
        };
      });
    },
    [currentUserKey]
  );

  const markChatbotOnboardingCompleted = useCallback(() => {
    setState((prev) => {
      const rankingDone = prev.forUserKey === currentUserKey ? prev.rankingOnboardingCompleted : false;
      return {
        forUserKey: currentUserKey,
        phase: rankingDone ? 'completed' : 'ranking_summary',
        assessmentCompleted: true,
        chatbotOnboardingCompleted: true,
        rankingOnboardingCompleted: rankingDone,
        assessmentRecord: prev.assessmentRecord,
        error: null
      };
    });
  }, [currentUserKey]);

  const markRankingOnboardingCompleted = useCallback(() => {
    setState((prev) => ({
      forUserKey: currentUserKey,
      phase: 'completed',
      assessmentCompleted: true,
      chatbotOnboardingCompleted: true,
      rankingOnboardingCompleted: true,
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
      rankingOnboardingCompleted: false,
      assessmentRecord: null,
      error: null,
      refreshStatus,
      markCompleted,
      markChatbotOnboardingCompleted,
      markRankingOnboardingCompleted
    };
  }

  if (state.forUserKey !== currentUserKey) {
    return {
      status: 'checking',
      phase: 'checking',
      assessmentCompleted: false,
      chatbotOnboardingCompleted: false,
      rankingOnboardingCompleted: false,
      assessmentRecord: null,
      error: null,
      refreshStatus,
      markCompleted,
      markChatbotOnboardingCompleted,
      markRankingOnboardingCompleted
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
    rankingOnboardingCompleted: state.rankingOnboardingCompleted,
    assessmentRecord: state.assessmentRecord,
    error: state.error,
    refreshStatus,
    markCompleted,
    markChatbotOnboardingCompleted,
    markRankingOnboardingCompleted
  };
}
