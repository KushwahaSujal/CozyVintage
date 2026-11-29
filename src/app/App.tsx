import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  db,
  DEFAULT_HYDRATION_SCHEDULE,
  DEFAULT_STUDY_SUBJECTS,
  DEFAULT_HABITS,
  DEFAULT_REWARDS,
  DEFAULT_QUOTES,
  RANKS,
} from '../services/database/db';
import { sounds } from '../services/audio/soundEffects';
import { haptic } from '../services/haptic/hapticFeedback';
import { speechService } from '../services/speech/speechService';
import { notificationService, type InAppNotification } from '../services/notification/notificationService';
import { BottomNavigation, type NavigationTab } from '../components/navigation/BottomNavigation';
import { TopBar } from '../components/navigation/TopBar';
import { OnboardingWizard } from '../features/onboarding/OnboardingWizard';
import { HomePage } from '../pages/home/HomePage';
import { JourneyPage } from '../pages/journey/JourneyPage';
import { GrowthPage } from '../pages/growth/GrowthPage';
import { AICompanionPage } from '../pages/ai-companion/AICompanionPage';
import { ProfilePage } from '../pages/profile/ProfilePage';
import { AuthPage } from '../pages/auth/AuthPage';
import {
  cleanOAuthUrlParams,
  extractAuthUser,
  extractOAuthCallbackError,
  getActiveSession,
  signOutUser,
  subscribeToAuthChanges,
  type AuthUserSummary,
} from '../services/supabase/supabaseClient';
import {
  createHabit,
  toggleHabitCompletion,
  archiveHabit,
  getHabits,
  getCurrentUserId,
  syncPendingHabitQueue,
} from '../services/supabase/habitService';
import { resetUserCloudData } from '../services/supabase/resetService';
import { Shield, X, Lock } from 'lucide-react';
import {
  calculateChallengeDay,
  formatHHMM12Hour,
  getNowISTMinutes,
  getTodayISTDate,
  parseTimeToMinutes,
} from '../utils/dateUtils';
import { PERSONAL_QUOTES, getDailyQuotesBatch } from '../utils/quoteUtils';
import {
  CelebrationCard,
  getBuddyPercentageMessage,
  type CelebrationPayload,
} from '../components/common/CelebrationCard';
import { fireCelebrationConfetti, fireGoldenSparkles } from '../utils/confetti';
import type {
  UserProfile,
  ChallengeCommitment,
  HydrationGlass,
  StudySubject,
  HabitItem,
  RewardVaultItem,
  DailyWisdomQuote,
  RankInfo,
  PendingHabitSyncItem,
} from '../types';

export const App: React.FC = () => {
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [currentTab, setCurrentTab] = useState<NavigationTab>('home');
  const [authSession, setAuthSession] = useState<AuthUserSummary | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Core State
  const [user, setUser] = useState<UserProfile | null>(null);
  const [challenge, setChallenge] = useState<ChallengeCommitment | null>(null);
  const [hydration, setHydration] = useState<HydrationGlass[]>(DEFAULT_HYDRATION_SCHEDULE);
  const [subjects, setSubjects] = useState<StudySubject[]>(DEFAULT_STUDY_SUBJECTS);
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [rewards, setRewards] = useState<RewardVaultItem[]>(DEFAULT_REWARDS);
  const [quotes, setQuotes] = useState<DailyWisdomQuote[]>(() =>
    getDailyQuotesBatch(PERSONAL_QUOTES, getTodayISTDate(), 10)
  );
  const [celebration, setCelebration] = useState<CelebrationPayload | null>(null);

  // Gamification & XP State
  const [lifetimeXp, setLifetimeXp] = useState<number>(0);
  const [claimedTodayXp, setClaimedTodayXp] = useState<number>(0);
  const [streak, setStreak] = useState<number>(3);
  const [isLocked, setIsLocked] = useState<boolean>(false);

  // In-app notifications
  const [activeNotifications, setActiveNotifications] = useState<InAppNotification[]>([]);

  // Request identity & mount tracking to prevent stale async loads across account switches
  const isMountedRef = useRef<boolean>(true);
  const loadRequestIdRef = useRef<number>(0);
  const activeUserIdRef = useRef<string | null>(null);

  const clearAccountState = useCallback(() => {
    setUser(null);
    setChallenge(null);
    setHydration(DEFAULT_HYDRATION_SCHEDULE);
    setSubjects(DEFAULT_STUDY_SUBJECTS);
    setHabits([]);
    setRewards(DEFAULT_REWARDS);
    setLifetimeXp(0);
    setClaimedTodayXp(0);
    setStreak(3);
    setIsLocked(false);
    setCurrentTab('home');
    document.documentElement.classList.remove('dark');
    notificationService.setActiveUser(null);
    notificationService.reset();
    setActiveNotifications([]);
    sounds.reset();
    haptic.reset();
    speechService.stop();
  }, []);

  const loadData = useCallback(async (knownUser?: { id: string } | null) => {
    const requestId = ++loadRequestIdRef.current;

    try {
      let activeUser = knownUser ?? null;
      let sessionError: string | null = null;

      if (!knownUser) {
        const sessionResult = await getActiveSession();
        if (!isMountedRef.current || loadRequestIdRef.current !== requestId) return;
        activeUser = sessionResult.user;
        sessionError = sessionResult.error;
      }

      const expectedUserId = activeUser?.id ?? null;
      activeUserIdRef.current = expectedUserId;

      const isStale = () =>
        !isMountedRef.current ||
        loadRequestIdRef.current !== requestId ||
        activeUserIdRef.current !== expectedUserId;

      if (sessionError) {
        setAuthError(sessionError);
      } else if (activeUser && 'email' in activeUser) {
        setAuthSession(extractAuthUser(activeUser as Parameters<typeof extractAuthUser>[0]));
        cleanOAuthUrlParams();
      }

      if (!activeUser) {
        clearAccountState();
        return;
      }

      if (isStale()) return;
      notificationService.setActiveUser(activeUser.id);

      const profile = await db.userById.get(activeUser.id);
      if (isStale()) return;

      if (profile) {
        setUser(profile);
        sounds.setEnabled(profile.soundEnabled);
        if (profile.soundStyle) {
          sounds.setStyle(profile.soundStyle);
        }
        haptic.setEnabled(profile.vibrationEnabled);

        if (profile.theme === 'dark_forest') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }

        if (profile.biometricLockEnabled) {
          setIsLocked(true);
        }

        // Load challenges for the current account
        const userChallenges = await db.challengesByUser
          .where('userId')
          .equals(activeUser.id)
          .toArray();
        if (isStale()) return;

        if (userChallenges.length > 0) {
          const loadedChallenge = userChallenges[0];
          const computedDay = calculateChallengeDay(
            loadedChallenge.startDate,
            loadedChallenge.durationDays
          );
          if (loadedChallenge.currentDay !== computedDay) {
            const updatedChallenge = { ...loadedChallenge, currentDay: computedDay };
            await db.challengesByUser.put(updatedChallenge);
            if (isStale()) return;
            setChallenge(updatedChallenge);
          } else {
            setChallenge(loadedChallenge);
          }
        } else {
          setChallenge(null);
        }

        // Detect new IST calendar day for daily reset of hydration, study, claimedTodayXp & offline habits
        const todayIST = getTodayISTDate();
        const lastActiveKey = `cozy_last_active_date_${activeUser.id}`;
        const lastActiveDate = localStorage.getItem(lastActiveKey);
        const isNewDay = Boolean(lastActiveDate && lastActiveDate !== todayIST);

        // Load account-specific hydration
        const hy = await db.hydrationByUser
          .where('userId')
          .equals(activeUser.id)
          .toArray();
        if (isStale()) return;

        if (hy.length > 0) {
          if (isNewDay) {
            const resetHy = hy.map((g) => ({
              ...g,
              isFilled: false,
              filledAt: undefined,
            }));
            await db.hydrationByUser.bulkPut(resetHy);
            if (isStale()) return;
            setHydration(resetHy);
          } else {
            setHydration(hy);
          }
        } else {
          setHydration(DEFAULT_HYDRATION_SCHEDULE);
        }

        // Load subjects for the current account
        const userSubjects = await db.subjectsByUser
          .where('userId')
          .equals(activeUser.id)
          .toArray();
        if (isStale()) return;

        if (userSubjects.length > 0) {
          if (isNewDay) {
            const resetSubjects = userSubjects.map((s) => ({
              ...s,
              actualSecondsStudied: 0,
              isCompleted: false,
            }));
            await db.subjectsByUser.bulkPut(resetSubjects);
            if (isStale()) return;
            setSubjects(resetSubjects);
          } else {
            setSubjects(userSubjects);
          }
        } else {
          setSubjects(DEFAULT_STUDY_SUBJECTS);
        }

        // Load account-specific habits
        const userId = activeUser.id;
        if (isStale()) return;

        // Sync any pending backup habits for this account before fetching cloud habits
        try {
          await syncPendingHabitQueue(userId, isStale);
        } catch (syncError) {
          console.warn('Pending habit queue sync failed during load:', syncError);
        }
        if (isStale()) return;

        // Re-read local habits after sync so any reconciled cloud IDs are up to date
        const rawRefreshedHabits = await db.habitsByUser
          .where('userId')
          .equals(userId)
          .toArray();
        if (isStale()) return;

        const refreshedAccountHabits = isNewDay
          ? rawRefreshedHabits.map((h) => ({ ...h, isCompleted: false }))
          : rawRefreshedHabits;
        if (isNewDay && refreshedAccountHabits.length > 0) {
          await db.habitsByUser.bulkPut(refreshedAccountHabits);
          if (isStale()) return;
        }

        try {
          // Supabase remains the source of truth
          const cloudHabits = await getHabits();
          if (isStale()) return;

          // Attach account ownership to cached records
          const accountCloudHabits = cloudHabits.map((habit) => ({
            ...habit,
            userId,
          }));

          // Preserve any still-pending local habits not yet present in cloud results
          const remainingPendingItems = await db.pendingHabitSyncByUser
            .where('userId')
            .equals(userId)
            .toArray();
          if (isStale()) return;

          const mergedHabitsById = new Map<string, HabitItem>(
            accountCloudHabits.map((h) => [h.id, h])
          );

          for (const pendingItem of remainingPendingItems) {
            if (mergedHabitsById.has(pendingItem.cloudHabitId)) {
              if (pendingItem.needsCompletionSync) {
                const existingCloud = mergedHabitsById.get(pendingItem.cloudHabitId)!;
                mergedHabitsById.set(pendingItem.cloudHabitId, {
                  ...existingCloud,
                  isCompleted: true,
                });
              }
              continue;
            }

            const localByCloudId = await db.habitsByUser.get([
              userId,
              pendingItem.cloudHabitId,
            ]);
            const localHabit =
              localByCloudId ??
              (await db.habitsByUser.get([userId, pendingItem.backupHabitId]));
            if (isStale()) return;

            if (localHabit && !mergedHabitsById.has(localHabit.id)) {
              mergedHabitsById.set(localHabit.id, {
                ...localHabit,
                userId,
              });
            }
          }

          const dueTimesMap: Record<string, string> = (() => {
            try {
              const raw = localStorage.getItem(`cozy_habit_due_times_v1_${userId}`);
              return raw ? (JSON.parse(raw) as Record<string, string>) : {};
            } catch {
              return {};
            }
          })();

          const mergedHabits = Array.from(mergedHabitsById.values()).map((h) => ({
            ...h,
            dueTime: dueTimesMap[h.id] ?? h.dueTime,
          }));

          await db.habitsByUser.bulkPut(mergedHabits);
          if (isStale()) return;

          setHabits(mergedHabits);
          console.log('Account-specific habits loaded successfully!');
        } catch (error) {
          console.error('Cloud habit loading failed:', error);

          // Only use this account's cached habits
          if (!isStale()) {
            setHabits(refreshedAccountHabits);
          }
        }

        // Load rewards for the current account
        const userRewards = await db.rewardsByUser
          .where('userId')
          .equals(activeUser.id)
          .toArray();
        if (isStale()) return;

        if (userRewards.length > 0) {
          setRewards(userRewards);
        } else {
          setRewards(DEFAULT_REWARDS);
        }

        // Load today's 10 random personal quotes (scoped per user & IST date)
        if (!isStale()) {
          setQuotes(getDailyQuotesBatch(PERSONAL_QUOTES, getTodayISTDate(), 10, userId));
        }

        // Load account-specific XP from localStorage
        const savedLifetime = localStorage.getItem(
          `cozy_lifetime_xp_${userId}`
        );
        setLifetimeXp(savedLifetime !== null ? parseInt(savedLifetime, 10) || 0 : 0);

        const savedClaimedToday = localStorage.getItem(
          `cozy_claimed_today_xp_${userId}`
        );
        if (isNewDay) {
          localStorage.setItem(`cozy_claimed_today_xp_${userId}`, '0');
          setClaimedTodayXp(0);
        } else {
          setClaimedTodayXp(
            savedClaimedToday !== null ? parseInt(savedClaimedToday, 10) || 0 : 0
          );
        }

        localStorage.setItem(lastActiveKey, todayIST);

        const savedStreak = localStorage.getItem(`cozy_streak_${userId}`);
        setStreak(savedStreak !== null ? parseInt(savedStreak, 10) || 3 : 3);
      }
    } catch (err) {
      console.warn('Failed loading data from IndexedDB:', err);
    } finally {
      if (isMountedRef.current && loadRequestIdRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, [clearAccountState]);

  // 1. Initial Load from IndexedDB & Supabase Auth
  useEffect(() => {
    isMountedRef.current = true;

    // Check if returning from Google OAuth with an error (e.g., cancelled or misconfigured)
    const callbackError = extractOAuthCallbackError();
    if (callbackError) {
      setAuthError(callbackError);
    }

    // Subscribe to Supabase auth state changes (OAuth redirects, token refresh, sign out)
    const unsubscribeAuth = subscribeToAuthChanges((event, session) => {
      if (!isMountedRef.current) return;

      if (session?.user) {
        const nextUserId = session.user.id;
        setAuthSession(extractAuthUser(session.user));
        setAuthError(null);
        cleanOAuthUrlParams();

        if (activeUserIdRef.current !== nextUserId) {
          clearAccountState();
          setIsLoading(true);
          loadData(session.user);
        }
      } else if (event === 'SIGNED_OUT') {
        ++loadRequestIdRef.current;
        activeUserIdRef.current = null;
        clearAccountState();
        setAuthSession(null);
        setIsLoading(false);
      }
    });

    loadData();

    // Subscribe to notification reminders
    const unsub = notificationService.subscribe(setActiveNotifications);
    return () => {
      isMountedRef.current = false;
      ++loadRequestIdRef.current;
      unsubscribeAuth();
      unsub();
    };
  }, [clearAccountState, loadData]);

  // Device Reminder Scheduler (Water, Incomplete Tasks, Daily Quote)
  const reminderSnapshotRef = useRef({
    hydration,
    habits,
    subjects,
    quotes,
  });

  useEffect(() => {
    reminderSnapshotRef.current = { hydration, habits, subjects, quotes };
  }, [hydration, habits, subjects, quotes]);

  useEffect(() => {
    const activeUid = authSession?.id;
    if (!activeUid || !user || !challenge || isLocked) return;

    const parseTimeToMinutes = (timeStr: string): number | null => {
      const m24 = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
      if (m24) {
        return Number(m24[1]) * 60 + Number(m24[2]);
      }
      const m12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(timeStr.trim());
      if (!m12) return null;
      let hours = Number(m12[1]);
      const mins = Number(m12[2]);
      const meridiem = m12[3].toUpperCase();
      if (meridiem === 'PM' && hours < 12) hours += 12;
      if (meridiem === 'AM' && hours === 12) hours = 0;
      return hours * 60 + mins;
    };

    const getNowISTMinutes = (): number => {
      const hhmm = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date());
      const [h, m] = hhmm.split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    };

    const evaluateReminders = () => {
      if (activeUserIdRef.current !== activeUid) return;

      const todayIST = getTodayISTDate();
      const lastActiveKey = `cozy_last_active_date_${activeUid}`;
      const lastActiveDate = localStorage.getItem(lastActiveKey);
      if (lastActiveDate && lastActiveDate !== todayIST) {
        localStorage.setItem(lastActiveKey, todayIST);
        localStorage.setItem(`cozy_claimed_today_xp_${activeUid}`, '0');
        setClaimedTodayXp(0);

        const snapNow = reminderSnapshotRef.current;
        const resetHy = snapNow.hydration.map((g) => ({
          ...g,
          isFilled: false,
          filledAt: undefined,
        }));
        const resetSubjects = snapNow.subjects.map((s) => ({
          ...s,
          actualSecondsStudied: 0,
          isCompleted: false,
        }));
        const resetHabits = snapNow.habits.map((h) => ({
          ...h,
          isCompleted: false,
        }));

        setHydration(resetHy);
        setSubjects(resetSubjects);
        setHabits(resetHabits);
        setQuotes(getDailyQuotesBatch(PERSONAL_QUOTES, todayIST, 10, activeUid));

        void db.hydrationByUser
          .bulkPut(resetHy.map((g) => ({ ...g, userId: activeUid })))
          .catch(() => { });
        void db.subjectsByUser
          .bulkPut(resetSubjects.map((s) => ({ ...s, userId: activeUid })))
          .catch(() => { });
        if (resetHabits.length > 0) {
          void db.habitsByUser
            .bulkPut(resetHabits.map((h) => ({ ...h, userId: activeUid })))
            .catch(() => { });
        }
      }

      if (notificationService.getPermissionState() !== 'granted') return;
      const nowMinutes = getNowISTMinutes();
      const prefs = notificationService.getReminderPreferences(activeUid);
      if (!prefs.deviceNotificationsEnabled) return;
      const snap = reminderSnapshotRef.current;

      // 1. Water reminders for unfilled glasses whose scheduled time has passed (within 3h window)
      if (prefs.waterEnabled) {
        for (const glass of snap.hydration) {
          if (glass.isFilled) continue;
          const slotMinutes = parseTimeToMinutes(glass.time);
          if (slotMinutes === null) continue;
          const slotKey = `water_${glass.id}`;
          if (
            nowMinutes >= slotMinutes &&
            nowMinutes < slotMinutes + 180 &&
            !notificationService.wasReminderSentToday(activeUid, slotKey, todayIST)
          ) {
            notificationService.pushReminder(
              activeUid,
              `Hey ${user.name.split(/\s+/)[0] || 'Champ'}, Water Time! 💧`,
              notificationService.getPersonalizedWaterMessage(user.name),
              'reminder'
            );
            notificationService.markReminderSentToday(activeUid, slotKey, todayIST);
            break;
          }
        }
      }

      // 2. Daily 10 quotes drip-scheduled one by one across the day
      if (prefs.quotesEnabled && snap.quotes.length > 0) {
        const startMin = parseTimeToMinutes(prefs.quoteReminderTime) ?? 420;
        const slotCount = Math.min(10, snap.quotes.length);
        for (let i = 0; i < slotCount; i++) {
          const slotMin =
            prefs.quoteDripMode === '24h'
              ? (startMin + i * 144) % 1440
              : 420 + i * 100; // 07:00 to 22:00 IST
          const slotKey = `daily_quote_${i}`;
          if (
            nowMinutes >= slotMin &&
            nowMinutes < slotMin + 90 &&
            !notificationService.wasReminderSentToday(activeUid, slotKey, todayIST)
          ) {
            const picked = snap.quotes[i];
            notificationService.pushReminder(
              activeUid,
              `Daily Wisdom (${i + 1}/${slotCount}) • ${picked.author}`,
              `"${picked.text}"`,
              'wisdom'
            );
            notificationService.markReminderSentToday(activeUid, slotKey, todayIST);
            break;
          }
        }
      }

      // 3. Incomplete tasks/habits check-in
      if (prefs.incompleteTasksEnabled) {
        const tasksMinutes = parseTimeToMinutes(prefs.tasksReminderTime);
        if (
          tasksMinutes !== null &&
          nowMinutes >= tasksMinutes &&
          !notificationService.wasReminderSentToday(activeUid, 'incomplete_tasks', todayIST)
        ) {
          const pendingHabits = snap.habits.filter((h) => !h.isCompleted).length;
          const pendingSubjects = snap.subjects.filter((s) => !s.isCompleted).length;
          if (pendingHabits > 0 || pendingSubjects > 0) {
            notificationService.pushReminder(
              activeUid,
              `You've Got This, ${user.name.split(/\s+/)[0] || 'Champ'}! ⚔️`,
              notificationService.getPersonalizedHabitMessage(
                user.name,
                pendingHabits,
                pendingSubjects
              ),
              'reminder'
            );
          }
          notificationService.markReminderSentToday(activeUid, 'incomplete_tasks', todayIST);
        }
      }

      // 3b. Habit deadline reminders (when a habit's dueTime is reached)
      for (const h of snap.habits) {
        if (h.isCompleted || !h.dueTime) continue;
        const dueMins = parseTimeToMinutes(h.dueTime);
        if (dueMins === null) continue;
        const dueKey = `habit_due_${h.id}`;
        if (
          nowMinutes >= dueMins &&
          nowMinutes < dueMins + 120 &&
          !notificationService.wasReminderSentToday(activeUid, dueKey, todayIST)
        ) {
          const first = user.name.split(/\s+/)[0] || 'Champ';
          notificationService.pushReminder(
            activeUid,
            `Deadline Time, ${first}! ⏰`,
            `"${h.name}" was scheduled by ${formatHHMM12Hour(h.dueTime)} — chalo abhi finish karte hain! 🔥`,
            'reminder'
          );
          notificationService.markReminderSentToday(activeUid, dueKey, todayIST);
          break;
        }
      }

      // 3c. Calendar events scheduled for today
      const todayEvents = notificationService
        .getCalendarEvents(activeUid)
        .filter((ev) => ev.dateStr === todayIST);
      for (const ev of todayEvents) {
        const eventMins = parseTimeToMinutes(ev.time);
        if (eventMins === null) continue;
        const evKey = `cal_event_${ev.id}`;
        if (
          nowMinutes >= eventMins &&
          nowMinutes < eventMins + 120 &&
          !notificationService.wasReminderSentToday(activeUid, evKey, todayIST)
        ) {
          const first = user.name.split(/\s+/)[0] || 'Champ';
          notificationService.pushReminder(
            activeUid,
            `📅 Event Reminder (${formatHHMM12Hour(ev.time)})`,
            `Hey ${first}! "${ev.title}" is scheduled right now — let's crush it! ✨`,
            'reminder'
          );
          notificationService.markReminderSentToday(activeUid, evKey, todayIST);
        }
      }

      // 3d. Per-subject Study Room start-time reminders
      if (prefs.studyEnabled) {
        for (const sub of snap.subjects) {
          if (sub.isCompleted || !sub.scheduledTime) continue;
          const startPart = sub.scheduledTime.split(/[–—-]/)[0]?.trim() || '';
          const startMins = parseTimeToMinutes(startPart);
          if (startMins === null) continue;
          const studyKey = `study_${sub.id}`;
          if (
            nowMinutes >= startMins &&
            nowMinutes < startMins + 120 &&
            !notificationService.wasReminderSentToday(activeUid, studyKey, todayIST)
          ) {
            const first = user.name.split(/\s+/)[0] || 'Champ';
            notificationService.pushReminder(
              activeUid,
              `📚 Study Time, ${first}! (${sub.name})`,
              `Chalo ${first}! "${sub.name}" (${sub.targetMinutes} mins) ka session start karte hain — focus mode ON! 💡🔥`,
              'reminder'
            );
            notificationService.markReminderSentToday(activeUid, studyKey, todayIST);
            break;
          }
        }
      }
    };

    evaluateReminders();
    const timer = setInterval(evaluateReminders, 15_000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        evaluateReminders();
      }
    };
    const handlePrefsUpdated = () => {
      evaluateReminders();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('cozy-reminder-prefs-updated', handlePrefsUpdated);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('cozy-reminder-prefs-updated', handlePrefsUpdated);
    };
  }, [authSession?.id, user, challenge, isLocked]);

  // Compute Current Rank
  const getCurrentRank = (): RankInfo => {
    for (let i = RANKS.length - 1; i >= 0; i--) {
      if (lifetimeXp >= RANKS[i].minXp) {
        return RANKS[i];
      }
    }
    return RANKS[0];
  };

  // Compute Pending XP from completed activities today
  const calculatePendingXp = (): number => {
    let earned = 0;
    hydration.forEach((g) => {
      if (g.isFilled) earned += g.xp;
    });
    subjects.forEach((s) => {
      if (s.isCompleted) earned += s.xp;
    });
    habits.forEach((h) => {
      if (h.isCompleted) earned += h.xp;
    });
    const pending = Math.max(0, earned - claimedTodayXp);
    return pending;
  };

  const pendingXp = calculatePendingXp();

  // Handlers for Onboarding Completion
  const handleOnboardingComplete = async (
    profile: UserProfile,
    comm: ChallengeCommitment
  ) => {
    setUser(profile);
    setChallenge(comm);
    sounds.setEnabled(profile.soundEnabled);
    haptic.setEnabled(profile.vibrationEnabled);

    try {
      const userId = await getCurrentUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      notificationService.setActiveUser(userId);

      await db.userById.put({ ...profile, userId });
      await db.challengesByUser.put({ ...comm, userId });

      await db.hydrationByUser.bulkPut(
        DEFAULT_HYDRATION_SCHEDULE.map((glass) => ({
          ...glass,
          userId,
        }))
      );

      await db.subjectsByUser.bulkPut(
        DEFAULT_STUDY_SUBJECTS.map((subject) => ({
          ...subject,
          userId,
        }))
      );

      const accountHabits = DEFAULT_HABITS.map((habit) => ({
        ...habit,
        userId,
      }));
      await db.habitsByUser.bulkPut(accountHabits);
      setHabits(accountHabits);

      await db.rewardsByUser.bulkPut(
        DEFAULT_REWARDS.map((reward) => ({
          ...reward,
          userId,
        }))
      );

      await db.quotes.bulkPut(DEFAULT_QUOTES);
    } catch (err) {
      console.warn('IndexedDB write error:', err);
    }
  };

  // Handlers for Hydration
  const handleToggleHydration = async (id: number) => {
    const targetGlass = hydration.find((g) => g.id === id);
    const wasFilled = targetGlass?.isFilled ?? false;

    const updated = hydration.map((g) =>
      g.id === id
        ? {
          ...g,
          isFilled: !g.isFilled,
          filledAt: !g.isFilled
            ? new Date().toISOString()
            : undefined,
        }
        : g
    );

    setHydration(updated);

    if (!wasFilled && targetGlass) {
      const filledCount = updated.filter((g) => g.isFilled).length;
      const totalAll = updated.length + subjects.length + habits.length;
      const doneAll =
        filledCount +
        subjects.filter((s) => s.isCompleted).length +
        habits.filter((h) => h.isCompleted).length;
      const nextRate = totalAll > 0 ? Math.round((doneAll / totalAll) * 100) : 0;
      const firstName = user?.name?.split(/\s+/)[0] || 'Champ';
      if (filledCount === updated.length) {
        fireCelebrationConfetti();
        setCelebration({
          id: `cel_water_all_${Date.now()}`,
          emoji: '🌊',
          title: `Hydration Champion, ${firstName}!`,
          message: `You finished all ${updated.length} glasses today!`,
          buddyMessage: getBuddyPercentageMessage(nextRate, user?.name),
          completionRate: nextRate,
          badgeText: `+${targetGlass.xp} XP • ${filledCount}/${updated.length} Glasses`,
          variant: 'water',
        });
      } else {
        fireGoldenSparkles();
        setCelebration({
          id: `cel_water_${Date.now()}`,
          emoji: '💧',
          title: `Refreshing Sip, ${firstName}!`,
          message: `Glass ${filledCount} of ${updated.length} logged!`,
          buddyMessage: getBuddyPercentageMessage(nextRate, user?.name),
          completionRate: nextRate,
          badgeText: `+${targetGlass.xp} XP`,
          variant: 'water',
        });
      }
    }

    try {
      const userId = await getCurrentUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      const accountHydration = updated.map((g) => ({
        ...g,
        userId,
      }));

      await db.hydrationByUser.bulkPut(accountHydration);
    } catch (error) {
      console.error('Hydration update failed:', error);
    }
  };

  // Handlers for Study
  const handleUpdateSubjectTime = async (
    id: string,
    seconds: number,
    isCompleted: boolean
  ) => {
    const prevSubject = subjects.find((s) => s.id === id);
    const newlyCompleted = Boolean(isCompleted && prevSubject && !prevSubject.isCompleted);

    const updated = subjects.map((s) =>
      s.id === id
        ? { ...s, actualSecondsStudied: seconds, isCompleted }
        : s
    );

    setSubjects(updated);

    if (newlyCompleted && prevSubject) {
      const totalAll = hydration.length + updated.length + habits.length;
      const doneAll =
        hydration.filter((g) => g.isFilled).length +
        updated.filter((s) => s.isCompleted).length +
        habits.filter((h) => h.isCompleted).length;
      const nextRate = totalAll > 0 ? Math.round((doneAll / totalAll) * 100) : 0;
      const firstName = user?.name?.split(/\s+/)[0] || 'Champ';
      fireCelebrationConfetti();
      setCelebration({
        id: `cel_study_${Date.now()}`,
        emoji: '📚',
        title: `Focus Target Reached, ${firstName}!`,
        message: `You completed your ${prevSubject.name} study target.`,
        buddyMessage: getBuddyPercentageMessage(nextRate, user?.name),
        completionRate: nextRate,
        badgeText: `+${prevSubject.xp} XP`,
        variant: 'study',
      });
    }

    try {
      const userId = await getCurrentUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      const accountSubjects = updated.map((subject) => ({
        ...subject,
        userId,
      }));

      await db.subjectsByUser.bulkPut(accountSubjects);
    } catch (error) {
      console.error('Study subject update failed:', error);
    }
  };

  const handleAddSubject = async (newSubject: StudySubject) => {
    const updated = [...subjects, newSubject];
    setSubjects(updated);

    try {
      const userId = await resolveLocalUserId();
      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      const accountSubjects = updated.map((subject) => ({
        ...subject,
        userId,
      }));
      await db.subjectsByUser.bulkPut(accountSubjects);
    } catch (error) {
      console.error('Failed to add study subject:', error);
    }
  };

  const handleUpdateSubjectTarget = async (
    id: string,
    targetMinutes: number,
    name?: string,
    scheduledTime?: string
  ) => {
    const safeMinutes = Math.max(5, Math.min(480, Math.round(targetMinutes || 60)));
    const updated = subjects.map((s) =>
      s.id === id
        ? {
          ...s,
          name: name?.trim() ? name.trim() : s.name,
          scheduledTime: scheduledTime?.trim() ? scheduledTime.trim() : s.scheduledTime,
          targetMinutes: safeMinutes,
          isCompleted: s.actualSecondsStudied >= safeMinutes * 60,
        }
        : s
    );
    setSubjects(updated);

    try {
      const userId = await resolveLocalUserId();
      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      const accountSubjects = updated.map((subject) => ({
        ...subject,
        userId,
      }));
      await db.subjectsByUser.bulkPut(accountSubjects);
    } catch (error) {
      console.error('Failed to update study subject target:', error);
    }
  };

  const handleDeleteSubject = async (id: string) => {
    if (subjects.length <= 1) {
      alert('Keep at least one study subject in your Study Room.');
      return;
    }

    const updated = subjects.filter((s) => s.id !== id);
    setSubjects(updated);

    try {
      const userId = await resolveLocalUserId();
      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      await db.transaction('rw', db.subjectsByUser, async () => {
        await db.subjectsByUser.where('userId').equals(userId).delete();
        if (updated.length > 0) {
          await db.subjectsByUser.bulkPut(
            updated.map((subject) => ({ ...subject, userId }))
          );
        }
      });
    } catch (error) {
      console.error('Failed to delete study subject:', error);
    }
  };

  // Handlers for Habits
  const handleToggleHabit = async (id: string) => {
    const habit = habits.find((h) => h.id === id);

    if (!habit) return;

    const newCompletionStatus = !habit.isCompleted;

    try {
      // 1. Save completion status to Supabase
      await toggleHabitCompletion(id, newCompletionStatus);

      // 2. Reload habits with schedule-aware streaks
      const updatedHabits = await getHabits();

      // 3. Get authenticated account ID
      const userId = await getCurrentUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      // 4. Attach account ownership & preserve local dueTime deadlines
      const dueTimesMap: Record<string, string> = (() => {
        try {
          const raw = localStorage.getItem(`cozy_habit_due_times_v1_${userId}`);
          return raw ? (JSON.parse(raw) as Record<string, string>) : {};
        } catch {
          return {};
        }
      })();
      const accountHabits = updatedHabits.map((h) => ({
        ...h,
        userId,
        dueTime: dueTimesMap[h.id] ?? h.dueTime,
      }));

      // 5. Update React state
      setHabits(accountHabits);

      // 6. Update IndexedDB
      await db.habitsByUser.bulkPut(accountHabits);

      if (newCompletionStatus) {
        const syncedHabit = accountHabits.find((h) => h.id === id) || habit;
        const totalAll = hydration.length + subjects.length + accountHabits.length;
        const doneAll =
          hydration.filter((g) => g.isFilled).length +
          subjects.filter((s) => s.isCompleted).length +
          accountHabits.filter((h) => h.isCompleted).length;
        const nextRate = totalAll > 0 ? Math.round((doneAll / totalAll) * 100) : 0;
        const firstName = user?.name?.split(/\s+/)[0] || 'Champ';
        if (nextRate === 100) {
          fireCelebrationConfetti();
        } else {
          fireGoldenSparkles();
        }
        setCelebration({
          id: `cel_habit_${Date.now()}`,
          emoji: syncedHabit.icon || 'Sparkles',
          title: `Way to Go, ${firstName}!`,
          message: `"${syncedHabit.name}" completed!`,
          buddyMessage: getBuddyPercentageMessage(nextRate, user?.name),
          completionRate: nextRate,
          badgeText: `+${syncedHabit.xp} XP • ${syncedHabit.streak}d Streak`,
          variant: 'habit',
        });
      }

      console.log('Habit completion synced successfully!');
    } catch (error) {
      console.error('Habit completion failed:', error);

      alert(
        error instanceof Error
          ? error.message
          : 'Unable to update habit completion.'
      );
    }
  };

  const handleAddHabit = async (item: HabitItem) => {
    try {
      // 1. Get authenticated account ID
      const userId = await getCurrentUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      // 2. Create habit in Supabase
      const cloudHabit = await createHabit({
        name: item.name,
        category: item.category,
        frequency: item.frequency,
        selectedDays: item.selectedDays,
        intervalDays: item.intervalDays,
        xp: item.xp,
        icon: item.icon,
        description: item.description,
        targetValue: item.targetValue,
      });

      // 3. Attach account ownership & persist optional dueTime deadline
      if (item.dueTime) {
        try {
          const key = `cozy_habit_due_times_v1_${userId}`;
          const raw = localStorage.getItem(key);
          const map: Record<string, string> = raw ? JSON.parse(raw) : {};
          map[cloudHabit.id] = item.dueTime;
          localStorage.setItem(key, JSON.stringify(map));
        } catch {
          // Non-fatal
        }
      }

      const accountHabit = {
        ...cloudHabit,
        dueTime: item.dueTime,
        userId,
      };

      // 4. Save to IndexedDB
      await db.habitsByUser.put(accountHabit);

      // 5. Update React state
      setHabits((previous) => [...previous, accountHabit]);

      console.log('Habit created successfully in Supabase!');
    } catch (error) {
      console.error('Failed to create habit:', error);

      alert(
        error instanceof Error
          ? error.message
          : 'Unable to create habit. Please try again.'
      );
    }
  };

  const handleDeleteHabit = async (id: string) => {
    try {
      const userId = await getCurrentUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      // 1. Archive the habit in Supabase
      await archiveHabit(id);

      // 2. Remove from frontend list
      const updated = habits.filter((h) => h.id !== id);
      setHabits(updated);

      // 3. Remove from IndexedDB cache using compound key
      await db.habitsByUser.delete([userId, id]);

      console.log('Habit archived successfully!');
    } catch (error) {
      console.error('Habit archiving failed:', error);

      alert(
        error instanceof Error
          ? error.message
          : 'Unable to archive habit.'
      );
    }
  };

  // Claim XP Button Handler
  const handleClaimXp = async () => {
    try {
      const userId = await getCurrentUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      const newClaimedToday = claimedTodayXp + pendingXp;
      const newLifetime = lifetimeXp + pendingXp;

      setClaimedTodayXp(newClaimedToday);
      setLifetimeXp(newLifetime);

      localStorage.setItem(
        `cozy_claimed_today_xp_${userId}`,
        String(newClaimedToday)
      );

      localStorage.setItem(
        `cozy_lifetime_xp_${userId}`,
        String(newLifetime)
      );

      notificationService.pushReminder(
        userId,
        'XP Successfully Claimed! 🪙',
        `You added ${pendingXp} XP to your lifetime balance. Keep building consistency!`,
        'celebration'
      );
    } catch (error) {
      console.error('XP claim failed:', error);
    }
  };

  // Resolve the active user ID offline-safely for local Dexie writes.
  const resolveLocalUserId = async (): Promise<string | null> => {
    try {
      return await getCurrentUserId();
    } catch {
      try {
        const { user: sessionUser } = await getActiveSession();
        return sessionUser?.id ?? activeUserIdRef.current;
      } catch {
        return activeUserIdRef.current;
      }
    }
  };

  // Claim Real-Life Reward
  const handleClaimReward = async (id: string) => {
    const updated = rewards.map((r) =>
      r.id === id
        ? {
          ...r,
          status: 'claimed' as const,
          claimedAt: new Date().toISOString(),
        }
        : r
    );

    setRewards(updated);

    try {
      const userId = await resolveLocalUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      const accountRewards = updated.map((reward) => ({
        ...reward,
        userId,
      }));

      await db.rewardsByUser.bulkPut(accountRewards);
    } catch (error) {
      console.error('Reward claiming failed:', error);
    }
  };

  const handleAddCustomReward = async (rew: RewardVaultItem) => {
    try {
      const userId = await resolveLocalUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      const accountReward = {
        ...rew,
        userId,
      };

      const updated = [...rewards, accountReward];
      const accountRewards = updated.map((reward) => ({
        ...reward,
        userId,
      }));

      await db.rewardsByUser.bulkPut(accountRewards);

      setRewards(accountRewards);
    } catch (error) {
      console.error('Custom reward creation failed:', error);
    }
  };

  // Profile Update
  const handleUpdateUser = async (updated: UserProfile) => {
    try {
      const userId = await getCurrentUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      const accountProfile = { ...updated, userId };

      await db.userById.put(accountProfile);
      setUser(accountProfile);
    } catch (err) {
      console.error('Profile update failed:', err);
    }
  };

  // Backup Export
  const handleExportBackup = async () => {
    sounds.playClick();
    const backupData = {
      exportDate: new Date().toISOString(),
      user,
      challenge,
      hydration,
      subjects,
      habits,
      rewards,
      lifetimeXp,
      claimedTodayXp,
      streak,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cozy_vintage_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Backup Import
  const handleImportBackup = async (jsonString: string) => {
    type ImportErrorKind =
      | 'invalid_json'
      | 'invalid_structure'
      | 'auth_failed'
      | 'dexie_failed'
      | 'storage_failed'
      | 'account_changed';

    class BackupImportError extends Error {
      kind: ImportErrorKind;
      cause?: unknown;
      constructor(kind: ImportErrorKind, message: string, cause?: unknown) {
        super(message);
        this.kind = kind;
        this.cause = cause;
      }
    }

    const isPlainObject = (val: unknown): val is Record<string, unknown> =>
      typeof val === 'object' && val !== null && !Array.isArray(val);

    try {
      // 1. Parse and validate entire backup before any writes
      let parsed: unknown;
      try {
        parsed = JSON.parse(jsonString);
      } catch {
        throw new BackupImportError(
          'invalid_json',
          'Invalid backup JSON format. Please select a valid JSON backup file.'
        );
      }

      if (!isPlainObject(parsed)) {
        throw new BackupImportError(
          'invalid_structure',
          'Invalid backup structure: root JSON value must be an object.'
        );
      }

      const data = parsed;
      const knownKeys = [
        'user',
        'challenge',
        'hydration',
        'subjects',
        'habits',
        'rewards',
        'lifetimeXp',
      ];
      const hasKnownField = knownKeys.some((key) => key in data);
      if (!hasKnownField) {
        throw new BackupImportError(
          'invalid_structure',
          'Invalid backup structure: no recognized backup fields found.'
        );
      }

      if (data.user !== undefined && data.user !== null) {
        if (
          !isPlainObject(data.user) ||
          typeof data.user.name !== 'string' ||
          data.user.name.trim().length === 0
        ) {
          throw new BackupImportError(
            'invalid_structure',
            'Invalid backup structure: user profile must include a valid name.'
          );
        }
      }

      if (data.challenge !== undefined && data.challenge !== null) {
        if (
          !isPlainObject(data.challenge) ||
          typeof data.challenge.id !== 'string' ||
          data.challenge.id.trim().length === 0
        ) {
          throw new BackupImportError(
            'invalid_structure',
            'Invalid backup structure: challenge must include a valid id.'
          );
        }
      }

      if (data.hydration !== undefined && data.hydration !== null) {
        if (!Array.isArray(data.hydration)) {
          throw new BackupImportError(
            'invalid_structure',
            'Invalid backup structure: hydration must be an array.'
          );
        }
        for (const item of data.hydration) {
          if (
            !isPlainObject(item) ||
            typeof item.id !== 'number' ||
            !Number.isFinite(item.id)
          ) {
            throw new BackupImportError(
              'invalid_structure',
              'Invalid backup structure: each hydration record must have a finite numeric id.'
            );
          }
        }
      }

      if (data.subjects !== undefined && data.subjects !== null) {
        if (!Array.isArray(data.subjects)) {
          throw new BackupImportError(
            'invalid_structure',
            'Invalid backup structure: subjects must be an array.'
          );
        }
        for (const item of data.subjects) {
          if (
            !isPlainObject(item) ||
            typeof item.id !== 'string' ||
            item.id.trim().length === 0
          ) {
            throw new BackupImportError(
              'invalid_structure',
              'Invalid backup structure: each study subject must have a valid id.'
            );
          }
        }
      }

      if (data.habits !== undefined && data.habits !== null) {
        if (!Array.isArray(data.habits)) {
          throw new BackupImportError(
            'invalid_structure',
            'Invalid backup structure: habits must be an array.'
          );
        }
        for (const item of data.habits) {
          if (
            !isPlainObject(item) ||
            typeof item.id !== 'string' ||
            item.id.trim().length === 0
          ) {
            throw new BackupImportError(
              'invalid_structure',
              'Invalid backup structure: each habit must have a valid id.'
            );
          }
        }
      }

      if (data.rewards !== undefined && data.rewards !== null) {
        if (!Array.isArray(data.rewards)) {
          throw new BackupImportError(
            'invalid_structure',
            'Invalid backup structure: rewards must be an array.'
          );
        }
        for (const item of data.rewards) {
          if (
            !isPlainObject(item) ||
            typeof item.id !== 'string' ||
            item.id.trim().length === 0
          ) {
            throw new BackupImportError(
              'invalid_structure',
              'Invalid backup structure: each reward must have a valid id.'
            );
          }
        }
      }

      if (data.lifetimeXp !== undefined && data.lifetimeXp !== null) {
        if (
          typeof data.lifetimeXp !== 'number' ||
          !Number.isFinite(data.lifetimeXp) ||
          data.lifetimeXp < 0
        ) {
          throw new BackupImportError(
            'invalid_structure',
            'Invalid backup structure: lifetimeXp must be a non-negative finite number.'
          );
        }
      }

      // Resolve the active user ID, falling back to the persisted Supabase session
      // when offline so local backup restore works without network connectivity.
      const resolveOfflineSafeUserId = async (): Promise<string | null> => {
        try {
          return await getCurrentUserId();
        } catch {
          try {
            const { user: sessionUser } = await getActiveSession();
            return sessionUser?.id ?? null;
          } catch {
            return null;
          }
        }
      };

      // 2. Authenticate and capture userId before opening the Dexie transaction
      const userId = await resolveOfflineSafeUserId();

      if (!userId) {
        throw new BackupImportError(
          'auth_failed',
          'Authentication failed: please sign in before importing a backup.'
        );
      }

      if (activeUserIdRef.current !== null && activeUserIdRef.current !== userId) {
        throw new BackupImportError(
          'account_changed',
          'Account changed before import could begin. Please try again.'
        );
      }

      // Prepare account-owned payloads (always overriding any backup userId)
      const accountProfile: UserProfile | null = data.user
        ? { ...(data.user as unknown as UserProfile), userId }
        : null;

      const accountChallenge: ChallengeCommitment | null = data.challenge
        ? { ...(data.challenge as unknown as ChallengeCommitment), userId }
        : null;

      const accountHydration: HydrationGlass[] | null = Array.isArray(data.hydration)
        ? (data.hydration as unknown as HydrationGlass[]).map((glass) => ({
          ...glass,
          userId,
        }))
        : null;

      const accountSubjects: StudySubject[] | null = Array.isArray(data.subjects)
        ? (data.subjects as unknown as StudySubject[]).map((subject) => ({
          ...subject,
          userId,
        }))
        : null;

      const accountHabits: HabitItem[] | null = Array.isArray(data.habits)
        ? (data.habits as unknown as HabitItem[]).map((habit) => ({
          ...habit,
          userId,
        }))
        : null;

      const accountRewards: RewardVaultItem[] | null = Array.isArray(data.rewards)
        ? (data.rewards as unknown as RewardVaultItem[]).map((reward) => ({
          ...reward,
          userId,
        }))
        : null;

      const validatedLifetimeXp: number | null =
        typeof data.lifetimeXp === 'number' ? data.lifetimeXp : null;

      // Snapshots of prior records for compensating rollback if localStorage fails
      let prevUser: UserProfile | undefined;
      let prevChallenges: ChallengeCommitment[] = [];
      let prevHydration: HydrationGlass[] = [];
      let prevSubjects: StudySubject[] = [];
      let prevHabits: HabitItem[] = [];
      let prevPendingSync: PendingHabitSyncItem[] = [];
      let prevRewards: RewardVaultItem[] = [];

      const isUuid = (val: string) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
      const kolkataToday = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
      }).format(new Date());
      const nowIso = new Date().toISOString();

      // 3. Single atomic Dexie read-write transaction (IndexedDB operations only)
      try {
        await db.transaction(
          'rw',
          [
            db.userById,
            db.challengesByUser,
            db.hydrationByUser,
            db.subjectsByUser,
            db.habitsByUser,
            db.pendingHabitSyncByUser,
            db.rewardsByUser,
          ],
          async () => {
            if (accountProfile) {
              if (validatedLifetimeXp !== null) {
                prevUser = await db.userById.get(userId);
              }
              await db.userById.put(accountProfile);
            }
            if (accountChallenge) {
              if (validatedLifetimeXp !== null) {
                prevChallenges = await db.challengesByUser
                  .where('userId')
                  .equals(userId)
                  .toArray();
              }
              await db.challengesByUser.put(accountChallenge);
            }
            if (accountHydration) {
              if (validatedLifetimeXp !== null) {
                prevHydration = await db.hydrationByUser
                  .where('userId')
                  .equals(userId)
                  .toArray();
              }
              await db.hydrationByUser.bulkPut(accountHydration);
            }
            if (accountSubjects) {
              if (validatedLifetimeXp !== null) {
                prevSubjects = await db.subjectsByUser
                  .where('userId')
                  .equals(userId)
                  .toArray();
              }
              await db.subjectsByUser.bulkPut(accountSubjects);
            }
            if (accountHabits) {
              if (validatedLifetimeXp !== null) {
                prevHabits = await db.habitsByUser
                  .where('userId')
                  .equals(userId)
                  .toArray();
              }

              const existingQueueItems = await db.pendingHabitSyncByUser
                .where('userId')
                .equals(userId)
                .toArray();

              if (validatedLifetimeXp !== null) {
                prevPendingSync = existingQueueItems;
              }

              const existingQueueByBackupId = new Map(
                existingQueueItems.map((q) => [q.backupHabitId, q])
              );

              const queueItemsToWrite: PendingHabitSyncItem[] = accountHabits.map(
                (habit) => {
                  const existing = existingQueueByBackupId.get(habit.id);
                  if (existing) {
                    const nextStatus: PendingHabitSyncItem['syncStatus'] =
                      existing.syncStatus === 'pending_completion'
                        ? 'pending_completion'
                        : 'pending_create';

                    return {
                      ...existing,
                      habit,
                      syncStatus: nextStatus,
                      needsCompletionSync:
                        existing.needsCompletionSync || Boolean(habit.isCompleted),
                      lastError: undefined,
                      updatedAt: nowIso,
                    };
                  }

                  return {
                    userId,
                    backupHabitId: habit.id,
                    cloudHabitId: isUuid(habit.id) ? habit.id : crypto.randomUUID(),
                    habit,
                    syncStatus: 'pending_create',
                    needsCompletionSync: Boolean(habit.isCompleted),
                    syncDate: kolkataToday,
                    createdAt: nowIso,
                    updatedAt: nowIso,
                  };
                }
              );

              await db.habitsByUser.bulkPut(accountHabits);
              if (queueItemsToWrite.length > 0) {
                await db.pendingHabitSyncByUser.bulkPut(queueItemsToWrite);
              }
            }
            if (accountRewards) {
              if (validatedLifetimeXp !== null) {
                prevRewards = await db.rewardsByUser
                  .where('userId')
                  .equals(userId)
                  .toArray();
              }
              await db.rewardsByUser.bulkPut(accountRewards);
            }
          }
        );
      } catch (err) {
        console.error('IndexedDB backup import transaction failed:', err);
        throw new BackupImportError(
          'dexie_failed',
          'Database error while restoring backup. No local database changes were saved.'
        );
      }

      // 4. Persist lifetimeXp to localStorage after Dexie transaction succeeds
      if (validatedLifetimeXp !== null) {
        try {
          localStorage.setItem(
            `cozy_lifetime_xp_${userId}`,
            String(validatedLifetimeXp)
          );
        } catch (storageErr) {
          console.error('localStorage write failed during backup import:', storageErr);
          // Compensating rollback of IndexedDB changes for this user
          let rollbackSucceeded = true;
          try {
            await db.transaction(
              'rw',
              [
                db.userById,
                db.challengesByUser,
                db.hydrationByUser,
                db.subjectsByUser,
                db.habitsByUser,
                db.pendingHabitSyncByUser,
                db.rewardsByUser,
              ],
              async () => {
                if (accountProfile) {
                  if (prevUser) {
                    await db.userById.put(prevUser);
                  } else {
                    await db.userById.delete(userId);
                  }
                }
                if (accountChallenge) {
                  await db.challengesByUser.where('userId').equals(userId).delete();
                  if (prevChallenges.length > 0) {
                    await db.challengesByUser.bulkPut(prevChallenges);
                  }
                }
                if (accountHydration) {
                  await db.hydrationByUser.where('userId').equals(userId).delete();
                  if (prevHydration.length > 0) {
                    await db.hydrationByUser.bulkPut(prevHydration);
                  }
                }
                if (accountSubjects) {
                  await db.subjectsByUser.where('userId').equals(userId).delete();
                  if (prevSubjects.length > 0) {
                    await db.subjectsByUser.bulkPut(prevSubjects);
                  }
                }
                if (accountHabits) {
                  await db.habitsByUser.where('userId').equals(userId).delete();
                  if (prevHabits.length > 0) {
                    await db.habitsByUser.bulkPut(prevHabits);
                  }
                  await db.pendingHabitSyncByUser
                    .where('userId')
                    .equals(userId)
                    .delete();
                  if (prevPendingSync.length > 0) {
                    await db.pendingHabitSyncByUser.bulkPut(prevPendingSync);
                  }
                }
                if (accountRewards) {
                  await db.rewardsByUser.where('userId').equals(userId).delete();
                  if (prevRewards.length > 0) {
                    await db.rewardsByUser.bulkPut(prevRewards);
                  }
                }
              }
            );
          } catch (rollbackErr) {
            rollbackSucceeded = false;
            console.error('Compensating Dexie rollback failed:', rollbackErr);
          }
          throw new BackupImportError(
            'storage_failed',
            rollbackSucceeded
              ? 'Could not save XP to local storage. Database changes were rolled back.'
              : 'Could not save XP to local storage, and automatic database rollback failed. Your local database may contain inconsistent data. Please contact support before retrying.',
            storageErr
          );
        }
      }

      // 5. Guard against account switching before updating React state
      const currentUserId = await resolveOfflineSafeUserId();
      if (
        !isMountedRef.current ||
        !currentUserId ||
        currentUserId !== userId ||
        activeUserIdRef.current !== userId
      ) {
        throw new BackupImportError(
          'account_changed',
          'Account changed during import. UI state was not updated.'
        );
      }

      // 6. Update React state and apply preferences only after all persistence succeeds
      if (accountProfile) {
        setUser(accountProfile);
        try {
          sounds.setEnabled(accountProfile.soundEnabled);
          if (accountProfile.soundStyle) {
            sounds.setStyle(accountProfile.soundStyle);
          }
          haptic.setEnabled(accountProfile.vibrationEnabled);
          if (accountProfile.theme === 'dark_forest') {
            document.documentElement.classList.add('dark');
          } else {
            document.documentElement.classList.remove('dark');
          }
        } catch (prefErr) {
          console.warn('Failed to apply imported preferences:', prefErr);
        }
      }
      if (accountChallenge) {
        setChallenge(accountChallenge);
      }
      if (accountHydration) {
        setHydration(accountHydration);
      }
      if (accountSubjects) {
        setSubjects(accountSubjects);
      }
      if (accountHabits) {
        setHabits(accountHabits);
      }
      if (accountRewards) {
        setRewards(accountRewards);
      }
      if (validatedLifetimeXp !== null) {
        setLifetimeXp(validatedLifetimeXp);
      }

      // 7. Best-effort cloud sync for imported habits (never rolls back local restore)
      if (accountHabits && accountHabits.length > 0) {
        const isBackupStale = () =>
          !isMountedRef.current || activeUserIdRef.current !== userId;

        try {
          const syncResult = await syncPendingHabitQueue(userId, isBackupStale);

          const postSyncUserId = await resolveOfflineSafeUserId();
          if (
            !isMountedRef.current ||
            !postSyncUserId ||
            postSyncUserId !== userId ||
            activeUserIdRef.current !== userId
          ) {
            return;
          }

          const refreshedHabits = await db.habitsByUser
            .where('userId')
            .equals(userId)
            .toArray();

          if (!isBackupStale()) {
            setHabits(refreshedHabits);
          }

          if (syncResult.abortedDueToAccountSwitch) {
            alert(
              'Backup restored locally, but cloud habit sync could not complete right now. Your habits remain queued to sync when online.'
            );
            return;
          }

          if (syncResult.failedCount > 0) {
            alert(
              `Backup restored locally, but ${syncResult.failedCount} of ${syncResult.total} habit(s) could not sync to the cloud yet. They remain queued to sync when online.`
            );
            return;
          }
        } catch (syncErr) {
          console.warn('Post-import habit cloud sync failed:', syncErr);
          if (!isBackupStale()) {
            alert(
              'Backup restored locally, but cloud habit sync could not complete right now. Your habits remain queued to sync when online.'
            );
          }
          return;
        }
      }

      alert('Backup restored successfully!');
    } catch (error) {
      if (error instanceof BackupImportError) {
        console.error(`Backup import error (${error.kind}):`, error.message);
        alert(error.message);
      } else {
        console.error('Unexpected backup import error:', error);
        alert('Backup import failed due to an unexpected error.');
      }
    }
  };

  // Reset Everything
  const handleResetAllData = async () => {
    try {
      const userId = await getCurrentUserId();

      if (!userId) {
        throw new Error('No authenticated user found.');
      }

      // First reset cloud data. If this fails, local data must remain untouched.
      await resetUserCloudData();

      // Then remove only this user's local tracking data.
      await db.transaction(
        'rw',
        [
          db.challengesByUser,
          db.hydrationByUser,
          db.subjectsByUser,
          db.habitsByUser,
          db.pendingHabitSyncByUser,
          db.rewardsByUser,
          db.chatMessagesByUser,
          db.dailyReportsByUser,
        ],
        async () => {
          await db.challengesByUser.where('userId').equals(userId).delete();
          await db.hydrationByUser.where('userId').equals(userId).delete();
          await db.subjectsByUser.where('userId').equals(userId).delete();
          await db.habitsByUser.where('userId').equals(userId).delete();
          await db.pendingHabitSyncByUser.where('userId').equals(userId).delete();
          await db.rewardsByUser.where('userId').equals(userId).delete();
          await db.chatMessagesByUser.where('userId').equals(userId).delete();
          await db.dailyReportsByUser.where('userId').equals(userId).delete();
        }
      );

      // Clear only this account's tracking-related local values.
      localStorage.removeItem(`cozy_lifetime_xp_${userId}`);
      localStorage.removeItem(`cozy_claimed_today_xp_${userId}`);
      localStorage.removeItem(`cozy_streak_${userId}`);

      // Preserve profile, preferences, AI settings, and authentication.
      window.location.reload();
    } catch (error) {
      console.error('Failed to reset account data:', error);
      alert('Could not reset your data. Please try again.');
    }
  };

  // Unlock Screen
  const handleUnlockScreen = () => {
    sounds.playClick();
    haptic.light();
    setIsLocked(false);
  };

  // Sign out
  const handleLogout = async () => {
    sounds.playClick();
    haptic.light();
    const { error } = await signOutUser();
    ++loadRequestIdRef.current;
    activeUserIdRef.current = null;
    clearAccountState();
    setAuthSession(null);
    setIsLoading(false);
    if (error) {
      setAuthError(error);
    } else {
      setAuthError(null);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F6F0E5] dark:bg-[#141C16] flex flex-col items-center justify-center p-6 text-center">
        <img
          src="/icons/icon-192.png"
          alt="Cozy Vintage"
          className="w-16 h-16 rounded-2xl animate-bounce-subtle mb-4 shadow-cozy border border-cozy-gold/30 object-cover"
        />
        <h2 className="font-serif font-bold text-xl text-cozy-forest dark:text-cozy-ivory">
          Cozy Vintage
        </h2>
        <p className="text-xs text-cozy-brown dark:text-darkSurface-textMuted mt-1">
          Waking up your sanctuary...
        </p>
      </div>
    );
  }

  // 1. If not authenticated, display Google Auth Page
  if (!authSession) {
    return (
      <AuthPage
        initialError={authError}
        onClearError={() => setAuthError(null)}
      />
    );
  }

  // 2. If no user profile exists in db, display Onboarding
  if (!user || !challenge) {
    return <OnboardingWizard initialName={authSession.name} onComplete={handleOnboardingComplete} />;
  }

  // If Biometric Lock is Active
  if (isLocked) {
    return (
      <div className="min-h-screen bg-[#F6F0E5] dark:bg-[#141C16] flex flex-col items-center justify-center p-6 text-center animate-fadeIn">
        <div className="w-16 h-16 rounded-3xl bg-cozy-gold/20 flex items-center justify-center text-cozy-gold mb-4 shadow-cozy">
          <Lock size={32} />
        </div>
        <h2 className="font-serif font-bold text-2xl text-cozy-forest dark:text-cozy-ivory">
          Sanctuary Locked
        </h2>
        <p className="text-xs text-cozy-brown dark:text-darkSurface-textMuted mt-1 mb-6">
          Welcome back, {user.name}. Authenticate to enter.
        </p>
        <button
          type="button"
          onClick={handleUnlockScreen}
          className="bg-cozy-forest hover:bg-cozy-forestDark text-white font-serif font-semibold px-6 py-3 rounded-2xl shadow-cozy flex items-center gap-2 text-sm transition-transform active:scale-95"
        >
          <Shield size={16} /> Unlock with Device Credential
        </button>
      </div>
    );
  }

  const totalStudyMinutes = Math.round(
    subjects.reduce((sum, s) => sum + s.actualSecondsStudied, 0) / 60
  );
  const totalTasks = hydration.length + subjects.length + habits.length;
  const completedTasks =
    hydration.filter((h) => h.isFilled).length +
    subjects.filter((s) => s.isCompleted).length +
    habits.filter((h) => h.isCompleted).length;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#F6F0E5] dark:bg-[#141C16] text-[#496354] dark:text-[#F2EDE4] transition-colors duration-200">
      {/* In-App Floating Notification Banner */}
      {activeNotifications.length > 0 && (
        <div className="fixed top-3 left-4 right-4 z-50 max-w-md mx-auto animate-fadeIn">
          {activeNotifications.slice(0, 1).map((notif) => (
            <div
              key={notif.id}
              className="bg-cozy-ivory dark:bg-darkSurface-card border border-cozy-gold/60 dark:border-darkSurface-border px-4 py-2.5 rounded-2xl shadow-cozy flex items-center justify-between"
            >
              <div className="flex items-center space-x-2.5">
                <span className="text-base">
                  {notif.type === 'celebration' ? '🎉' : notif.type === 'wisdom' ? '✨' : '💧'}
                </span>
                <div>
                  <div className="font-serif font-bold text-xs text-cozy-forestDark dark:text-cozy-ivory">
                    {notif.title}
                  </div>
                  <div className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted leading-tight">
                    {notif.message}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => notificationService.dismiss(notif.id)}
                className="text-cozy-brown/60 hover:text-cozy-forest p-1"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Universal Top Header with Live Clock & Back Button */}
      <TopBar
        showBack={currentTab !== 'home'}
        onBack={() => setCurrentTab('home')}
        title={
          currentTab === 'journey'
            ? 'My Journey'
            : currentTab === 'growth'
              ? 'Growth & Analytics'
              : currentTab === 'ai'
                ? 'AI Companion'
                : currentTab === 'profile'
                  ? 'My Profile'
                  : 'Cozy Vintage'
        }
      />

      {/* Main Pages Switcher */}
      <main className="min-h-screen">
        {currentTab === 'home' && (
          <HomePage
            user={user}
            challenge={challenge}
            currentRank={getCurrentRank()}
            hydration={hydration}
            subjects={subjects}
            habits={habits}
            quotes={quotes}
            pendingXp={pendingXp}
            claimedTodayXp={claimedTodayXp}
            lifetimeXp={lifetimeXp}
            streak={streak}
            onToggleHydration={handleToggleHydration}
            onUpdateSubjectTime={handleUpdateSubjectTime}
            onAddSubject={handleAddSubject}
            onUpdateSubjectTarget={handleUpdateSubjectTarget}
            onDeleteSubject={handleDeleteSubject}
            onToggleHabit={handleToggleHabit}
            onAddHabit={handleAddHabit}
            onDeleteHabit={handleDeleteHabit}
            onClaimXp={handleClaimXp}
            onNavigateTab={setCurrentTab}
          />
        )}

        {currentTab === 'journey' && (
          <JourneyPage
            userId={authSession?.id}
            challenge={challenge}
            rewards={rewards}
            habits={habits}
            lifetimeXp={lifetimeXp}
            currentStreak={streak}
            currentRank={getCurrentRank()}
            onClaimReward={handleClaimReward}
            onAddCustomReward={handleAddCustomReward}
            onBack={() => setCurrentTab('home')}
          />
        )}

        {currentTab === 'growth' && (
          <GrowthPage
            user={user}
            challenge={challenge}
            subjects={subjects}
            hydration={hydration}
            habits={habits}
            lifetimeXp={lifetimeXp}
            streak={streak}
            onBack={() => setCurrentTab('home')}
          />
        )}

        {currentTab === 'ai' && (
          <AICompanionPage
            userName={user.name}
            challengeDay={challenge.currentDay}
            totalStudyMinutes={totalStudyMinutes}
            completionRate={completionRate}
            onBack={() => setCurrentTab('home')}
          />
        )}

        {currentTab === 'profile' && (
          <ProfilePage
            user={user}
            userId={authSession?.id}
            challenge={challenge}
            currentRank={getCurrentRank()}
            lifetimeXp={lifetimeXp}
            streak={streak}
            habits={habits}
            subjects={subjects}
            hydration={hydration}
            rewards={rewards}
            onUpdateUser={handleUpdateUser}
            onResetAllData={handleResetAllData}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onBack={() => setCurrentTab('home')}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* 5-Section Bottom Navigation */}
      <BottomNavigation
        currentTab={currentTab}
        onSelectTab={(tab) => {
          sounds.playClick();
          haptic.light();
          setCurrentTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        pendingXp={pendingXp}
      />

      {/* Animated Congratulation Card */}
      <CelebrationCard
        celebration={celebration}
        onClose={() => setCelebration(null)}
      />
    </div>
  );
};
export default App;
