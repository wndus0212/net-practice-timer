import React, { useState, useEffect } from 'react';
import { Storage } from '../utils/storage';
import type { InstrumentCategory, PracticeSession, FullTheme } from '../types';
import { formatDurationToKorean } from '../utils/formatters';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  ReferenceLine,
} from 'recharts';
import { Clock, Calendar, PieChart as PieIcon, Trash2, TrendingUp, Award, ChevronDown } from 'lucide-react';

interface StatsPanelProps {
  categories: InstrumentCategory[];
  lastUpdateKey: number;
  theme?: FullTheme;
}

const MONO_PALETTE = ['#f59e0b', '#3b82f6', '#10b981', '#ec4899', '#8b5cf6', '#eab308'];

export const StatsPanel: React.FC<StatsPanelProps> = ({ categories, lastUpdateKey, theme }) => {
  const [sessions, setSessions] = useState<PracticeSession[]>([]);
  const [daysData, setDaysData] = useState<any[]>([]);
  const [categoryData, setCategoryData] = useState<any[]>([]);
  const [todayStats, setTodayStats] = useState({ totalSec: 0, sessionCount: 0 });
  const [timeRange, setTimeRange] = useState<'week' | 'month'>('week');
  const [visibleCount, setVisibleCount] = useState<number>(30);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const accentColor = theme?.accent || '#f59e0b';
  const panelBg = theme?.bgPanel || '#14161a';
  const cardBg = theme?.bgCard || '#090a0d';
  const borderColor = theme?.border || '#23262e';
  const textPrimary = theme?.textPrimary || '#f4f4f5';
  const textSecondary = theme?.textSecondary || '#8694a6';

  const daysCount = timeRange === 'week' ? 7 : 30;

  const loadData = () => {
    setSessions(Storage.getSessions());
    setDaysData(Storage.getLastNDaysData(daysCount));
    setCategoryData(Storage.getCategoryDistribution());
    setTodayStats(Storage.getTodayStats());
  };

  useEffect(() => {
    loadData();
  }, [lastUpdateKey, timeRange]);

  const confirmDeleteSession = () => {
    if (!pendingDeleteId) return;
    Storage.deleteSession(pendingDeleteId);
    setPendingDeleteId(null);
    loadData();
  };

  const handleChangeSessionCategory = (sessionId: string, newCategoryId: string) => {
    const selected = categories.find((c) => c.id === newCategoryId);
    if (!selected) return;
    Storage.updateSessionCategory(sessionId, selected);
    loadData();
  };

  const totalPeriodSec = daysData.reduce((acc, d) => acc + (d.totalSec || 0), 0);
  const totalPeriodMinutes = totalPeriodSec / 60;
  const dailyAverageMinutes = Math.round((totalPeriodMinutes / daysCount) * 10) / 10;
  const activeDays = daysData.filter((d) => (d.totalSec || 0) > 0).length;
  const activeDayAverageMinutes = activeDays > 0 ? Math.round((totalPeriodMinutes / activeDays) * 10) / 10 : 0;

  return (
    <div className="space-y-3">
      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-2 gap-2">
        {/* Today Total */}
        <div
          className="rounded-[4px] p-2.5 flex flex-col border"
          style={{ backgroundColor: panelBg, borderColor }}
        >
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#71717a]">
            <Clock className="w-3 h-3" style={{ color: accentColor }} />
            <span>TODAY TOTAL</span>
          </div>
          <div className="text-lg font-bold font-mono mt-0.5 tabular-nums" style={{ color: textPrimary }}>
            {formatDurationToKorean(todayStats.totalSec)}
          </div>
          <div className="text-[9px] font-mono text-[#71717a]">
            {todayStats.sessionCount} SESSIONS LOGGED
          </div>
        </div>

        {/* Period Total */}
        <div
          className="rounded-[4px] p-2.5 flex flex-col border"
          style={{ backgroundColor: panelBg, borderColor }}
        >
          <div className="flex items-center justify-between text-[10px] font-mono" style={{ color: theme?.textSecondary || '#71717a' }}>
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3 h-3" style={{ color: textPrimary }} />
              <span>{timeRange === 'week' ? '7-DAY' : '30-DAY'} TOTAL</span>
            </div>
            <span className="text-[9px] px-1 py-0.2 rounded border" style={{ borderColor }}>
              {timeRange === 'week' ? '주간' : '월간'}
            </span>
          </div>
          <div className="text-lg font-bold font-mono mt-0.5 tabular-nums" style={{ color: accentColor }}>
            {formatDurationToKorean(Math.round(totalPeriodSec))}
          </div>
          <div className="text-[9px] font-mono text-[#71717a]">
            {daysCount}일간 누적 연습
          </div>
        </div>

        {/* Daily Average */}
        <div
          className="rounded-[4px] p-2.5 flex flex-col border"
          style={{ backgroundColor: panelBg, borderColor }}
        >
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#71717a]">
            <TrendingUp className="w-3 h-3 text-emerald-400" />
            <span>DAILY AVERAGE (일일 평균)</span>
          </div>
          <div className="text-lg font-bold font-mono mt-0.5 tabular-nums" style={{ color: textPrimary }}>
            {dailyAverageMinutes} <span className="text-xs font-normal" style={{ color: theme?.textSecondary || '#71717a' }}>분/일</span>
          </div>
          <div className="text-[9px] font-mono text-[#71717a]">
            {timeRange === 'week' ? '최근 7일' : '최근 30일'} 전체 일수 기준
          </div>
        </div>

        {/* Active Day Average */}
        <div
          className="rounded-[4px] p-2.5 flex flex-col border"
          style={{ backgroundColor: panelBg, borderColor }}
        >
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#71717a]">
            <Award className="w-3 h-3 text-amber-400" />
            <span>ACTIVE AVG (연습일 평균)</span>
          </div>
          <div className="text-lg font-bold font-mono mt-0.5 tabular-nums" style={{ color: accentColor }}>
            {activeDayAverageMinutes} <span className="text-xs font-normal text-[#71717a]">분/연습일</span>
          </div>
          <div className="text-[9px] font-mono text-[#71717a]">
            연습한 {activeDays}일 동안의 평균 ({Math.round((activeDays / daysCount) * 100)}% 실천)
          </div>
        </div>
      </div>

      {/* Practice Trend Bar Chart */}
      <div
        className="rounded-[4px] p-3 border"
        style={{ backgroundColor: panelBg, borderColor }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold tracking-wider uppercase" style={{ color: textSecondary }}>
            <Calendar className="w-3 h-3" />
            <span>PRACTICE TREND // {timeRange === 'week' ? 'WEEKLY (7 DAYS)' : 'MONTHLY (30 DAYS)'}</span>
          </div>

          {/* Time Range Selector Chips */}
          <div
            className="flex items-center gap-1 p-0.5 rounded-[2px] border"
            style={{ backgroundColor: cardBg, borderColor }}
          >
            <button
              onClick={() => setTimeRange('week')}
              className="px-2 py-0.5 text-[9px] font-mono font-bold rounded-[1px] transition-colors"
              style={
                timeRange === 'week'
                  ? { backgroundColor: accentColor, color: '#000' }
                  : { color: theme?.textSecondary || '#71717a' }
              }
            >
              주간 (7일)
            </button>
            <button
              onClick={() => setTimeRange('month')}
              className="px-2 py-0.5 text-[9px] font-mono font-bold rounded-[1px] transition-colors"
              style={
                timeRange === 'month'
                  ? { backgroundColor: accentColor, color: '#000' }
                  : { color: theme?.textSecondary || '#71717a' }
              }
            >
              월간 (30일)
            </button>
          </div>
        </div>

        {/* Average Indicator Subtitle */}
        <div className="flex items-center justify-between text-[9px] font-mono mb-2 px-1" style={{ color: theme?.textSecondary || '#71717a' }}>
          <span>
            점선: 일일 평균 <strong style={{ color: accentColor }}>{dailyAverageMinutes}분</strong>
          </span>
          <span>
            연습 달성: <strong style={{ color: textPrimary }}>{activeDays}일</strong> / {daysCount}일
          </span>
        </div>

        <div className="h-44 w-full">
          {daysData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daysData} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
                <XAxis
                  dataKey="displayDate"
                  stroke={theme?.textSecondary || '#71717a'}
                  fontSize={9}
                  tickLine={false}
                  interval={timeRange === 'month' ? 4 : 0}
                />
                <YAxis stroke={theme?.textSecondary || '#71717a'} fontSize={9} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: panelBg,
                    borderColor,
                    color: textPrimary,
                    borderRadius: '2px',
                    fontSize: '11px',
                    fontFamily: 'monospace',
                  }}
                  formatter={(val: any) => [`${val} 분`, '연습 시간']}
                />
                <ReferenceLine
                  y={dailyAverageMinutes}
                  stroke={accentColor}
                  strokeDasharray="3 3"
                  strokeOpacity={0.8}
                />
                <Bar dataKey="totalMinutes" fill={accentColor} radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs font-mono text-[#52525b]">
              NO DATA
            </div>
          )}
        </div>
      </div>

      {/* Category / Instrument Distribution Pie Chart */}
      <div
        className="rounded-[4px] p-3 border"
        style={{ backgroundColor: panelBg, borderColor }}
      >
        <div className="text-[10px] font-mono tracking-wider font-bold uppercase mb-2 flex items-center gap-1.5" style={{ color: textSecondary }}>
          <PieIcon className="w-3 h-3" /> TIME PER INSTRUMENT
        </div>
        <div className="h-40 w-full flex items-center justify-center">
          {categoryData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={34}
                  outerRadius={56}
                  paddingAngle={3}
                  dataKey="minutes"
                >
                  {categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color || MONO_PALETTE[index % MONO_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: panelBg,
                    borderColor,
                    color: textPrimary,
                    borderRadius: '2px',
                    fontSize: '11px',
                    fontFamily: 'monospace',
                  }}
                  formatter={(val: any, name: any) => [`${val} 분`, name]}
                />
                <Legend
                  formatter={(val) => <span className="text-[10px] font-mono" style={{ color: textSecondary }}>{val}</span>}
                  layout="horizontal"
                  verticalAlign="bottom"
                  align="center"
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="text-xs font-mono" style={{ color: textSecondary }}>
              기록된 연습 데이터가 없습니다.
            </div>
          )}
        </div>
      </div>

      {/* Recent Sessions List */}
      <div
        className="rounded-[4px] p-3 border"
        style={{ backgroundColor: panelBg, borderColor }}
      >
        <div className="text-[10px] font-mono tracking-wider font-bold uppercase mb-2 flex items-center justify-between" style={{ color: textSecondary }}>
          <span>RECENT SESSIONS</span>
          <span>{sessions.length} LOGGED</span>
        </div>

        <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
          {sessions.length === 0 ? (
            <p className="text-xs font-mono text-center py-4" style={{ color: textSecondary }}>저장된 세션이 없습니다.</p>
          ) : (
            <>
              {sessions.slice(0, visibleCount).map((sess) => {
                const matchedCat = categories.find((c) => c.id === sess.categoryId);
                const icon = matchedCat?.icon || '🎵';

                return (
                  <div
                    key={sess.id}
                    className="flex items-center justify-between p-1.5 px-2 rounded-[2px] border transition-colors"
                    style={{ backgroundColor: cardBg, borderColor }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm select-none shrink-0">{icon}</span>
                      <div className="min-w-0">
                        <div className="relative inline-flex items-center">
                          <select
                            value={sess.categoryId}
                            onChange={(e) => handleChangeSessionCategory(sess.id, e.target.value)}
                            title="클릭하여 악기 변경"
                            className="text-xs font-mono font-bold bg-transparent pr-4 py-0 focus:outline-none appearance-none cursor-pointer rounded hover:opacity-80"
                            style={{ color: textPrimary }}
                          >
                            {!matchedCat && (
                              <option
                                value={sess.categoryId}
                                style={{ backgroundColor: panelBg, color: textPrimary }}
                              >
                                {sess.categoryName}
                              </option>
                            )}
                            {categories.map((cat) => (
                              <option
                                key={cat.id}
                                value={cat.id}
                                style={{ backgroundColor: panelBg, color: textPrimary }}
                              >
                                {cat.icon ? `${cat.icon} ` : ''}{cat.name}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            className="w-2.5 h-2.5 absolute right-0.5 pointer-events-none opacity-60"
                            style={{ color: theme?.textSecondary || '#8694a6' }}
                          />
                        </div>
                        <div className="text-[9px] font-mono" style={{ color: theme?.textSecondary || '#71717a' }}>
                          {sess.date} ({new Date(sess.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono font-bold tabular-nums" style={{ color: accentColor }}>
                        {formatDurationToKorean(sess.durationSec)}
                      </span>
                      <button
                        onClick={() => setPendingDeleteId(sess.id)}
                        className="hover:text-rose-400 p-1 transition-colors"
                        style={{ color: textSecondary }}
                        title="세션 삭제"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {sessions.length > visibleCount && (
                <button
                  onClick={() => setVisibleCount((prev) => prev + 30)}
                  className="w-full py-1.5 text-[10px] font-mono font-bold rounded-[2px] border transition-colors"
                  style={{
                    backgroundColor: cardBg,
                    borderColor,
                    color: theme?.textSecondary || '#8694a6',
                  }}
                >
                  이전 기록 더 보기 ({sessions.length - visibleCount}개 남음)
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Custom Session Delete Confirmation Modal */}
      {pendingDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className="w-full max-w-xs rounded-lg border p-4 shadow-2xl space-y-3"
            style={{ backgroundColor: panelBg, borderColor, color: textPrimary }}
          >
            <h3 className="text-sm font-bold">세션 삭제</h3>
            <p className="text-xs leading-relaxed" style={{ color: textSecondary }}>
              이 연습 세션 기록을 삭제할까요? 삭제된 기록은 되돌릴 수 없습니다.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setPendingDeleteId(null)}
                className="px-3 py-1.5 rounded text-xs font-medium border transition-colors"
                style={{ backgroundColor: cardBg, borderColor, color: textPrimary }}
              >
                취소
              </button>
              <button
                onClick={confirmDeleteSession}
                className="px-3 py-1.5 rounded text-xs font-bold bg-rose-500 text-white hover:bg-rose-600 transition-colors"
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StatsPanel;