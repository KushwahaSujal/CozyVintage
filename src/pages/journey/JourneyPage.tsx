import React, { useState, useEffect, useMemo } from 'react';
import {
  Trophy,
  Gift,
  Calendar,
  Flame,
  CheckCircle,
  Clock,
  Sparkles,
  Plus,
  ShieldAlert,
  ChevronRight,
  ArrowLeft,
  Trash2,
} from 'lucide-react';
import { sounds } from '../../services/audio/soundEffects';
import { haptic } from '../../services/haptic/hapticFeedback';
import { fireCelebrationConfetti, fireGoldenSparkles } from '../../utils/confetti';
import { RANKS } from '../../services/database/db';
import { getHabitLogsInRange } from '../../services/supabase/habitService';
import { notificationService } from '../../services/notification/notificationService';
import {
  addDaysToDateString,
  formatHHMM12Hour,
  formatShortDate,
  getTodayISTDate,
  isHabitScheduledOnDate,
} from '../../utils/dateUtils';
import type {
  ChallengeCommitment,
  RewardVaultItem,
  RankInfo,
  HabitItem,
  CalendarEvent,
} from '../../types';

interface JourneyPageProps {
  userId?: string;
  challenge: ChallengeCommitment;
  rewards: RewardVaultItem[];
  habits?: HabitItem[];
  lifetimeXp: number;
  currentStreak: number;
  currentRank: RankInfo;
  onClaimReward: (id: string) => void;
  onAddCustomReward?: (reward: RewardVaultItem) => void;
  onBack?: () => void;
}

export const JourneyPage: React.FC<JourneyPageProps> = ({
  userId,
  challenge,
  rewards,
  habits = [],
  lifetimeXp,
  currentStreak,
  currentRank,
  onClaimReward,
  onAddCustomReward,
  onBack,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'rewards' | 'ranks' | 'calendar'>('rewards');
  const [showAddRewardModal, setShowAddRewardModal] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>('');
  const [newSubtitle, setNewSubtitle] = useState<string>('');
  const [newStreakReq, setNewStreakReq] = useState<number>(15);
  const [logsByDate, setLogsByDate] = useState<Record<string, string[]>>({});
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(false);
  const [selectedDay, setSelectedDay] = useState<number>(challenge.currentDay);
  const [selectedPhase, setSelectedPhase] = useState<number>(() =>
    Math.floor(Math.max(0, challenge.currentDay - 1) / 30)
  );
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(() =>
    notificationService.getCalendarEvents(userId)
  );
  const [newEventTitle, setNewEventTitle] = useState<string>('');
  const [newEventTime, setNewEventTime] = useState<string>('09:00');

  useEffect(() => {
    setCalendarEvents(notificationService.getCalendarEvents(userId));
  }, [userId]);

  const handleAddCalendarEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventTitle.trim() || !selectedDayInfo || !userId) return;
    sounds.playClick();
    haptic.light();
    const ev: CalendarEvent = {
      id: `ev_${Date.now()}`,
      userId,
      dateStr: selectedDayInfo.dateStr,
      title: newEventTitle.trim(),
      time: newEventTime || '09:00',
      createdAt: new Date().toISOString(),
    };
    const next = [...calendarEvents, ev];
    setCalendarEvents(next);
    notificationService.saveCalendarEvents(userId, next);
    setNewEventTitle('');
  };

  const handleDeleteCalendarEvent = (eventId: string) => {
    if (!userId) return;
    sounds.playClick();
    const next = calendarEvents.filter((ev) => ev.id !== eventId);
    setCalendarEvents(next);
    notificationService.saveCalendarEvents(userId, next);
  };

  const todayDate = getTodayISTDate();
  const totalPhases = Math.max(1, Math.ceil(challenge.durationDays / 30));

  useEffect(() => {
    setSelectedDay(challenge.currentDay);
    setSelectedPhase(Math.floor(Math.max(0, challenge.currentDay - 1) / 30));
  }, [challenge.currentDay, challenge.durationDays]);

  useEffect(() => {
    if (activeSubTab !== 'calendar') return;

    let cancelled = false;
    setIsLoadingLogs(true);

    getHabitLogsInRange(challenge.startDate, todayDate)
      .then((result) => {
        if (!cancelled) {
          setLogsByDate(result);
        }
      })
      .catch((err) => {
        console.warn('Could not load historical habit logs for calendar:', err);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingLogs(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeSubTab, challenge.startDate, todayDate]);

  const calendarDays = useMemo(() => {
    return Array.from({ length: challenge.durationDays }, (_, idx) => {
      const dayNum = idx + 1;
      const dateStr = addDaysToDateString(challenge.startDate, idx);
      const isToday = dayNum === challenge.currentDay;
      const isPast = dayNum < challenge.currentDay;

      const scheduledHabits = habits.filter((h) => isHabitScheduledOnDate(h, dateStr));
      const completedIds = isToday
        ? habits.filter((h) => h.isCompleted).map((h) => h.id)
        : logsByDate[dateStr] ?? [];

      const completedCount = completedIds.length;
      const scheduledCount = scheduledHabits.length;

      let status: 'completed' | 'partial' | 'missed' | 'today_pending' | 'upcoming' = 'upcoming';
      if (isToday) {
        if (completedCount > 0 && (scheduledCount === 0 || completedCount >= scheduledCount)) {
          status = 'completed';
        } else if (completedCount > 0) {
          status = 'partial';
        } else {
          status = 'today_pending';
        }
      } else if (isPast) {
        if (completedCount > 0 && (scheduledCount === 0 || completedCount >= scheduledCount)) {
          status = 'completed';
        } else if (completedCount > 0) {
          status = 'partial';
        } else {
          status = 'missed';
        }
      }

      return {
        dayNum,
        dateStr,
        shortDate: formatShortDate(dateStr),
        isToday,
        isPast,
        status,
        completedIds,
        completedCount,
        scheduledCount,
      };
    });
  }, [challenge.durationDays, challenge.startDate, challenge.currentDay, habits, logsByDate]);

  const visibleDays = useMemo(() => {
    if (selectedPhase === -1) return calendarDays;
    const startIdx = selectedPhase * 30;
    return calendarDays.slice(startIdx, startIdx + 30);
  }, [calendarDays, selectedPhase]);

  const selectedDayInfo =
    calendarDays.find((d) => d.dayNum === selectedDay) ?? calendarDays[0];

  const handleClaim = (reward: RewardVaultItem) => {
    sounds.playFanfare();
    haptic.celebrate();
    fireCelebrationConfetti();
    onClaimReward(reward.id);
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const item: RewardVaultItem = {
      id: `rew_custom_${Date.now()}`,
      title: newTitle.trim(),
      subtitle: newSubtitle.trim() || 'Custom personal discipline treat',
      streakRequirement: newStreakReq,
      icon: '🎁',
      status: currentStreak >= newStreakReq ? 'unlocked' : 'locked',
      category: 'treat',
      isCustom: true,
    };

    if (onAddCustomReward) onAddCustomReward(item);
    setNewTitle('');
    setNewSubtitle('');
    setShowAddRewardModal(false);
    sounds.playFanfare();
  };

  const progressPercent = Math.min(
    100,
    Math.round((challenge.currentDay / challenge.durationDays) * 100)
  );

  return (
    <div className="pb-24 pt-3 px-4 max-w-lg mx-auto space-y-4 animate-fadeIn">
      {/* 1. Header & Challenge Banner */}
      <div className="bg-gradient-to-br from-cozy-forest to-cozy-forestDark text-cozy-ivory rounded-3xl p-5 shadow-cozy-lg relative overflow-hidden">
        {/* Background Decorative Rings */}
        <div className="absolute -right-8 -bottom-8 w-36 h-36 border-4 border-white/10 rounded-full pointer-events-none" />
        <div className="absolute -right-2 -bottom-2 w-24 h-24 border-2 border-cozy-gold/20 rounded-full pointer-events-none" />

        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <span className="text-xl">⚔️</span>
            <div>
              <div className="text-xs uppercase tracking-wider text-cozy-sageLight font-bold">
                Active Commitment
              </div>
              <h2 className="font-serif font-bold text-xl text-white">
                {challenge.title}
              </h2>
            </div>
          </div>

          <div className="text-right">
            <div className="font-serif font-bold text-lg text-cozy-softGold">
              Day {challenge.currentDay}{' '}
              <span className="text-xs font-sans font-normal opacity-80">
                / {challenge.durationDays}
              </span>
            </div>
            <div className="text-[10px] text-cozy-sageLight font-semibold">
              {Math.max(0, challenge.durationDays - challenge.currentDay)} days remaining
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-white/20 h-2 rounded-full overflow-hidden mb-3">
          <div
            className="bg-cozy-softGold h-full rounded-full transition-all duration-700"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-cozy-ivory/80 pt-1 border-t border-white/15">
          <span>Started on {challenge.startDate}</span>
          <span className="font-semibold text-cozy-softGold">
            {progressPercent}% Journey Complete
          </span>
        </div>
      </div>

      {/* 2. Sub-Navigation Tabs */}
      <div className="flex p-1 bg-cozy-parchment/60 dark:bg-darkSurface-card rounded-2xl border border-cozy-gold/30">
        {[
          { id: 'rewards' as const, label: 'Reward Vault', icon: Gift },
          { id: 'ranks' as const, label: 'Ranks & Perks', icon: Trophy },
          { id: 'calendar' as const, label: 'Calendar', icon: Calendar },
        ].map((tab) => {
          const isActive = activeSubTab === tab.id;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                sounds.playClick();
                haptic.light();
                setActiveSubTab(tab.id);
              }}
              className={`flex-1 py-2 rounded-xl text-xs font-serif font-semibold flex items-center justify-center space-x-1.5 transition-all ${
                isActive
                  ? 'bg-cozy-forest text-white shadow-sm'
                  : 'text-cozy-brown dark:text-darkSurface-textMuted hover:text-cozy-forest'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. SUBTAB: REWARD VAULT */}
      {activeSubTab === 'rewards' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory">
                Real-Life Reward Vault
              </h3>
              <p className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">
                Celebrate your discipline streaks with real guilt-free treats!
              </p>
              <div className="flex flex-wrap gap-2 mt-1.5 text-[10px] font-semibold">
                <span className="px-2 py-0.5 rounded-full bg-cozy-sage/20 text-cozy-forestDark dark:text-cozy-ivory">
                  {rewards.filter((r) => r.status === 'claimed').length} Claimed
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200">
                  {
                    rewards.filter(
                      (r) =>
                        r.status !== 'claimed' &&
                        (currentStreak >= r.streakRequirement || r.status === 'unlocked')
                    ).length
                  }{' '}
                  Unlocked
                </span>
                <span className="px-2 py-0.5 rounded-full bg-cozy-parchmentDark/50 dark:bg-darkSurface-border text-cozy-brown dark:text-darkSurface-textMuted">
                  {rewards.length} Total
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setShowAddRewardModal(true);
              }}
              className="text-xs font-serif font-semibold bg-cozy-gold hover:bg-cozy-goldLight text-white px-3 py-1.5 rounded-xl shadow-sm flex items-center gap-1"
            >
              <Plus size={13} /> Custom Treat
            </button>
          </div>

          {/* Current streak banner dialogue */}
          <div className="bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 rounded-2xl p-3 flex items-center gap-3">
            <span className="text-2xl">🔥</span>
            <div>
              <div className="font-serif font-bold text-xs text-amber-900 dark:text-amber-200">
                {currentStreak >= 7
                  ? 'Boss! Seven days without giving up? Aap toh kamaal kar rahe ho! Aaj biryani banti hai! 🍗'
                  : `Current Streak: ${currentStreak} Days. Keep pushing to unlock the next feast!`}
              </div>
              <div className="text-[10px] text-amber-800/80 dark:text-amber-300/80">
                Discipline should never feel like self-punishment. Reward yourself when earned.
              </div>
            </div>
          </div>

          {/* Rewards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {rewards.map((rew) => {
              const isUnlocked = currentStreak >= rew.streakRequirement || rew.status === 'unlocked' || rew.status === 'claimed';
              const isClaimed = rew.status === 'claimed';

              return (
                <div
                  key={rew.id}
                  className={`p-4 rounded-2xl border transition-all ${
                    isClaimed
                      ? 'bg-cozy-sage/15 dark:bg-cozy-sage/20 border-cozy-sage'
                      : isUnlocked
                      ? 'bg-gradient-to-br from-amber-50/80 to-cozy-parchment/90 dark:from-darkSurface-card dark:to-darkSurface-bg border-cozy-gold shadow-cozy ring-1 ring-cozy-gold/40'
                      : 'bg-cozy-ivory/60 dark:bg-darkSurface-bg/50 border-cozy-parchmentDark/40 dark:border-darkSurface-border opacity-70'
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <span className="text-3xl p-1 bg-white/70 dark:bg-darkSurface-card rounded-xl border border-cozy-gold/20 shadow-sm">
                      {rew.icon}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isClaimed
                          ? 'bg-cozy-sage text-white'
                          : isUnlocked
                          ? 'bg-amber-600 text-white animate-pulse'
                          : 'bg-gray-200 dark:bg-darkSurface-border text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {isClaimed ? 'Claimed ✓' : isUnlocked ? 'Unlocked!' : `Requires ${rew.streakRequirement}d Streak`}
                    </span>
                  </div>

                  <h4 className="font-serif font-bold text-sm text-cozy-forestDark dark:text-cozy-ivory">
                    {rew.title}
                  </h4>
                  <p className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted mt-0.5 leading-snug">
                    {rew.subtitle}
                  </p>

                  <div className="mt-3 pt-2 border-t border-cozy-gold/20 flex items-center justify-between">
                    <span className="text-[10px] text-cozy-brown dark:text-darkSurface-textMuted font-medium">
                      {isClaimed ? 'Enjoy your treat!' : `Streak: ${currentStreak}/${rew.streakRequirement}d`}
                    </span>

                    {isUnlocked && !isClaimed && (
                      <button
                        type="button"
                        onClick={() => handleClaim(rew)}
                        className="bg-cozy-forest hover:bg-cozy-forestDark text-white text-[11px] font-serif font-bold px-3 py-1 rounded-xl shadow-sm transition-transform active:scale-95"
                      >
                        Claim Reward
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. SUBTAB: RANKS & PERKS */}
      {activeSubTab === 'ranks' && (
        <div className="space-y-4">
          <div>
            <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory">
              Rank Ladder & Progression
            </h3>
            <p className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">
              Climb from Novice to Grandmaster as you earn XP through daily discipline.
            </p>
          </div>

          {/* Current Rank Banner */}
          {(() => {
            const currentIdx = RANKS.findIndex((r) => r.tier === currentRank.tier);
            const nextRank = currentIdx >= 0 && currentIdx < RANKS.length - 1 ? RANKS[currentIdx + 1] : null;
            const span = nextRank ? Math.max(1, nextRank.minXp - currentRank.minXp) : 1;
            const rankPct = nextRank
              ? Math.min(100, Math.max(0, Math.round(((lifetimeXp - currentRank.minXp) / span) * 100)))
              : 100;

            return (
              <div className="bg-gradient-to-r from-cozy-parchment to-cozy-parchmentDark dark:from-darkSurface-card dark:to-darkSurface-bg p-4 rounded-2xl border border-cozy-gold shadow-cozy space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <span className="text-4xl">{currentRank.badge}</span>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-cozy-gold tracking-wider">
                        Current Tier
                      </div>
                      <div className="font-serif font-bold text-lg text-cozy-forest dark:text-cozy-ivory">
                        {currentRank.tier} Scholar
                      </div>
                      <div className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">
                        {lifetimeXp.toLocaleString()} Lifetime Claimed XP
                      </div>
                    </div>
                  </div>

                  <div className="text-right max-w-[140px]">
                    <span className="text-xs font-serif italic text-cozy-forestDark dark:text-cozy-sageLight font-semibold">
                      "{currentRank.quote}"
                    </span>
                  </div>
                </div>

                {/* Next Rank Progress */}
                <div className="pt-2 border-t border-cozy-gold/25">
                  {nextRank ? (
                    <>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-semibold text-cozy-forestDark dark:text-cozy-ivory">
                          Next: {nextRank.badge} {nextRank.tier}
                        </span>
                        <span className="text-cozy-brown dark:text-darkSurface-textMuted">
                          {Math.max(0, nextRank.minXp - lifetimeXp).toLocaleString()} XP to go ({rankPct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-white/60 dark:bg-darkSurface-bg rounded-full overflow-hidden">
                        <div
                          className="h-full bg-cozy-gold rounded-full transition-all duration-500"
                          style={{ width: `${rankPct}%` }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="text-[11px] font-semibold text-cozy-gold text-center">
                      Maximum Tier Achieved — Grandmaster!
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Ranks Ladder List */}
          <div className="space-y-2.5">
            {RANKS.map((rk, idx) => {
              const isCurrent = rk.tier === currentRank.tier;
              const isPassed = lifetimeXp >= rk.minXp;

              return (
                <div
                  key={rk.tier}
                  className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between ${
                    isCurrent
                      ? 'bg-cozy-gold/15 dark:bg-cozy-gold/20 border-cozy-gold ring-2 ring-cozy-gold/50 shadow-cozy'
                      : isPassed
                      ? 'bg-cozy-parchment/60 dark:bg-darkSurface-card/60 border-cozy-sage/40'
                      : 'bg-cozy-ivory/40 dark:bg-darkSurface-bg/40 border-cozy-parchmentDark/30 opacity-65'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <span className="text-2xl">{rk.badge}</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-serif font-bold text-sm text-cozy-forestDark dark:text-cozy-ivory">
                          {rk.tier}
                        </span>
                        {isCurrent && (
                          <span className="text-[9px] bg-cozy-gold text-white px-2 py-0.2 rounded-full font-bold">
                            Current Tier
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted">
                        {rk.perk}
                      </div>
                    </div>
                  </div>

                  <div className="text-right text-xs font-serif font-bold text-cozy-forest dark:text-cozy-ivory">
                    {rk.minXp.toLocaleString()} XP
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. SUBTAB: CHALLENGE CALENDAR */}
      {activeSubTab === 'calendar' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory">
                Challenge Calendar
              </h3>
              <p className="text-xs text-cozy-brown dark:text-darkSurface-textMuted">
                Visualizing every day of your {challenge.durationDays}-day commitment.
              </p>
            </div>
            {isLoadingLogs && (
              <span className="text-[10px] text-cozy-brown dark:text-darkSurface-textMuted animate-pulse">
                Syncing logs...
              </span>
            )}
          </div>

          <div className="bg-cozy-parchment/70 dark:bg-darkSurface-card border border-cozy-gold/30 rounded-3xl p-4 sm:p-5 shadow-cozy space-y-4">
            {/* Phase / Range Selector for full 120-day navigation */}
            {challenge.durationDays > 30 && (
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: totalPhases }, (_, phaseIdx) => {
                  const startDay = phaseIdx * 30 + 1;
                  const endDay = Math.min(challenge.durationDays, (phaseIdx + 1) * 30);
                  const isActive = selectedPhase === phaseIdx;
                  return (
                    <button
                      key={phaseIdx}
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        setSelectedPhase(phaseIdx);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-serif font-semibold transition-all ${
                        isActive
                          ? 'bg-cozy-forest text-white shadow-sm'
                          : 'bg-cozy-ivory/70 dark:bg-darkSurface-bg/60 text-cozy-brown dark:text-darkSurface-textMuted hover:text-cozy-forest'
                      }`}
                    >
                      Days {startDay}–{endDay}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setSelectedPhase(-1);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-serif font-semibold transition-all ${
                    selectedPhase === -1
                      ? 'bg-cozy-forest text-white shadow-sm'
                      : 'bg-cozy-ivory/70 dark:bg-darkSurface-bg/60 text-cozy-brown dark:text-darkSurface-textMuted hover:text-cozy-forest'
                  }`}
                >
                  All ({challenge.durationDays})
                </button>
              </div>
            )}

            {/* Legend */}
            <div className="flex flex-wrap items-center justify-around gap-2 text-[10px] font-semibold text-cozy-brown dark:text-darkSurface-textMuted pb-3 border-b border-cozy-gold/20">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-cozy-forest" /> Completed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-amber-500" /> Partial
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-rose-200 dark:bg-rose-900/60 border border-rose-400/60" /> Missed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-cozy-parchmentDark/70 dark:bg-darkSurface-border" /> Upcoming
              </span>
            </div>

            {/* Matrix of Days */}
            <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
              {visibleDays.map((day) => {
                const isSelected = selectedDay === day.dayNum;
                const hasEvents = calendarEvents.some((ev) => ev.dateStr === day.dateStr);

                const statusClass =
                  day.status === 'completed'
                    ? 'bg-cozy-forest border-cozy-forest text-white'
                    : day.status === 'partial'
                    ? 'bg-amber-500 border-amber-600 text-white'
                    : day.status === 'missed'
                    ? 'bg-rose-100/70 dark:bg-rose-950/30 border-rose-300/60 dark:border-rose-800/50 text-rose-700 dark:text-rose-300'
                    : day.status === 'today_pending'
                    ? 'bg-cozy-gold/25 border-cozy-gold text-cozy-forestDark dark:text-cozy-ivory'
                    : 'bg-cozy-ivory/50 dark:bg-darkSurface-bg/50 border-cozy-parchmentDark/30 text-cozy-brown/60 dark:text-darkSurface-textMuted/60';

                return (
                  <button
                    key={day.dayNum}
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      setSelectedDay(day.dayNum);
                    }}
                    className={`relative h-13 py-1.5 rounded-xl flex flex-col items-center justify-center border text-xs font-medium transition-all ${statusClass} ${
                      day.isToday ? 'ring-2 ring-cozy-gold font-bold shadow-sm' : ''
                    } ${isSelected ? 'ring-2 ring-cozy-forestDark dark:ring-cozy-ivory scale-[1.03]' : ''}`}
                  >
                    {hasEvents && (
                      <span
                        title="Has scheduled event"
                        className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-sky-400 ring-1 ring-white"
                      />
                    )}
                    <span className="text-[11px] leading-tight">D{day.dayNum}</span>
                    <span className="text-[9px] opacity-85 leading-tight">{day.shortDate}</span>
                    <span className="text-[9px] leading-tight mt-0.5">
                      {day.status === 'completed'
                        ? '✓'
                        : day.status === 'partial'
                        ? `${day.completedCount}/${day.scheduledCount || '?'}`
                        : day.isToday
                        ? 'Today'
                        : day.status === 'missed'
                        ? '✕'
                        : '—'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected Day Detail Card + Event Scheduler */}
            {selectedDayInfo && (
              <div className="mt-2 pt-3 border-t border-cozy-gold/20 space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <div className="font-serif font-bold text-cozy-forestDark dark:text-cozy-ivory">
                      Day {selectedDayInfo.dayNum} • {selectedDayInfo.shortDate} ({selectedDayInfo.dateStr})
                      {selectedDayInfo.isToday && (
                        <span className="ml-2 text-[10px] bg-cozy-gold text-white px-2 py-0.5 rounded-full">
                          Today
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted mt-0.5">
                      {selectedDayInfo.status === 'upcoming'
                        ? 'Scheduled ahead — stay consistent!'
                        : selectedDayInfo.scheduledCount > 0
                        ? `${selectedDayInfo.completedCount} of ${selectedDayInfo.scheduledCount} scheduled habit(s) completed.`
                        : `${selectedDayInfo.completedCount} habit(s) completed on this day.`}
                    </div>
                  </div>

                  {selectedDayInfo.completedIds.length > 0 && habits.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {selectedDayInfo.completedIds.map((hid) => {
                        const matched = habits.find((h) => h.id === hid);
                        return (
                          <span
                            key={hid}
                            className="text-[10px] bg-cozy-forest/15 dark:bg-cozy-forest/30 text-cozy-forestDark dark:text-cozy-ivory px-2 py-0.5 rounded-full"
                          >
                            {matched ? matched.name : 'Completed Habit'}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Date-Specific Events & Notification Scheduler */}
                <div className="p-3 rounded-2xl bg-cozy-ivory/80 dark:bg-darkSurface-bg/70 border border-cozy-gold/25 space-y-2">
                  <div className="font-serif font-bold text-[11px] text-cozy-forest dark:text-cozy-softGold">
                    📅 Events & Reminders for {selectedDayInfo.shortDate}
                  </div>

                  {calendarEvents.filter((ev) => ev.dateStr === selectedDayInfo.dateStr).length > 0 && (
                    <div className="space-y-1.5">
                      {calendarEvents
                        .filter((ev) => ev.dateStr === selectedDayInfo.dateStr)
                        .map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-darkSurface-card border border-cozy-gold/20"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-cozy-gold/20 text-cozy-forestDark dark:text-cozy-softGold shrink-0">
                                {formatHHMM12Hour(ev.time)}
                              </span>
                              <span className="text-xs font-medium text-cozy-forestDark dark:text-cozy-ivory truncate">
                                {ev.title}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteCalendarEvent(ev.id)}
                              title="Remove event"
                              className="text-cozy-brown/50 hover:text-red-500 p-1 shrink-0"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                    </div>
                  )}

                  {userId && (
                    <form onSubmit={handleAddCalendarEvent} className="flex flex-wrap gap-1.5 pt-1">
                      <input
                        type="text"
                        required
                        placeholder="Event title (e.g. Mock Test / Call)"
                        value={newEventTitle}
                        onChange={(e) => setNewEventTitle(e.target.value)}
                        className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-xl border border-cozy-gold/30 bg-white dark:bg-darkSurface-card text-[11px]"
                      />
                      <input
                        type="time"
                        required
                        value={newEventTime}
                        onChange={(e) => setNewEventTime(e.target.value)}
                        className="px-2 py-1.5 rounded-xl border border-cozy-gold/30 bg-white dark:bg-darkSurface-card text-[11px]"
                      />
                      <button
                        type="submit"
                        className="bg-cozy-forest hover:bg-cozy-forestDark text-white px-3 py-1.5 rounded-xl text-[11px] font-serif font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={12} /> Add
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Custom Reward Modal */}
      {showAddRewardModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAddCustom}
            className="bg-cozy-ivory dark:bg-darkSurface-card border border-cozy-gold rounded-3xl p-6 max-w-sm w-full shadow-cozy-lg animate-fadeIn"
          >
            <h4 className="font-serif font-bold text-lg text-cozy-forest dark:text-cozy-ivory mb-2">
              Add Personal Wishlist Reward
            </h4>

            <div className="space-y-3 mb-4">
              <div>
                <label className="text-xs font-semibold">Treat / Reward Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Favorite Pizza Feast / Movie Night"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold">Description / Details</label>
                <input
                  type="text"
                  placeholder="e.g. Delicious cheese burst pizza after 15 solid days"
                  value={newSubtitle}
                  onChange={(e) => setNewSubtitle(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold">Streak Days Required</label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={newStreakReq}
                  onChange={(e) => setNewStreakReq(parseInt(e.target.value, 10) || 10)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowAddRewardModal(false)}
                className="px-4 py-2 rounded-xl text-xs text-cozy-brown dark:text-darkSurface-textMuted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-cozy-forest hover:bg-cozy-forestDark text-white px-5 py-2 rounded-xl text-xs font-semibold font-serif shadow-sm"
              >
                Add to Vault
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
