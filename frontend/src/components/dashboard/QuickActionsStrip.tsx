import React from 'react';
import {
  Wind,
  Edit3,
  Heart,
  ChevronRight,
  MessageSquareHeart,
  Mic,
  BarChart3
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface QuickActionsStripProps {
  onStartAIConversation?: () => void;
  onStartVoiceConversation?: () => void;
  onStartMeditation?: () => void;
  onWriteJournal?: () => void;
  onCheckMood?: () => void;
  onViewWeeklyReport?: () => void;
  onTalkCommunity?: () => void;
}

export const QuickActionsStrip: React.FC<QuickActionsStripProps> = ({
  onStartAIConversation,
  onStartVoiceConversation,
  onStartMeditation,
  onWriteJournal,
  onCheckMood,
  onViewWeeklyReport
}) => {
  const { t } = useLanguage();

  const actions = [
    {
      id: 'ai-chat',
      title: t('start_ai_chat', 'Start AI Conversation'),
      icon: MessageSquareHeart,
      bgColor: 'bg-[#E8F5E9] hover:bg-[#D8F3DC]',
      textColor: 'text-[#2D6A4F]',
      iconBg: 'bg-[#2D6A4F]/10',
      iconColor: 'text-[#2D6A4F]',
      onClick: onStartAIConversation
    },
    {
      id: 'voice-chat',
      title: t('start_voice_chat', 'Start Voice Conversation'),
      icon: Mic,
      bgColor: 'bg-[#E3F2FD] hover:bg-[#BBDEFB]/60',
      textColor: 'text-[#1565C0]',
      iconBg: 'bg-[#1565C0]/10',
      iconColor: 'text-[#1565C0]',
      onClick: onStartVoiceConversation
    },
    {
      id: 'mood',
      title: t('complete_mood_checkin', 'Complete Mood Check-in'),
      icon: Heart,
      bgColor: 'bg-[#FFF3E0] hover:bg-[#FFE0B2]/60',
      textColor: 'text-[#E65100]',
      iconBg: 'bg-[#E65100]/10',
      iconColor: 'text-[#E65100]',
      onClick: onCheckMood
    },
    {
      id: 'meditation',
      title: t('begin_breathing', 'Begin Breathing Exercise'),
      icon: Wind,
      bgColor: 'bg-[#E0F2F1] hover:bg-[#B2DFDB]/60',
      textColor: 'text-[#00695C]',
      iconBg: 'bg-[#00695C]/10',
      iconColor: 'text-[#00695C]',
      onClick: onStartMeditation
    },
    {
      id: 'journal',
      title: t('write_journal_entry', 'Write Journal Entry'),
      icon: Edit3,
      bgColor: 'bg-[#F3E5F5] hover:bg-[#E1BEE7]/50',
      textColor: 'text-[#7B1FA2]',
      iconBg: 'bg-[#7B1FA2]/10',
      iconColor: 'text-[#7B1FA2]',
      onClick: onWriteJournal
    },
    {
      id: 'weekly-report',
      title: t('view_weekly_report', 'View Weekly Report'),
      icon: BarChart3,
      bgColor: 'bg-[#EEF2FF] hover:bg-[#E0E7FF]/70',
      textColor: 'text-[#3730A3]',
      iconBg: 'bg-[#3730A3]/10',
      iconColor: 'text-[#3730A3]',
      onClick: onViewWeeklyReport
    }
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
      {actions.map((act) => {
        const Icon = act.icon;
        return (
          <button
            type="button"
            key={act.id}
            onClick={act.onClick}
            className={`p-3.5 rounded-2xl ${act.bgColor} border border-transparent transition-all flex items-center justify-between cursor-pointer group shadow-2xs hover:shadow-md transform hover:-translate-y-0.5 btn-press`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-9 h-9 rounded-xl ${act.iconBg} flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform`}>
                <Icon className={`w-4 h-4 ${act.iconColor}`} />
              </div>
              <span className={`text-xs font-bold ${act.textColor} text-left leading-snug`}>
                {act.title}
              </span>
            </div>

            <ChevronRight className={`w-3.5 h-3.5 ${act.textColor} opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0`} />
          </button>
        );
      })}
    </div>
  );
};
