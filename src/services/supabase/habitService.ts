
import { supabase } from '../../lib/supabase';
import { db } from '../database/db';
import type { HabitItem, PendingHabitSyncItem } from '../../types';

// Get the currently authenticated user's ID.
// Never accept a user ID directly from the frontend.
export async function getCurrentUserId(): Promise<string> {
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
        throw new Error('User is not authenticated.');
    }

    return data.user.id;
}

// Convert frontend frequency into database schedule format.
function getScheduleData(
    frequency: HabitItem['frequency'],
    selectedDays?: number[],
    intervalDays?: number
) {
    if (frequency === 'daily') {
        return {
            schedule_type: 'daily',
            weekdays: [],
            interval_days: null,
        };
    }

    if (frequency === 'weekdays') {
        return {
            schedule_type: 'selected_days',
            weekdays: [1, 2, 3, 4, 5],
            interval_days: null,
        };
    }

    if (selectedDays && selectedDays.length > 0) {
        return {
            schedule_type: 'selected_days',
            weekdays: [...new Set(selectedDays)],
            interval_days: null,
        };
    }

    if (intervalDays && intervalDays > 0) {
        return {
            schedule_type: 'interval',
            weekdays: [],
            interval_days: intervalDays,
        };
    }

    throw new Error(
        'Custom schedules require selected weekdays or a valid interval.'
    );
}

// Find or create the user's habit category.
async function getOrCreateCategory(
    userId: string,
    category: HabitItem['category']
): Promise<string> {
    const { data, error } = await supabase
        .from('habit_categories')
        .upsert(
            {
                user_id: userId,
                name: category,
            },
            {
                onConflict: 'user_id,name',
            }
        )
        .select('id')
        .single();

    if (error) {
        throw new Error(`Category error: ${error.message}`);
    }

    return data.id;
}

// Create a new habit and its schedule (or idempotently sync when an ID is supplied).
export async function createHabit(
    habit: Pick<
        HabitItem,
        'name' | 'category' | 'frequency' | 'xp' | 'icon'
    > & {
        id?: string;
        description?: string;
        targetValue?: string;
        selectedDays?: number[];
        intervalDays?: number;
        startsOn?: string;
    }
): Promise<HabitItem> {
    const userId = await getCurrentUserId();

    const scheduleData = getScheduleData(
        habit.frequency,
        habit.selectedDays,
        habit.intervalDays
    );

    let createdHabit: {
        id: string;
        name: string;
        description: string | null;
        target_value: string | null;
        xp: number;
        icon: string;
        created_at: string;
    } | null = null;
    let habitAlreadyExisted = false;

    if (habit.id) {
        const { data: existingHabit, error: lookupError } = await supabase
            .from('habits')
            .select('id, name, description, target_value, xp, icon, created_at')
            .eq('id', habit.id)
            .eq('user_id', userId)
            .maybeSingle();

        if (lookupError) {
            throw new Error(`Habit lookup failed: ${lookupError.message}`);
        }

        if (existingHabit) {
            createdHabit = existingHabit;
            habitAlreadyExisted = true;
        }
    }

    if (!createdHabit) {
        const categoryId = await getOrCreateCategory(
            userId,
            habit.category
        );

        const insertPayload: Record<string, unknown> = {
            user_id: userId,
            category_id: categoryId,
            name: habit.name,
            description: habit.description ?? null,
            target_value: habit.targetValue ?? null,
            xp: habit.xp,
            icon: habit.icon,
        };

        if (habit.id) {
            insertPayload.id = habit.id;
        }

        const { data: insertedHabit, error: habitError } = await supabase
            .from('habits')
            .insert(insertPayload)
            .select()
            .single();

        if (habitError) {
            throw new Error(`Habit creation failed: ${habitError.message}`);
        }

        createdHabit = insertedHabit;
    }

    const guaranteedHabit = createdHabit!;

    const { data: existingSchedules, error: scheduleLookupError } = await supabase
        .from('habit_schedules')
        .select('id, starts_on')
        .eq('habit_id', guaranteedHabit.id)
        .eq('user_id', userId)
        .limit(2);

    if (scheduleLookupError) {
        if (!habitAlreadyExisted) {
            await supabase
                .from('habits')
                .delete()
                .eq('id', guaranteedHabit.id)
                .eq('user_id', userId);
        }

        throw new Error(`Schedule lookup failed: ${scheduleLookupError.message}`);
    }

    if (existingSchedules && existingSchedules.length > 1) {
        throw new Error(
            `Duplicate schedule rows detected for habit ${guaranteedHabit.id}. Resolve duplicate schedule rows before syncing.`
        );
    }

    let resolvedStartsOn: string | undefined = habit.startsOn;

    if (existingSchedules && existingSchedules.length > 0) {
        const scheduleUpdatePayload: Record<string, unknown> = {
            ...scheduleData,
        };
        if (habit.startsOn) {
            scheduleUpdatePayload.starts_on = habit.startsOn;
        }

        const { data: updatedSchedule, error: scheduleUpdateError } = await supabase
            .from('habit_schedules')
            .update(scheduleUpdatePayload)
            .eq('id', existingSchedules[0].id)
            .eq('user_id', userId)
            .select('starts_on')
            .single();

        if (scheduleUpdateError) {
            if (!habitAlreadyExisted) {
                await supabase
                    .from('habits')
                    .delete()
                    .eq('id', guaranteedHabit.id)
                    .eq('user_id', userId);
            }

            throw new Error(`Schedule update failed: ${scheduleUpdateError.message}`);
        }

        resolvedStartsOn = updatedSchedule?.starts_on ?? existingSchedules[0].starts_on ?? habit.startsOn;
    } else {
        const scheduleInsertPayload: Record<string, unknown> = {
            user_id: userId,
            habit_id: guaranteedHabit.id,
            ...scheduleData,
        };
        if (habit.startsOn) {
            scheduleInsertPayload.starts_on = habit.startsOn;
        }

        const { data: insertedSchedule, error: scheduleInsertError } = await supabase
            .from('habit_schedules')
            .insert(scheduleInsertPayload)
            .select('starts_on')
            .single();

        if (scheduleInsertError) {
            if (!habitAlreadyExisted) {
                await supabase
                    .from('habits')
                    .delete()
                    .eq('id', guaranteedHabit.id)
                    .eq('user_id', userId);
            }

            throw new Error(`Schedule creation failed: ${scheduleInsertError.message}`);
        }

        resolvedStartsOn = insertedSchedule?.starts_on ?? habit.startsOn;
    }

    return {
        id: guaranteedHabit.id,
        name: guaranteedHabit.name,
        category: habit.category,
        description: guaranteedHabit.description ?? '',
        frequency: habit.frequency,
        selectedDays: habit.selectedDays,
        intervalDays: habit.intervalDays,
        startsOn: resolvedStartsOn ?? undefined,
        targetValue: guaranteedHabit.target_value ?? '',
        isCompleted: false,
        streak: 0,
        xp: guaranteedHabit.xp,
        icon: guaranteedHabit.icon,
        createdAt: guaranteedHabit.created_at,
    };
}


// Get today's date in the browser's local timezone.
function getLocalDateString(): string {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

export async function getHabits(): Promise<HabitItem[]> {
  const userId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('habits')
    .select(`
      id,
      name,
      description,
      target_value,
      xp,
      icon,
      created_at,
      category_id,
      habit_categories (name),
      habit_schedules (
        schedule_type,
        weekdays,
        interval_days,
        starts_on
      )
    `)
    .eq('user_id', userId)
    .is('archived_at', null)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch habits: ${error.message}`);
  }

  if (!data || data.length === 0) {
    return [];
  }

  const habitIds = data.map((habit) => habit.id);

  // Fetch completion history for these habits
  const { data: logs, error: logsError } = await supabase
    .from('habit_logs')
    .select('habit_id, log_date, status')
    .eq('user_id', userId)
    .in('habit_id', habitIds)
    .eq('status', 'completed')
    .order('log_date', { ascending: false });

  if (logsError) {
    throw new Error(`Failed to fetch habit logs: ${logsError.message}`);
  }

  const today = getLocalDateString();

  // Group completed dates by habit
  const completedDates = new Map<string, Set<string>>();

  for (const log of logs ?? []) {
    if (!completedDates.has(log.habit_id)) {
      completedDates.set(log.habit_id, new Set());
    }

    completedDates.get(log.habit_id)!.add(log.log_date);
  }

  // Calculate schedule-aware streak
  function calculateStreak(habitId: string, schedule: any): number {
    const dates = completedDates.get(habitId);

    if (!dates || dates.size === 0 || !schedule) return 0;

    const startDate = schedule.starts_on;

    if (!startDate) return 0;

    // Check whether a particular date is a scheduled day.
    function isScheduledDate(dateString: string): boolean {
      const date = new Date(`${dateString}T00:00:00Z`);

      if (schedule.schedule_type === 'daily') {
        return true;
      }

      if (schedule.schedule_type === 'selected_days') {
        const weekdays = (schedule.weekdays ?? []).map(Number);
        return weekdays.includes(date.getUTCDay());
      }

      if (schedule.schedule_type === 'interval') {
        const start = new Date(`${startDate}T00:00:00Z`);

        const difference =
          Math.floor((date.getTime() - start.getTime()) / 86400000);

        if (difference < 0) return false;

        return difference % schedule.interval_days === 0;
      }

      return false;
    }

    // If today's scheduled habit is not completed yet,
    // allow the previous scheduled completion to maintain the streak.
    let currentDate = today;

    if (
      isScheduledDate(today) &&
      !dates.has(today)
    ) {
      const previousDate = new Date(`${today}T00:00:00Z`);
      previousDate.setUTCDate(previousDate.getUTCDate() - 1);
      currentDate = previousDate.toISOString().slice(0, 10);
    }

    let streak = 0;

    while (currentDate >= startDate) {
      if (isScheduledDate(currentDate)) {
        if (!dates.has(currentDate)) {
          break;
        }

        streak++;
      }

      const previousDate = new Date(`${currentDate}T00:00:00Z`);
      previousDate.setUTCDate(previousDate.getUTCDate() - 1);

      currentDate = previousDate.toISOString().slice(0, 10);
    }

    return streak;
  }

  return (data as any[]).map((habit: any) => {
    const schedule = Array.isArray(habit.habit_schedules)
      ? habit.habit_schedules[0]
      : habit.habit_schedules;

    const category = Array.isArray(habit.habit_categories)
      ? habit.habit_categories[0]?.name
      : habit.habit_categories?.name;

    let frequency: HabitItem['frequency'] = 'daily';

    if (schedule?.schedule_type === 'selected_days') {
      const weekdays = [1, 2, 3, 4, 5];

      const savedDays = (schedule.weekdays ?? [])
        .map(Number)
        .sort((a: number, b: number) => a - b);

      const isWeekdays =
        savedDays.length === weekdays.length &&
        savedDays.every(
          (day: number, index: number) => day === weekdays[index]
        );

      frequency = isWeekdays ? 'weekdays' : 'custom';
    } else if (schedule?.schedule_type === 'interval') {
      frequency = 'custom';
    }

    const dates = completedDates.get(habit.id);

    return {
      id: habit.id,
      name: habit.name,
      category: category ?? 'lifestyle',
      description: habit.description ?? '',
      frequency,
      selectedDays:
        schedule?.schedule_type === 'selected_days'
          ? (schedule.weekdays ?? []).map(Number)
          : undefined,
      intervalDays:
        schedule?.schedule_type === 'interval'
          ? schedule.interval_days ?? undefined
          : undefined,
      startsOn: schedule?.starts_on ?? undefined,
      targetValue: habit.target_value ?? '',
      isCompleted: dates?.has(today) ?? false,
      streak: calculateStreak(habit.id, schedule),
      xp: habit.xp,
      icon: habit.icon,
      createdAt: habit.created_at,
    };
  });
}

// Fetch completed habit IDs grouped by YYYY-MM-DD log_date within an inclusive date range.
export async function getHabitLogsInRange(
  startDate: string,
  endDate: string
): Promise<Record<string, string[]>> {
  const userId = await getCurrentUserId();

  const { data, error } = await supabase
    .from('habit_logs')
    .select('habit_id, log_date')
    .eq('user_id', userId)
    .eq('status', 'completed')
    .gte('log_date', startDate)
    .lte('log_date', endDate);

  if (error) {
    throw new Error(`Failed to fetch habit logs range: ${error.message}`);
  }

  const byDate: Record<string, string[]> = {};
  for (const row of data ?? []) {
    if (!byDate[row.log_date]) {
      byDate[row.log_date] = [];
    }
    if (!byDate[row.log_date].includes(row.habit_id)) {
      byDate[row.log_date].push(row.habit_id);
    }
  }

  return byDate;
}

// Mark a habit as completed or undo today's completion.
export async function toggleHabitCompletion(
    habitId: string,
    isCompleted: boolean,
    logDate: string = getLocalDateString()
): Promise<void> {
    const userId = await getCurrentUserId();

    if (isCompleted) {
        const { error } = await supabase
            .from('habit_logs')
            .upsert(
                {
                    user_id: userId,
                    habit_id: habitId,
                    log_date: logDate,
                    status: 'completed',
                    completed_at: new Date().toISOString(),
                },
                {
                    onConflict: 'habit_id,log_date',
                }
            );

        if (error) {
            throw new Error(`Habit completion failed: ${error.message}`);
        }
    } else {
        const { error } = await supabase
            .from('habit_logs')
            .delete()
            .eq('user_id', userId)
            .eq('habit_id', habitId)
            .eq('log_date', logDate)
            .eq('status', 'completed');

        if (error) {
            throw new Error(`Undo completion failed: ${error.message}`);
        }
    }
}



export async function archiveHabit(habitId: string): Promise<void> {
    const userId = await getCurrentUserId();

    const { error } = await supabase
        .from('habits')
        .update({
            archived_at: new Date().toISOString(),
        })
        .eq('id', habitId)
        .eq('user_id', userId)
        .is('archived_at', null);

    if (error) {
        throw new Error(`Habit archiving failed: ${error.message}`);
    }
}


/**
 * Migrates existing local habits to Supabase.
 * Existing remote habits with matching names are not duplicated.
 */
export async function migrateLocalHabits(
    localHabits: HabitItem[]
): Promise<HabitItem[]> {
    const userId = await getCurrentUserId();

    const { data: existingHabits, error } = await supabase
        .from('habits')
        .select('name')
        .eq('user_id', userId)
        .is('archived_at', null);

    if (error) {
        throw new Error(`Could not check existing habits: ${error.message}`);
    }

    const existingNames = new Set(
        (existingHabits ?? []).map((habit) => habit.name.trim().toLowerCase())
    );

    for (const habit of localHabits) {
        const normalizedName = habit.name.trim().toLowerCase();

        if (existingNames.has(normalizedName)) {
            continue;
        }

        await createHabit({
            name: habit.name,
            category: habit.category,
            frequency: habit.frequency,
            xp: habit.xp,
            icon: habit.icon,
            description: habit.description,
            targetValue: habit.targetValue,
        });

        existingNames.add(normalizedName);
    }

    return await getHabits();
}

export interface HabitSyncQueueResult {
    total: number;
    syncedCount: number;
    failedCount: number;
    abortedDueToAccountSwitch: boolean;
}

const inFlightSyncByUser = new Map<string, Promise<HabitSyncQueueResult>>();

async function isActiveAccountValid(
    expectedUserId: string,
    isStale?: () => boolean
): Promise<boolean> {
    if (isStale?.()) {
        return false;
    }

    try {
        const currentUserId = await getCurrentUserId();
        if (isStale?.()) {
            return false;
        }
        return currentUserId === expectedUserId;
    } catch {
        return false;
    }
}

async function runPendingHabitSync(
    userId: string,
    isStale?: () => boolean
): Promise<HabitSyncQueueResult> {
    if (!(await isActiveAccountValid(userId, isStale))) {
        return {
            total: 0,
            syncedCount: 0,
            failedCount: 0,
            abortedDueToAccountSwitch: true,
        };
    }

    const pendingItems = await db.pendingHabitSyncByUser
        .where('userId')
        .equals(userId)
        .toArray();

    const result: HabitSyncQueueResult = {
        total: pendingItems.length,
        syncedCount: 0,
        failedCount: 0,
        abortedDueToAccountSwitch: false,
    };

    for (const item of pendingItems) {
        if (!(await isActiveAccountValid(userId, isStale))) {
            result.abortedDueToAccountSwitch = true;
            break;
        }

        try {
            let needsCompletionAfterCreate = item.needsCompletionSync;
            let activeStatus: PendingHabitSyncItem['syncStatus'] | 'done' = item.syncStatus;

            if (activeStatus === 'pending_create' || activeStatus === 'failed') {
                const syncedCloudHabit = await createHabit({
                    id: item.cloudHabitId,
                    name: item.habit.name,
                    category: item.habit.category,
                    frequency: item.habit.frequency,
                    selectedDays: item.habit.selectedDays,
                    intervalDays: item.habit.intervalDays,
                    startsOn: item.habit.startsOn,
                    xp: item.habit.xp,
                    icon: item.habit.icon,
                    description: item.habit.description,
                    targetValue: item.habit.targetValue,
                });

                let itemStillExists = false;

                await db.transaction(
                    'rw',
                    [db.habitsByUser, db.pendingHabitSyncByUser],
                    async () => {
                        const latestQueueItem = await db.pendingHabitSyncByUser.get([
                            userId,
                            item.backupHabitId,
                        ]);

                        if (!latestQueueItem) {
                            return;
                        }

                        itemStillExists = true;
                        needsCompletionAfterCreate = latestQueueItem.needsCompletionSync;

                        const existingCloudLocal = await db.habitsByUser.get([
                            userId,
                            syncedCloudHabit.id,
                        ]);
                        const existingBackupLocal =
                            latestQueueItem.backupHabitId !== syncedCloudHabit.id
                                ? await db.habitsByUser.get([userId, latestQueueItem.backupHabitId])
                                : undefined;
                        const existingLocal = existingCloudLocal ?? existingBackupLocal;

                        const reconciledHabit: HabitItem = {
                            ...syncedCloudHabit,
                            isCompleted:
                                existingLocal?.isCompleted ?? latestQueueItem.habit.isCompleted,
                            streak: existingLocal?.streak ?? latestQueueItem.habit.streak,
                            userId,
                        };

                        if (latestQueueItem.backupHabitId !== syncedCloudHabit.id) {
                            await db.habitsByUser.delete([userId, latestQueueItem.backupHabitId]);
                        }
                        await db.habitsByUser.put(reconciledHabit);

                        if (latestQueueItem.needsCompletionSync) {
                            await db.pendingHabitSyncByUser.put({
                                ...latestQueueItem,
                                cloudHabitId: syncedCloudHabit.id,
                                syncStatus: 'pending_completion',
                                lastError: undefined,
                                updatedAt: new Date().toISOString(),
                            });
                            activeStatus = 'pending_completion';
                        } else {
                            await db.pendingHabitSyncByUser.delete([
                                userId,
                                latestQueueItem.backupHabitId,
                            ]);
                            activeStatus = 'done';
                        }
                    }
                );

                if (!itemStillExists) {
                    continue;
                }
            }

            if (activeStatus === 'pending_completion' && needsCompletionAfterCreate) {
                if (!(await isActiveAccountValid(userId, isStale))) {
                    result.abortedDueToAccountSwitch = true;
                    break;
                }

                const itemBeforeCompletion = await db.pendingHabitSyncByUser.get([
                    userId,
                    item.backupHabitId,
                ]);

                if (!itemBeforeCompletion || !itemBeforeCompletion.needsCompletionSync) {
                    continue;
                }

                await toggleHabitCompletion(
                    itemBeforeCompletion.cloudHabitId,
                    true,
                    itemBeforeCompletion.syncDate
                );

                await db.transaction(
                    'rw',
                    [db.habitsByUser, db.pendingHabitSyncByUser],
                    async () => {
                        const latestQueueItem = await db.pendingHabitSyncByUser.get([
                            userId,
                            item.backupHabitId,
                        ]);

                        if (!latestQueueItem) {
                            return;
                        }

                        const existingCloudLocal = await db.habitsByUser.get([
                            userId,
                            latestQueueItem.cloudHabitId,
                        ]);
                        const existingBackupLocal =
                            latestQueueItem.backupHabitId !== latestQueueItem.cloudHabitId
                                ? await db.habitsByUser.get([userId, latestQueueItem.backupHabitId])
                                : undefined;
                        const baseHabit =
                            existingCloudLocal ?? existingBackupLocal ?? latestQueueItem.habit;

                        if (latestQueueItem.backupHabitId !== latestQueueItem.cloudHabitId) {
                            await db.habitsByUser.delete([userId, latestQueueItem.backupHabitId]);
                        }

                        await db.habitsByUser.put({
                            ...baseHabit,
                            id: latestQueueItem.cloudHabitId,
                            isCompleted: true,
                            userId,
                        });

                        await db.pendingHabitSyncByUser.delete([
                            userId,
                            latestQueueItem.backupHabitId,
                        ]);
                    }
                );
            }

            result.syncedCount++;
        } catch (error) {
            if (!(await isActiveAccountValid(userId, isStale))) {
                result.abortedDueToAccountSwitch = true;
                break;
            }

            const message = error instanceof Error ? error.message : String(error);
            const currentItem = await db.pendingHabitSyncByUser.get([
                userId,
                item.backupHabitId,
            ]);

            if (currentItem) {
                await db.pendingHabitSyncByUser.put({
                    ...currentItem,
                    syncStatus: 'failed',
                    lastError: message,
                    updatedAt: new Date().toISOString(),
                });
            }

            result.failedCount++;
        }
    }

    return result;
}

export async function syncPendingHabitQueue(
    userId: string,
    isStale?: () => boolean
): Promise<HabitSyncQueueResult> {
    const existingRun = inFlightSyncByUser.get(userId);
    if (existingRun) {
        return existingRun;
    }

    const syncPromise = runPendingHabitSync(userId, isStale);
    inFlightSyncByUser.set(userId, syncPromise);

    try {
        return await syncPromise;
    } finally {
        if (inFlightSyncByUser.get(userId) === syncPromise) {
            inFlightSyncByUser.delete(userId);
        }
    }
}
