
import { supabase } from '../../lib/supabase';
import type { HabitItem } from '../../types';

// Get the currently authenticated user's ID.
// Never accept a user ID directly from the frontend.
async function getCurrentUserId(): Promise<string> {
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

// Create a new habit and its schedule.
export async function createHabit(
    habit: Pick<
        HabitItem,
        'name' | 'category' | 'frequency' | 'xp' | 'icon'
    > & {
        description?: string;
        targetValue?: string;
        selectedDays?: number[];
        intervalDays?: number;
    }
): Promise<HabitItem> {
    const userId = await getCurrentUserId();

    const categoryId = await getOrCreateCategory(
        userId,
        habit.category
    );

    const { data: createdHabit, error: habitError } = await supabase
        .from('habits')
        .insert({
            user_id: userId,
            category_id: categoryId,
            name: habit.name,
            description: habit.description ?? null,
            target_value: habit.targetValue ?? null,
            xp: habit.xp,
            icon: habit.icon,
        })
        .select()
        .single();

    if (habitError) {
        throw new Error(`Habit creation failed: ${habitError.message}`);
    }

    const scheduleData = getScheduleData(
        habit.frequency,
        habit.selectedDays,
        habit.intervalDays
    );

    const { error: scheduleError } = await supabase
        .from('habit_schedules')
        .insert({
            user_id: userId,
            habit_id: createdHabit.id,
            ...scheduleData,
        });

    if (scheduleError) {
        // Roll back the habit if its schedule could not be created.
        await supabase
            .from('habits')
            .delete()
            .eq('id', createdHabit.id);

        throw new Error(`Schedule creation failed: ${scheduleError.message}`);
    }

    return {
        id: createdHabit.id,
        name: createdHabit.name,
        category: habit.category,
        description: createdHabit.description ?? '',
        frequency: habit.frequency,
        targetValue: createdHabit.target_value ?? '',
        isCompleted: false,
        streak: 0,
        xp: createdHabit.xp,
        icon: createdHabit.icon,
        createdAt: createdHabit.created_at,
    };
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
      habit_categories (
        name
      ),
      habit_schedules (
        schedule_type,
        weekdays,
        interval_days
      )
    `)
        .eq('user_id', userId)
        .is('archived_at', null)
        .order('created_at', { ascending: true });

    if (error) {
        throw new Error(`Failed to fetch habits: ${error.message}`);
    }

    return (data ?? []).map((habit: any) => {
        const schedule = Array.isArray(habit.habit_schedules)
            ? habit.habit_schedules[0]
            : habit.habit_schedules;

        const category = Array.isArray(habit.habit_categories)
            ? habit.habit_categories[0]?.name
            : habit.habit_categories?.name;

        let frequency: HabitItem['frequency'] = 'daily';

        if (schedule?.schedule_type === 'selected_days') {
            frequency = 'custom';
        } else if (schedule?.schedule_type === 'interval') {
            frequency = 'custom';
        }

        return {
            id: habit.id,
            name: habit.name,
            category: category ?? 'lifestyle',
            description: habit.description ?? '',
            frequency,
            targetValue: habit.target_value ?? '',
            isCompleted: false,
            streak: 0,
            xp: habit.xp,
            icon: habit.icon,
            createdAt: habit.created_at,
        };
    });
}


// Get today's date in the browser's local timezone.
function getLocalDateString(): string {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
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
