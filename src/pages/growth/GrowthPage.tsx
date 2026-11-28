import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  PieChart as PieIcon,
  BookOpen,
  Droplet,
  CheckCircle,
  FileText,
  Award,
  Sparkles,
  Download,
  Share2,
  ArrowLeft,
} from 'lucide-react';
import { sounds } from '../../services/audio/soundEffects';
import { haptic } from '../../services/haptic/hapticFeedback';
import { getHabitLogsInRange } from '../../services/supabase/habitService';
import {
  addDaysToDateString,
  formatShortDate,
  getTodayISTDate,
  isHabitScheduledOnDate,
} from '../../utils/dateUtils';
import type {
  UserProfile,
  ChallengeCommitment,
  StudySubject,
  HydrationGlass,
  HabitItem,
  DailySnapshot,
} from '../../types';

interface GrowthPageProps {
  user: UserProfile;
  challenge: ChallengeCommitment;
  subjects: StudySubject[];
  hydration: HydrationGlass[];
  habits: HabitItem[];
  lifetimeXp: number;
  streak: number;
  onBack?: () => void;
}

export const GrowthPage: React.FC<GrowthPageProps> = ({
  user,
  challenge,
  subjects,
  hydration,
  habits,
  lifetimeXp,
  streak,
  onBack,
}) => {
  const [subSection, setSubSection] = useState<'daily' | 'study' | 'habits' | 'hydration' | 'report'>('daily');
  const [logsByDate, setLogsByDate] = useState<Record<string, string[]>>({});
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(false);

  const todayDate = getTodayISTDate();

  useEffect(() => {
    let cancelled = false;
    setIsLoadingLogs(true);

    getHabitLogsInRange(challenge.startDate, todayDate)
      .then((result) => {
        if (!cancelled) {
          setLogsByDate(result);
        }
      })
      .catch((err) => {
        console.warn('Could not load habit logs for analytics:', err);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingLogs(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [challenge.startDate, todayDate]);

  const weeklyHabitTrend = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const offset = idx - 6;
      const dateStr = addDaysToDateString(todayDate, offset);
      const isToday = dateStr === todayDate;
      const scheduled = habits.filter((h) => isHabitScheduledOnDate(h, dateStr));
      const completedCount = isToday
        ? habits.filter((h) => h.isCompleted).length
        : (logsByDate[dateStr] ?? []).length;
      const scheduledCount = scheduled.length;
      const pct =
        scheduledCount > 0
          ? Math.min(100, Math.round((completedCount / scheduledCount) * 100))
          : completedCount > 0
          ? 100
          : 0;

      return {
        dateStr,
        label: formatShortDate(dateStr),
        isToday,
        completedCount,
        scheduledCount,
        pct,
      };
    });
  }, [todayDate, habits, logsByDate]);

  const weeklyConsistencyPct = useMemo(() => {
    const activeDays = weeklyHabitTrend.filter(
      (d) => d.scheduledCount > 0 || d.completedCount > 0
    );
    if (activeDays.length === 0) return 0;
    const sumPct = activeDays.reduce((sum, d) => sum + d.pct, 0);
    return Math.round(sumPct / activeDays.length);
  }, [weeklyHabitTrend]);

  const activeHabitDaysCount = useMemo(() => {
    const datesWithLogs = new Set(
      Object.entries(logsByDate)
        .filter(([, ids]) => ids.length > 0)
        .map(([date]) => date)
    );
    if (habits.some((h) => h.isCompleted)) {
      datesWithLogs.add(todayDate);
    }
    return datesWithLogs.size;
  }, [logsByDate, habits, todayDate]);

  // Calculations for Today's Performance
  const completedHydration = hydration.filter((h) => h.isFilled).length;
  const completedSubjects = subjects.filter((s) => s.isCompleted).length;
  const partialSubjects = subjects.filter(
    (s) => !s.isCompleted && s.actualSecondsStudied > 0
  ).length;
  const completedHabits = habits.filter((h) => h.isCompleted).length;

  const totalTasks = hydration.length + subjects.length + habits.length;
  const totalCompleted = completedHydration + completedSubjects + completedHabits;

  // Pie chart calculation (sums cleanly to 100% when tasks exist)
  const completedPct = totalTasks > 0 ? Math.round((totalCompleted / totalTasks) * 100) : 0;
  const rawPartialPct = totalTasks > 0 ? Math.round((partialSubjects / totalTasks) * 100) : 0;
  const partialPct = Math.min(rawPartialPct, Math.max(0, 100 - completedPct));
  const missedPct = totalTasks > 0 ? Math.max(0, 100 - completedPct - partialPct) : 100;

  // Dynamic study & hydration targets
  const totalStudyMinutes = Math.round(
    subjects.reduce((sum, s) => sum + s.actualSecondsStudied, 0) / 60
  );
  const totalStudyTargetMinutes = subjects.reduce((sum, s) => sum + s.targetMinutes, 0);
  const totalWaterMl = hydration
    .filter((h) => h.isFilled)
    .reduce((sum, h) => sum + h.amountMl, 0);
  const totalWaterTargetMl = hydration.reduce((sum, h) => sum + h.amountMl, 0);

  // Study Subject Breakdown (safe for empty subjects)
  const mostConsistentSubject =
    subjects.length > 0
      ? subjects.reduce((prev, curr) =>
          curr.actualSecondsStudied > prev.actualSecondsStudied ? curr : prev
        )
      : null;

  return (
    <div className="pb-24 pt-3 px-4 max-w-lg mx-auto space-y-4 animate-fadeIn">
      {/* Subsection Tab Bar */}
      <div className="flex overflow-x-auto no-scrollbar p-1 bg-cozy-parchment/70 dark:bg-darkSurface-card rounded-2xl border border-cozy-gold/30 space-x-1">
        {[
          { id: 'daily' as const, label: 'Daily Overview' },
          { id: 'study' as const, label: 'Study Analytics' },
          { id: 'habits' as const, label: 'Habit Analytics' },
          { id: 'hydration' as const, label: 'Hydration' },
          { id: 'report' as const, label: '120-Day Report' },
        ].map((tab) => {
          const isActive = subSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                sounds.playClick();
                haptic.light();
                setSubSection(tab.id);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-serif font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-cozy-forest text-white shadow-sm'
                  : 'text-cozy-brown dark:text-darkSurface-textMuted hover:text-cozy-forest'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. DAILY OVERVIEW */}
      {subSection === 'daily' && (
        <div className="space-y-4">
          {/* Performance Pie Chart Card */}
          <div className="bg-cozy-parchment/70 dark:bg-darkSurface-card border border-cozy-gold/30 rounded-3xl p-5 shadow-cozy">
            <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory mb-1">
              Today's Performance Breakdown
            </h3>
            <p className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted mb-4">
              Calculated from your activities today
            </p>

            <div className="flex items-center justify-around">
              {/* SVG Pie Chart */}
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
                  {/* Background */}
                  <circle cx="50" cy="50" r="40" fill="transparent" stroke="#E7DDCA" strokeWidth="20" />
                  {/* Completed slice (Sage Green) */}
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="transparent"
                    stroke="#78927A"
                    strokeWidth="20"
                    strokeDasharray={`${(completedPct / 100) * 251.2} 251.2`}
                  />
                  {/* Partial slice (Antique Gold) */}
                  {partialPct > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke="#B68B58"
                      strokeWidth="20"
                      strokeDasharray={`${(partialPct / 100) * 251.2} 251.2`}
                      strokeDashoffset={`-${(completedPct / 100) * 251.2}`}
                    />
                  )}
                  {/* Missed slice (Dusty Brown / Rose) */}
                  {missedPct > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke="#C4A482"
                      strokeWidth="20"
                      strokeDasharray={`${(missedPct / 100) * 251.2} 251.2`}
                      strokeDashoffset={`-${((completedPct + partialPct) / 100) * 251.2}`}
                    />
                  )}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-serif font-bold text-lg text-cozy-forest dark:text-cozy-ivory">
                    {completedPct}%
                  </span>
                  <span className="text-[9px] uppercase tracking-wider text-cozy-brown dark:text-darkSurface-textMuted">
                    Done
                  </span>
                </div>
              </div>

              {/* Legend with exact percentages */}
              <div className="space-y-2 text-xs font-medium">
                <div className="flex items-center space-x-2">
                  <span className="w-3 h-3 rounded-full bg-cozy-sage" />
                  <span className="text-cozy-forestDark dark:text-cozy-ivory">
                    ● Completed: <strong>{completedPct}%</strong>
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="w-3 h-3 rounded-full bg-cozy-gold" />
                  <span className="text-cozy-forestDark dark:text-cozy-ivory">
                    ● Partial: <strong>{partialPct}%</strong>
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="w-3 h-3 rounded-full bg-[#C4A482]" />
                  <span className="text-cozy-forestDark dark:text-cozy-ivory">
                    ● Missed: <strong>{missedPct}%</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-cozy-ivory dark:bg-darkSurface-card p-4 rounded-2xl border border-cozy-gold/30">
              <div className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">Study Time Today</div>
              <div className="font-serif font-bold text-xl text-cozy-forest dark:text-cozy-ivory mt-1">
                {Math.floor(totalStudyMinutes / 60)}h {totalStudyMinutes % 60}m
              </div>
              <div className="text-[10px] text-cozy-sageDark dark:text-cozy-sage font-medium mt-0.5">
                Target: {Math.floor(totalStudyTargetMinutes / 60)}h {totalStudyTargetMinutes % 60}m
              </div>
            </div>

            <div className="bg-cozy-ivory dark:bg-darkSurface-card p-4 rounded-2xl border border-cozy-gold/30">
              <div className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">Water Logged</div>
              <div className="font-serif font-bold text-xl text-cozy-waterDark dark:text-cozy-waterLight mt-1">
                {totalWaterMl.toLocaleString()} ml
              </div>
              <div className="text-[10px] text-cozy-waterDark dark:text-cozy-waterLight font-medium mt-0.5">
                {completedHydration} / {hydration.length} glasses
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. STUDY ANALYTICS */}
      {subSection === 'study' && (
        <div className="space-y-4">
          <div className="bg-cozy-parchment/70 dark:bg-darkSurface-card border border-cozy-gold/30 rounded-3xl p-5 shadow-cozy">
            <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory mb-1">
              Subject-Wise Study Duration
            </h3>
            <p className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted mb-4">
              Total daily target: {totalStudyTargetMinutes} minutes ({(totalStudyTargetMinutes / 60).toFixed(1)}h)
            </p>

            <div className="space-y-3.5">
              {subjects.map((sub) => {
                const mins = Math.round(sub.actualSecondsStudied / 60);
                const pct =
                  sub.targetMinutes > 0
                    ? Math.min(100, Math.round((mins / sub.targetMinutes) * 100))
                    : 0;

                return (
                  <div key={sub.id} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-cozy-forestDark dark:text-cozy-ivory">
                      <span>{sub.name}</span>
                      <span>
                        {mins}m / {sub.targetMinutes}m ({pct}%)
                      </span>
                    </div>

                    <div className="w-full bg-cozy-parchmentDark/50 dark:bg-darkSurface-border h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          sub.isCompleted ? 'bg-cozy-sage' : 'bg-cozy-gold'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-cozy-gold/20 flex items-center justify-between text-xs">
              <span className="text-cozy-brown dark:text-darkSurface-textMuted">Top Studied Subject Today:</span>
              <span className="font-bold text-cozy-forest dark:text-cozy-ivory font-serif">
                {mostConsistentSubject && mostConsistentSubject.actualSecondsStudied > 0
                  ? mostConsistentSubject.name
                  : 'No study logged yet today'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 3. HABIT ANALYTICS */}
      {subSection === 'habits' && (
        <div className="space-y-4">
          {/* 7-Day Weekly Consistency Chart */}
          <div className="bg-cozy-parchment/70 dark:bg-darkSurface-card border border-cozy-gold/30 rounded-3xl p-5 shadow-cozy">
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory">
                7-Day Habit Consistency
              </h3>
              <span className="text-xs font-serif font-bold text-cozy-forestDark dark:text-cozy-softGold">
                {isLoadingLogs ? 'Syncing...' : `${weeklyConsistencyPct}% Avg`}
              </span>
            </div>
            <p className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted mb-4">
              Daily completion rate over the past 7 days (IST)
            </p>

            <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
              {weeklyHabitTrend.map((day) => (
                <div key={day.dateStr} className="flex flex-col items-center h-full justify-end gap-1">
                  <span className="text-[9px] font-semibold text-cozy-brown dark:text-darkSurface-textMuted">
                    {day.pct}%
                  </span>
                  <div className="w-full max-w-[26px] h-16 bg-cozy-parchmentDark/40 dark:bg-darkSurface-border/50 rounded-lg overflow-hidden flex items-end">
                    <div
                      className={`w-full rounded-lg transition-all duration-500 ${
                        day.pct >= 80
                          ? 'bg-cozy-forest'
                          : day.pct > 0
                          ? 'bg-amber-500'
                          : 'bg-transparent'
                      }`}
                      style={{ height: `${Math.max(day.pct > 0 ? 10 : 0, day.pct)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[9px] truncate max-w-full ${
                      day.isToday
                        ? 'font-bold text-cozy-forest dark:text-cozy-softGold'
                        : 'text-cozy-brown dark:text-darkSurface-textMuted'
                    }`}
                  >
                    {day.isToday ? 'Today' : day.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-cozy-parchment/70 dark:bg-darkSurface-card border border-cozy-gold/30 rounded-3xl p-5 shadow-cozy">
            <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory mb-1">
              Habit Consistency Overview
            </h3>
            <p className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted mb-4">
              Consistency across your personal habits
            </p>

            <div className="space-y-2.5">
              {habits.length === 0 ? (
                <p className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">
                  No habits added yet. Add a habit from Home to start tracking streaks.
                </p>
              ) : (
                habits.map((habit) => (
                  <div
                    key={habit.id}
                    className="p-3 rounded-2xl bg-cozy-ivory dark:bg-darkSurface-bg border border-cozy-gold/25 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-serif font-bold text-cozy-forestDark dark:text-cozy-ivory">
                        {habit.name}
                      </div>
                      <div className="text-[10px] text-cozy-brown dark:text-darkSurface-textMuted capitalize">
                        {habit.category} • {habit.targetValue || habit.frequency}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        {habit.streak}d streak
                      </span>
                      <div className="text-[10px] text-cozy-sageDark dark:text-cozy-sage">
                        {habit.isCompleted ? 'Done Today ✓' : 'Pending'}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. HYDRATION ANALYTICS */}
      {subSection === 'hydration' && (
        <div className="space-y-4">
          <div className="bg-cozy-parchment/70 dark:bg-darkSurface-card border border-cozy-gold/30 rounded-3xl p-5 shadow-cozy">
            <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory mb-1">
              Hydration Rhythm & Intake
            </h3>
            <p className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted mb-4">
              Tracking {hydration.length} glasses ({totalWaterTargetMl.toLocaleString()} ml daily target)
            </p>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="p-3 bg-cozy-ivory dark:bg-darkSurface-bg rounded-2xl border border-cozy-gold/20 text-center">
                <div className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">Today's Intake</div>
                <div className="font-serif font-bold text-xl text-cozy-waterDark dark:text-cozy-waterLight mt-0.5">
                  {totalWaterMl.toLocaleString()} ml
                </div>
              </div>
              <div className="p-3 bg-cozy-ivory dark:bg-darkSurface-bg rounded-2xl border border-cozy-gold/20 text-center">
                <div className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">Target Adherence</div>
                <div className="font-serif font-bold text-xl text-cozy-forest dark:text-cozy-ivory mt-0.5">
                  {hydration.length > 0 ? Math.round((completedHydration / hydration.length) * 100) : 0}%
                </div>
              </div>
            </div>

            <div className="text-xs text-cozy-brown dark:text-darkSurface-textMuted space-y-1">
              <div>
                • Glasses completed today: <strong>{completedHydration} of {hydration.length}</strong>
              </div>
              <div>
                • Remaining to reach daily goal: <strong>{Math.max(0, totalWaterTargetMl - totalWaterMl).toLocaleString()} ml</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. THE 120-DAY GROWTH REPORT */}
      {subSection === 'report' && (
        <div className="space-y-4">
          <div className="bg-gradient-to-br from-cozy-parchment via-cozy-ivory to-cozy-parchmentDark/40 dark:from-darkSurface-card dark:to-darkSurface-bg border border-cozy-gold rounded-3xl p-6 shadow-cozy-lg relative">
            <div className="flex items-center justify-between pb-4 border-b border-cozy-gold/30 mb-4">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-cozy-gold">
                  Personal Milestone Report
                </span>
                <h3 className="font-serif font-bold text-xl text-cozy-forest dark:text-cozy-ivory">
                  Your Transformation Story
                </h3>
                <p className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">
                  {challenge.durationDays}-Day Commitment • Prepared for {user.name}
                </p>
              </div>
              <Award size={28} className="text-cozy-gold" />
            </div>

            {/* Core Metrics Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              <div className="p-3 rounded-2xl bg-white/70 dark:bg-darkSurface-bg border border-cozy-gold/20 text-center">
                <div className="text-[10px] text-cozy-brown dark:text-darkSurface-textMuted">Journey Day</div>
                <div className="font-serif font-bold text-xl text-cozy-forest dark:text-cozy-ivory">
                  {challenge.currentDay}/{challenge.durationDays}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/70 dark:bg-darkSurface-bg border border-cozy-gold/20 text-center">
                <div className="text-[10px] text-cozy-brown dark:text-darkSurface-textMuted">7-Day Habit Avg</div>
                <div className="font-serif font-bold text-xl text-amber-600 dark:text-amber-400">
                  {weeklyConsistencyPct}%
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/70 dark:bg-darkSurface-bg border border-cozy-gold/20 text-center">
                <div className="text-[10px] text-cozy-brown dark:text-darkSurface-textMuted">Habit Days Logged</div>
                <div className="font-serif font-bold text-xl text-cozy-forest dark:text-cozy-ivory">
                  {activeHabitDaysCount}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/70 dark:bg-darkSurface-bg border border-cozy-gold/20 text-center">
                <div className="text-[10px] text-cozy-brown dark:text-darkSurface-textMuted">Total Claimed XP</div>
                <div className="font-serif font-bold text-xl text-cozy-gold">
                  {lifetimeXp.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Narrative Analysis (Data-backed without false claims) */}
            <div className="p-4 rounded-2xl bg-cozy-sage/15 dark:bg-cozy-sage/20 border border-cozy-sage/40 mb-4">
              <h4 className="font-serif font-bold text-xs text-cozy-forestDark dark:text-cozy-ivory mb-1 flex items-center gap-1.5">
                <Sparkles size={13} className="text-cozy-gold" /> Key Measurable Transformation
              </h4>
              <p className="text-xs font-serif italic text-cozy-forest dark:text-darkSurface-text leading-relaxed">
                {activeHabitDaysCount > 0 || totalStudyMinutes > 0 || completedHydration > 0
                  ? `You are on Day ${challenge.currentDay} of ${challenge.durationDays} (${streak}-day current streak, ${lifetimeXp.toLocaleString()} claimed XP). Over the past 7 days, your habit consistency is ${weeklyConsistencyPct}%, with ${completedPct}% of today's tasks completed (${Math.floor(totalStudyMinutes / 60)}h ${totalStudyMinutes % 60}m studied and ${totalWaterMl.toLocaleString()} ml water logged).`
                  : `You are on Day ${challenge.currentDay} of your ${challenge.durationDays}-day commitment. Complete your first habit, study block, or water glass today to start building your measurable discipline history.`}
              </p>
            </div>

            {/* Printable / Share Button */}
            <div className="flex justify-end space-x-2 pt-2 border-t border-cozy-gold/20">
              <button
                type="button"
                onClick={() => window.print()}
                className="bg-cozy-forest hover:bg-cozy-forestDark text-white text-xs font-serif font-semibold px-4 py-2 rounded-xl shadow-sm flex items-center gap-1.5"
              >
                <Download size={13} /> Print / Export Journey Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
