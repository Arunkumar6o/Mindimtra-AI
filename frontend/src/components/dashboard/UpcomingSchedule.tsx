import React, { useState, useEffect } from 'react';
import { Calendar, Video, ChevronRight, Plus } from 'lucide-react';
import { getAppointments, type AppointmentRecord } from '../../services/sanctuaryDbService';

interface UpcomingScheduleProps {
  userId?: string;
  onSeeAll?: () => void;
  onSelectItem?: (id: string) => void;
}

export const UpcomingSchedule: React.FC<UpcomingScheduleProps> = ({
  userId = '',
  onSeeAll,
  onSelectItem
}) => {
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void getAppointments(userId).then((list) => {
      if (!cancelled) {
        setAppointments(list);
        setIsLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const upcomingList = appointments.slice(0, 3);

  return (
    <div className="bg-white rounded-3xl p-5 border border-[#e5ebe6] shadow-xs space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#1B4332]">Upcoming Sessions</h3>
        <button
          type="button"
          onClick={onSeeAll}
          className="text-xs font-semibold text-[#2D6A4F] hover:underline cursor-pointer"
        >
          Manage
        </button>
      </div>

      {isLoading ? (
        <p className="text-xs text-slate-400 py-3 text-center">Loading schedule...</p>
      ) : upcomingList.length === 0 ? (
        <div className="p-4 rounded-2xl bg-[#f8faf8] border border-dashed border-[#d8e8dc] text-center space-y-2.5">
          <p className="text-xs text-slate-600 font-medium">No upcoming therapy sessions yet.</p>
          {onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#E8F5E9] hover:bg-[#D8F3DC] text-[#2D6A4F] text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Book in Therapy Contact</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {upcomingList.map((evt) => (
            <button
              type="button"
              key={evt.id}
              onClick={() => (onSelectItem ? onSelectItem(evt.id) : onSeeAll?.())}
              className="w-full text-left flex items-center justify-between p-3 rounded-2xl hover:bg-[#f4f7f5] transition-colors cursor-pointer group border border-slate-100 hover:border-slate-200"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#E8F5E9] flex items-center justify-center shrink-0">
                  {evt.type === 'therapy' ? (
                    <Video className="w-4 h-4 text-[#2D6A4F]" />
                  ) : (
                    <Calendar className="w-4 h-4 text-[#2D6A4F]" />
                  )}
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-slate-800 leading-snug group-hover:text-[#2D6A4F] transition-colors truncate">
                    {evt.title}
                  </h4>
                  <p className="text-[11px] text-slate-500 font-medium truncate">
                    {evt.appointment_date}, {evt.appointment_time} • {evt.provider_name}
                  </p>
                </div>
              </div>

              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
