import React, { useState, useMemo } from 'react';
import { ChevronDown, Sparkles, Plus } from 'lucide-react';
import type { MoodEntryRecord } from '../../services/sanctuaryDbService';

interface MoodTrackerChartProps {
  entries?: MoodEntryRecord[];
  onLogMood?: () => void;
}

export const MoodTrackerChart: React.FC<MoodTrackerChartProps> = ({
  entries = [],
  onLogMood
}) => {
  const [selectedTimeframe, setSelectedTimeframe] = useState<'This Week' | 'Last 14 Days' | 'This Month'>('This Week');
  const [selectedPointIndex, setSelectedPointIndex] = useState<number | null>(null);
  const [nowMs] = useState<number>(() => Date.now());

  const chartPoints = useMemo(() => {
    const days =
      selectedTimeframe === 'This Week' ? 7 : selectedTimeframe === 'Last 14 Days' ? 14 : 30;
    const cutoff = nowMs - days * 24 * 60 * 60 * 1000;

    return [...entries]
      .filter((entry) => new Date(entry.recorded_at).getTime() >= cutoff)
      .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime())
      .slice(-10)
      .map((entry) => {
        const dt = new Date(entry.recorded_at);
        const dayLabel = dt.toLocaleDateString([], { weekday: 'short', day: 'numeric' });
        const emoji =
          entry.mood_score >= 8
            ? '😄'
            : entry.mood_score >= 6
              ? '🙂'
              : entry.mood_score >= 4
                ? '😔'
                : '😣';
        return {
          id: entry.id,
          day: dayLabel,
          score: entry.mood_score,
          label: entry.mood_label,
          emotion: entry.primary_emotion,
          emoji
        };
      });
  }, [entries, selectedTimeframe, nowMs]);

  const activePoint =
    chartPoints.length === 0
      ? null
      : selectedPointIndex !== null && selectedPointIndex < chartPoints.length
        ? selectedPointIndex
        : chartPoints.length - 1;

  const width = 360;
  const height = 140;
  const paddingX = 25;
  const paddingY = 20;

  const getCoords = (index: number, total: number, score: number) => {
    const x =
      total <= 1
        ? width / 2
        : paddingX + (index / (total - 1)) * (width - 2 * paddingX);
    // score 1..10 -> bottom..top
    const clampedScore = Math.max(1, Math.min(10, score));
    const y = height - paddingY - ((clampedScore - 1) / 9) * (height - 2 * paddingY);
    return { x, y };
  };

  const points = chartPoints.map((pt, i) => getCoords(i, chartPoints.length, pt.score));

  const svgPath = points.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x},${pt.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx},${prev.y} ${cx},${pt.y} ${pt.x},${pt.y}`;
  }, '');

  const activeData = activePoint !== null ? chartPoints[activePoint] : null;
  const rawLeftPct =
    activePoint !== null && chartPoints.length > 1
      ? (activePoint / (chartPoints.length - 1)) * 100
      : 50;
  const clampedTooltipPct = Math.max(18, Math.min(82, rawLeftPct));

  return (
    <div className="bg-white rounded-3xl p-6 border border-[#e5ebe6] shadow-xs card-interactive space-y-4 h-full flex flex-col justify-between">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#1B4332]">Mood Tracker</h2>
          <p className="text-xs text-slate-500 font-medium">
            {chartPoints.length > 0
              ? `${chartPoints.length} check-in${chartPoints.length === 1 ? '' : 's'} shown`
              : 'Your recorded emotional trend'}
          </p>
        </div>

        <div className="relative">
          <select
            value={selectedTimeframe}
            onChange={(e) => {
              setSelectedTimeframe(e.target.value as 'This Week' | 'Last 14 Days' | 'This Month');
              setSelectedPointIndex(null);
            }}
            aria-label="Mood timeframe"
            className="appearance-none bg-[#f4f7f5] border border-slate-200 text-xs font-semibold text-slate-700 px-3 py-1.5 pr-7 rounded-xl focus:outline-none focus:border-[#2D6A4F] cursor-pointer"
          >
            <option value="This Week">This Week</option>
            <option value="Last 14 Days">Last 14 Days</option>
            <option value="This Month">This Month</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {chartPoints.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 rounded-2xl bg-[#f8faf8] border border-dashed border-[#d8e8dc] space-y-2.5">
          <span className="text-2xl">🌱</span>
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#1B4332]">
              No mood check-ins in {selectedTimeframe.toLowerCase()} yet
            </p>
            <p className="text-[11px] text-slate-500 max-w-xs">
              Log how you feel to start visualizing your personal emotional pattern.
            </p>
          </div>
          {onLogMood && (
            <button
              type="button"
              onClick={onLogMood}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Mood Check-In</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative flex items-center pt-6">
            {/* Y-Axis Emoji Markers */}
            <div className="flex flex-col justify-between h-[140px] pr-3 text-sm shrink-0 select-none">
              <span title="Joyful (8–10)">😄</span>
              <span title="Calm (6–7)">🙂</span>
              <span title="Low (4–5)">😔</span>
              <span title="Heavy (1–3)">😣</span>
            </div>

            <div className="relative flex-1">
              {activeData && (
                <div
                  className="absolute -top-6 transition-all duration-300 transform -translate-x-1/2 z-20"
                  style={{ left: `${clampedTooltipPct}%` }}
                >
                  <div className="bg-[#2D6A4F] text-white text-[11px] font-bold px-3 py-1 rounded-full shadow-md whitespace-nowrap flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                    <span>
                      {activeData.emoji} {activeData.score}/10 • {activeData.label}
                    </span>
                  </div>
                </div>
              )}

              <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[140px] overflow-visible">
                {[1, 4, 7, 10].map((level) => {
                  const y = height - paddingY - ((level - 1) / 9) * (height - 2 * paddingY);
                  return (
                    <line
                      key={level}
                      x1={paddingX}
                      y1={y}
                      x2={width - paddingX}
                      y2={y}
                      stroke="#e2e8e4"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                  );
                })}

                <defs>
                  <linearGradient id="moodGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2D6A4F" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#2D6A4F" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {points.length >= 2 && (
                  <>
                    <path
                      d={`${svgPath} L ${width - paddingX},${height} L ${paddingX},${height} Z`}
                      fill="url(#moodGradient)"
                    />
                    <path
                      d={svgPath}
                      fill="none"
                      stroke="#2D6A4F"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </>
                )}

                {points.map((pt, idx) => (
                  <g
                    key={chartPoints[idx].id}
                    className="cursor-pointer"
                    onClick={() => setSelectedPointIndex(idx)}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={activePoint === idx ? '6' : '4'}
                      fill={activePoint === idx ? '#2D6A4F' : '#ffffff'}
                      stroke="#2D6A4F"
                      strokeWidth="2.5"
                    />
                    <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                  </g>
                ))}
              </svg>
            </div>
          </div>

          {/* X-Axis Day Labels */}
          <div className="flex justify-between pl-8 pr-2 text-[10px] font-semibold text-slate-400">
            {chartPoints.map((pt, idx) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => setSelectedPointIndex(idx)}
                className={`cursor-pointer transition-colors ${
                  activePoint === idx ? 'text-[#2D6A4F] font-bold' : 'hover:text-slate-600'
                }`}
              >
                {pt.day}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
