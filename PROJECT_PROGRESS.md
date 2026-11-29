# Project Progress — Cozy Vintage (Personal Discipline Tracker PWA)

> Last Updated: 2026-11-28

---

## 1. Current Position
* **Active Phase**: **ALL PHASES COMPLETED — LAUNCH READY**
* **Completed Phases**:
  * **Phase 1**: Offline Synchronization & Account Isolation (Step 18.14D — all 6 runtime tests passed).
  * **Phase 2**: Calendar & 120-Day Journey (`src/utils/dateUtils.ts`, `JourneyPage.tsx`, `getHabitLogsInRange()`).
  * **Phase 3**: Analytics & Weekly Reports (`GrowthPage.tsx` dynamic targets, 7-day habit consistency chart, data-backed 120-day report).
  * **Phase 4**: Milestones & Achievements (`App.tsx` offline-safe reward persistence + default reward preservation, `JourneyPage.tsx` Vault summary & Next-Rank progress bar).
  * **Phase 5**: Focus Mode & AI Discipline Coach (`StudyRoom.tsx` drift-free timer, `AICompanionPage.tsx` offline settings + markdown formatting, `aiService.ts` Gemini 2.5 defaults).
  * **Phase 6**: Performance, Security & Launch Testing (`vercel.json` security headers, dead-code/test-file cleanup, `npx tsc --noEmit` + `npm run build` PWA verification, end-to-end smoke check passed).
  * **Post-Launch Buddy & Consistency Upgrades (Completed)**:
    1. **1,000 Personal Quotes + Daily 10-Quote Non-Repeating Rotation** (`src/data/personalQuotes.json`, `src/utils/quoteUtils.ts`).
    2. **Device Notifications + Master ON/OFF Toggle** (`notificationService.ts`, `ProfilePage.tsx`, `App.tsx`) with 10-quote daily drip (`waking` / `24h`).
    3. **Daily Midnight (`Asia/Kolkata`) Auto-Reset** for hydration, study subjects, claimed today XP, and habits.
    4. **Habit Deadlines (`dueTime`)** with overdue indicators and deadline notifications (`DailyHabitsList.tsx`, `App.tsx`).
    5. **Expressive Avocado Buddy** (`CozyMascot.tsx`, `HomePage.tsx`) — larger, right-aligned, reacting live with laughing/happy/sad/angry/thirsty expressions.
    6. **Percentage-Based Hinglish Buddy Celebration Card** (`CelebrationCard.tsx`) & **Calendar Events Scheduler** (`JourneyPage.tsx`, `App.tsx`).

---

## 2. Completed Milestones

### Authentication & Cloud Sync
* Google OAuth via Supabase (`PKCE` flow, `persistSession: true`, OAuth param cleanup, bfcache handling in `src/pages/auth/AuthPage.tsx` and `src/services/supabase/supabaseClient.ts`).
* Supabase habit sync (`src/services/supabase/habitService.ts`) for `habit_categories`, `habits`, `habit_schedules` (daily, weekdays, selected weekdays, interval), and `habit_logs` (schedule-aware streaks).
* Cloud account reset RPC caller (`resetUserCloudData()` in `src/services/supabase/resetService.ts` invoking `reset_user_tracking_data`).

### Multi-Account Isolation (Dexie v1–v12)
* **v2–v10**: Added account-scoped stores (`userById`, `challengesByUser`, `hydrationByUser`, `subjectsByUser`, `rewardsByUser`, `chatMessagesByUser`, `dailyReportsByUser`, `aiSettingsByUser`).
* **v11**: Added `habitsByUser` (`[userId+id], userId, category`) with `.upgrade()` migrating only `habits` records that have a valid non-empty `userId`, leaving unowned legacy records untouched.
* **v12**: Added `pendingHabitSyncByUser` (`[userId+backupHabitId], userId, syncStatus`) via `PendingHabitSyncItem` in `src/types/index.ts`.
* Account-scoped `localStorage` keys (`cozy_lifetime_xp_${userId}`, `cozy_claimed_today_xp_${userId}`, `cozy_streak_${userId}`, `cozy_vintage_ai_settings_${userId}`).
* Silent `reset()` methods on `SoundEngine` and `HapticEngine`, `activeUserId` + `reset()` on `NotificationService`, and `speechService.stop()` integrated into `clearAccountState()`.
* Stale async load protection (`loadRequestIdRef`, `activeUserIdRef`, `isStale()`) in `src/app/App.tsx`.
* Atomic, pre-validated `handleImportBackup()` with compensating Dexie rollback on `localStorage` failure, account-switch guard, and post-import `syncPendingHabitQueue()` integration.
* `loadData()` runs `syncPendingHabitQueue(userId, isStale)` before `getHabits()` and merges any still-pending local habits without deleting unresolved queue entries.
* `handleResetAllData()` clears `pendingHabitSyncByUser` inside the same account-scoped Dexie transaction after `resetUserCloudData()`.

---

## 3. Database Changes

### IndexedDB (`CozyVintageDB` — Version 12, `src/services/database/db.ts`)
* **Account-Scoped Stores**: `userById`, `challengesByUser`, `hydrationByUser`, `subjectsByUser`, `habitsByUser`, `pendingHabitSyncByUser`, `rewardsByUser`, `chatMessagesByUser`, `dailyReportsByUser`, `aiSettingsByUser`.
* **Shared Store**: `quotes`.
* **Preserved Legacy Stores**: `user`, `challenges`, `hydration`, `subjects`, `habits`, `rewards`, `chatMessages`, `dailyReports`, `aiSettings`.

### Supabase Tables Referenced in Frontend
* Actively used by `src/services/supabase/habitService.ts`: `habit_categories`, `habits`, `habit_schedules`, `habit_logs`.
* Actively used by `src/services/supabase/resetService.ts`: `reset_user_tracking_data` RPC.
* *Note*: No `.sql` migration files are currently stored inside this repository.

---

## 4. Discrepancies & Remaining Technical Debt
1. **Tasks module**: No standalone `tasks` UI, Dexie store, or Supabase `tasks` service exists yet (study tracking is handled by `subjects` / `StudyRoom`).
2. **Supabase coverage**: Hydration, study subjects, challenges, rewards, profiles, notifications, and daily statistics are stored locally in Dexie/`localStorage` and are not yet synced to Supabase tables.
3. **Chat & Daily Reports stores**: `db.chatMessagesByUser` and `db.dailyReportsByUser` exist in Dexie v12, but `AICompanionPage.tsx` keeps messages in React state only and `GrowthPage.tsx` computes analytics dynamically in memory.
4. **Notification persistence**: `NotificationService` is an in-memory queue (`inAppQueue`) rather than persisted in Dexie or Supabase `reminders`.
5. **AI API keys**: `AICompanionPage.tsx` currently stores user-supplied Gemini/OpenAI keys in `localStorage` (`cozy_vintage_ai_settings_${userId}`) — to be reviewed in Phase 5.
6. **Backup fields**: `claimedTodayXp` and `streak` are exported in `handleExportBackup()` but intentionally not imported in `handleImportBackup()`.
7. **Cleanup**: Completed — removed temporary `hydration-test.json` and unused `migrateLocalHabits` import in `src/app/App.tsx`.

---

## 5. Pending Roadmap
* **Phase 1 (Completed)**: Offline Synchronization & Account Isolation (Step 18.14D — all 6 runtime tests passed).
* **Phase 2 (Completed)**: Calendar & 120-Day Journey (`src/utils/dateUtils.ts`, `JourneyPage.tsx`, `getHabitLogsInRange()`).
* **Phase 3 (Next)**: Improve Analytics & Weekly Reports (`GrowthPage.tsx`).
* **Phase 3 (Completed)**: Analytics & Weekly Reports (`GrowthPage.tsx`).
* **Phase 4 (Completed)**: Milestones & Achievements (`App.tsx`, `JourneyPage.tsx`).
* **Phase 5 (Completed)**: Focus Mode & AI Discipline Coach (`StudyRoom.tsx`, `AICompanionPage.tsx`, `aiService.ts`).
* **Phase 6 (Completed)**: Performance, Security & Launch Testing (`vercel.json`, cleanup, production PWA build).
