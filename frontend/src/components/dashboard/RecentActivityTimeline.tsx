import React, { useState, useEffect } from 'react';
import { Wind, Smile, BookOpen } from 'lucide-react';
import {
  getActivityLogsFromDb,
  getJournalEntriesFromDb,
  type MoodEntryRecord
} from '../../services/sanctuaryDbService';

interface TimelineEvent {
  id: string;
  action: string;
  timestampMs: number;
  timeLabel: string;
  kind: 'activity' | 'mood' | 'journal';
}

interface RecentActivityTimelineProps {
  userId?: string;
  moodEntries?: MoodEntryRecord[];
  onSeeAll?: () => void;
}

function formatShortTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recently';
  return dt.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const RecentActivityTimeline: React.FC<RecentActivityTimelineProps> = ({
  userId = '',
  moodEntries = [],
  onSeeAll
}) => {
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const loadTimeline = async () => {
      const [activities, journals] = await Promise.all([
        getActivityLogsFromDb(userId),
        getJournalEntriesFromDb(userId)
      ]);
      if (cancelled) return;

      const combined: TimelineEvent[] = [
        ...moodEntries.slice(0, 4).map((m) => ({
          id: `mood-${m.id}`,
          action: `Mood check-in: ${m.mood_label} (${m.mood_score}/10)`,
          timestampMs: new Date(m.recorded_at).getTime(),
          timeLabel: formatShortTime(m.recorded_at),
          kind: 'mood' as const
        })),
        ...journals.slice(0, 4).map((j) => ({
          id: `journal-${j.id}`,
          action: `Journaled: ${j.title}`,
          timestampMs: new Date(j.created_at).getTime(),
          timeLabel: formatShortTime(j.created_at),
          kind: 'journal' as const
        })),
        ...activities.slice(0, 4).map((a) => ({
          id: `act-${a.id}`,
          action: `Completed: ${a.activity_title}`,
          timestampMs: new Date(a.completed_at).getTime(),
          timeLabel: formatShortTime(a.completed_at),
          kind: 'activity' as const
        }))
      ]
        .sort((a, b) => b.timestampMs - a.timestampMs)
        .slice(0, 4);

      setEvents(combined);
      setIsLoading(false);
    };

    void loadTimeline();
    return () => {
      cancelled = true;
    };
  }, [userId, moodEntries]);

  return (
    <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs space-y-4 h-full flex flex-col justify-between">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-[#1B4332]">Recent Activity</h3>
        <button
          type="button"
          onClick={onSeeAll}
          className="text-xs font-semibold text-[#2D6A4F] hover:underline cursor-pointer"
        >
          See All
        </button>
      </div>

      {isLoading ? (
        <p className="text-xs text-slate-400 py-6 text-center">Loading recent activity...</p>
      ) : events.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 rounded-2xl bg-[#f8faf8] border border-dashed border-[#d8e8dc] space-y-2">
          <p className="text-xs font-bold text-[#1B4332]">No recent sessions logged yet</p>
          <p className="text-[11px] text-slate-500 max-w-xs">
            Your mood check-ins, MY MIRROR reflections, and breathing sessions will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5 relative flex-1">
          <div className="absolute left-4 top-4 bottom-4 w-0.5 bg-slate-100 pointer-events-none" />

          {events.map((act) => {
            const Icon =
              act.kind === 'mood' ? Smile : act.kind === 'journal' ? BookOpen : Wind;
            const iconStyles =
              act.kind === 'mood'
                ? 'bg-[#FFF3E0] text-[#E65100]'
                : act.kind === 'journal'
                  ? 'bg-[#E3F2FD] text-[#1976D2]'
                  : 'bg-[#E8F5E9] text-[#2D6A4F]';

            return (
              <div key={act.id} className="flex items-center gap-3.5 relative z-10 group">
                <div
                  className={`w-8 h-8 rounded-full ${iconStyles} flex items-center justify-center shrink-0 border border-white shadow-2xs`}
                >
                  <Icon className="w-4 h-4" />
                </div>

                <div className="flex-1 border-b border-slate-100 pb-2.5 group-last:border-none min-w-0">
                  <p className="text-xs font-bold text-slate-800 leading-snug truncate">
                    {act.action}
                  </p>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                    {act.timeLabel}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
