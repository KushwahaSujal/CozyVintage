import React, { useState } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Sparkles,
  Dumbbell,
  BookMarked,
  Users,
  Smartphone,
  Gamepad2,
  Flame,
  Award,
  Clock,
} from 'lucide-react';
import { sounds } from '../../services/audio/soundEffects';
import { haptic } from '../../services/haptic/hapticFeedback';
import { fireGoldenSparkles } from '../../utils/confetti';
import {
  formatHHMM12Hour,
  getNowISTMinutes,
  parseTimeToMinutes,
} from '../../utils/dateUtils';
import type { HabitItem } from '../../types';

interface DailyHabitsListProps {
  habits: HabitItem[];
  onToggleHabit: (id: string) => void;
  onAddHabit: (habit: HabitItem) => void;
  onDeleteHabit: (id: string) => void;
}

const isHabitScheduledToday = (habit: HabitItem): boolean => {
  const today = new Date();
  const todayDay = today.getDay();

  // Daily habits are always scheduled
  if (habit.frequency === 'daily') {
    return true;
  }


  // Monday to Friday
  if (habit.frequency === 'weekdays') {
    return todayDay >= 1 && todayDay <= 5;
  }

  // Custom selected weekdays
  if (
    habit.selectedDays &&
    habit.selectedDays.length > 0
  ) {
    return habit.selectedDays.includes(todayDay);
  }

  // Custom interval schedule
  if (habit.intervalDays && habit.intervalDays > 0) {
    const startDateString =
      habit.startsOn ??
      (() => {
        const date = new Date(habit.createdAt);
        return [
          date.getFullYear(),
          String(date.getMonth() + 1).padStart(2, '0'),
          String(date.getDate()).padStart(2, '0'),
        ].join('-');
      })();

    const [year, month, day] = startDateString
      .split('-')
      .map(Number);

    const startDate = Date.UTC(year, month - 1, day);

    const todayDate = Date.UTC(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    );

    const differenceInDays =
      Math.floor((todayDate - startDate) / 86400000);

    if (differenceInDays < 0) return false;

    return differenceInDays % habit.intervalDays === 0;
  }

  return false;
};

export const DailyHabitsList: React.FC<DailyHabitsListProps> = ({
  habits,
  onToggleHabit,
  onAddHabit,
  onDeleteHabit,
}) => {
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [newHabitName, setNewHabitName] = useState<string>('');
  const [newHabitCategory, setNewHabitCategory] = useState<HabitItem['category']>('lifestyle');
  const [newHabitTarget, setNewHabitTarget] = useState<string>('20 mins');
  const [newHabitXp, setNewHabitXp] = useState<number>(15);

  const [newHabitFrequency, setNewHabitFrequency] = useState<HabitItem['frequency']>('daily');
  const [newHabitSelectedDays, setNewHabitSelectedDays] = useState<number[]>([]);
  const [newHabitIntervalDays, setNewHabitIntervalDays] = useState<number>(2);

  // Used to distinguish custom selected weekdays from an interval schedule
  const [newHabitCustomType, setNewHabitCustomType] = useState<'selected_days' | 'interval'>('selected_days');
  const [newHabitDueTime, setNewHabitDueTime] = useState<string>('');

  const handleToggle = (habit: HabitItem) => {
    if (!habit.isCompleted) {
      sounds.playClick();
      haptic.medium();
      fireGoldenSparkles();
    } else {
      sounds.playClick();
      haptic.light();
    }
    onToggleHabit(habit.id);
  };

  const handleCreateHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;

    // Validate custom selected days
    if (
      newHabitFrequency === 'custom' &&
      newHabitCustomType === 'selected_days' &&
      newHabitSelectedDays.length === 0
    ) {
      alert('Please select at least one day.');
      return;
    }

    const item: HabitItem = {
      id: `h_${Date.now()}`,
      name: newHabitName.trim(),
      category: newHabitCategory,

      frequency: newHabitFrequency,

      selectedDays:
        newHabitFrequency === 'custom' &&
          newHabitCustomType === 'selected_days'
          ? newHabitSelectedDays
          : undefined,

      intervalDays:
        newHabitFrequency === 'custom' &&
          newHabitCustomType === 'interval'
          ? newHabitIntervalDays
          : undefined,

      targetValue: newHabitTarget,
      dueTime: newHabitDueTime.trim() || undefined,
      isCompleted: false,
      streak: 1,
      xp: newHabitXp,
      icon: 'Sparkles',
      createdAt: new Date().toISOString(),
    };

    onAddHabit(item);

    // Reset form
    setNewHabitName('');
    setNewHabitCategory('lifestyle');
    setNewHabitTarget('20 mins');
    setNewHabitXp(15);
    setNewHabitFrequency('daily');
    setNewHabitSelectedDays([]);
    setNewHabitIntervalDays(2);
    setNewHabitCustomType('selected_days');
    setNewHabitDueTime('');

    setShowAddModal(false);

    sounds.playFanfare();
    haptic.celebrate();
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'fitness':
        return <Dumbbell size={16} />;
      case 'lifestyle':
        return <BookMarked size={16} />;
      case 'mindset':
        return <Sparkles size={16} />;
      case 'discipline':
        return <Smartphone size={16} />;
      default:
        return <Award size={16} />;
    }
  };

  const todaysHabits = habits.filter(isHabitScheduledToday);
  const completedCount = todaysHabits.filter((h) => h.isCompleted).length;

  return (
    <div className="bg-cozy-parchment/65 dark:bg-darkSurface-card border border-cozy-gold/30 dark:border-darkSurface-border rounded-3xl p-5 shadow-cozy transition-all">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory flex items-center gap-1.5">
            Daily Missions & Habits
            <span className="text-[11px] font-sans bg-cozy-sage/20 text-cozy-sageDark dark:text-cozy-sage px-2 py-0.5 rounded-full font-semibold">
              {completedCount} / {todaysHabits.length} Done
            </span>
          </h3>
          <p className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted">
            Custom disciplines to cultivate your lifestyle
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            setShowAddModal(true);
          }}
          className="bg-cozy-forest hover:bg-cozy-forestDark text-white p-2 rounded-xl shadow-sm flex items-center gap-1 text-xs font-semibold"
        >
          <Plus size={15} />
          <span className="hidden sm:inline">Add Habit</span>
        </button>
      </div>

      {/* Habit Items Grid / List */}
      <div className="space-y-2.5">
        {todaysHabits.map((habit) => (
          <div
            key={habit.id}
            className={`group p-3 rounded-2xl border transition-all duration-200 flex items-center justify-between ${habit.isCompleted
                ? 'bg-cozy-sage/15 dark:bg-cozy-sage/20 border-cozy-sage/60 dark:border-cozy-sage/40'
                : 'bg-cozy-ivory/80 dark:bg-darkSurface-bg/70 border-cozy-gold/25 dark:border-darkSurface-border hover:border-cozy-gold/50'
              }`}
          >
            {/* Left toggle & info */}
            <div
              className="flex items-center space-x-3 cursor-pointer flex-1"
              onClick={() => handleToggle(habit)}
            >
              <div
                className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-all ${habit.isCompleted
                    ? 'bg-cozy-forest text-white border-cozy-forest'
                    : 'border-cozy-gold/50 bg-white/70 dark:bg-darkSurface-card'
                  }`}
              >
                {habit.isCompleted && <Check size={14} strokeWidth={3} />}
              </div>

              <div>
                <div
                  className={`text-xs font-semibold font-serif transition-colors ${habit.isCompleted
                      ? 'line-through text-cozy-brown/70 dark:text-darkSurface-textMuted'
                      : 'text-cozy-forestDark dark:text-cozy-ivory'
                    }`}
                >
                  {habit.name}
                </div>
                <div className="text-[10px] text-cozy-brown/80 dark:text-darkSurface-textMuted flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-0.5 text-cozy-gold">
                    {getCategoryIcon(habit.category)} {habit.targetValue || 'Daily'}
                  </span>
                  {habit.dueTime && (() => {
                    const dueMins = parseTimeToMinutes(habit.dueTime);
                    const isOverdue = !habit.isCompleted && dueMins !== null && getNowISTMinutes() > dueMins;
                    return (
                      <span
                        className={`flex items-center gap-0.5 font-medium ${
                          isOverdue
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-cozy-brown dark:text-darkSurface-textMuted'
                        }`}
                      >
                        <Clock size={10} />
                        {isOverdue
                          ? `Overdue (${formatHHMM12Hour(habit.dueTime)})`
                          : `By ${formatHHMM12Hour(habit.dueTime)}`}
                      </span>
                    );
                  })()}
                  {habit.streak > 0 && (
                    <span className="flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-medium">
                      <Flame size={10} className="fill-amber-600" /> {habit.streak}d streak
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right side: XP badge & delete */}
            <div className="flex items-center space-x-2">
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${habit.isCompleted
                    ? 'bg-cozy-sage/30 text-cozy-sageDark dark:text-cozy-sage'
                    : 'bg-cozy-gold/15 text-cozy-gold'
                  }`}
              >
                +{habit.xp} XP
              </span>

              <button
                type="button"
                onClick={() => onDeleteHabit(habit.id)}
                title="Remove habit"
                className="opacity-0 group-hover:opacity-100 text-cozy-brown/40 hover:text-red-500 transition-opacity p-1"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Habit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateHabit}
            className="bg-cozy-ivory dark:bg-darkSurface-card border border-cozy-gold rounded-3xl p-6 max-w-sm w-full shadow-cozy-lg animate-fadeIn"
          >
            <h4 className="font-serif font-bold text-lg text-cozy-forest dark:text-cozy-ivory mb-2">
              Add New Custom Habit
            </h4>

            <div className="space-y-3 mb-4">
              <div>
                <label className="text-xs font-semibold">Habit Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Read 10 Pages of Novel"
                  value={newHabitName}
                  onChange={(e) => setNewHabitName(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold">Category</label>
                <select
                  value={newHabitCategory}
                  onChange={(e) => setNewHabitCategory(e.target.value as HabitItem['category'])}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                >
                  <option value="mindset">Mindset & Prayer</option>
                  <option value="fitness">Fitness & Health</option>
                  <option value="lifestyle">Lifestyle & Reading</option>
                  <option value="discipline">Discipline & Screen Time</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold">Target / Unit</label>
                  <input
                    type="text"
                    placeholder="e.g. 30 mins"
                    value={newHabitTarget}
                    onChange={(e) => setNewHabitTarget(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold">XP Reward</label>
                  <input
                    type="number"
                    value={newHabitXp}
                    onChange={(e) => setNewHabitXp(parseInt(e.target.value, 10) || 10)}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold">Complete By (Optional Deadline)</label>
                <input
                  type="time"
                  value={newHabitDueTime}
                  onChange={(e) => setNewHabitDueTime(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                />
              </div>

              {/* Habit Schedule */}
              <div className="space-y-3 pt-1">
                <label className="block text-xs font-semibold">
                  Habit Schedule
                </label>

                <select
                  value={newHabitFrequency}
                  onChange={(e) =>
                    setNewHabitFrequency(e.target.value as HabitItem['frequency'])
                  }
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                >
                  <option value="daily">Every Day</option>
                  <option value="weekdays">Weekdays (Monday - Friday)</option>
                  <option value="custom">Custom Schedule</option>
                </select>

                {newHabitFrequency === 'custom' && (
                  <div className="space-y-3">
                    <select
                      value={newHabitCustomType}
                      onChange={(e) =>
                        setNewHabitCustomType(
                          e.target.value as 'selected_days' | 'interval'
                        )
                      }
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                    >
                      <option value="selected_days">Selected Days</option>
                      <option value="interval">Every N Days</option>
                    </select>

                    {newHabitCustomType === 'selected_days' && (
                      <div className="flex flex-wrap gap-2">
                        {[
                          { label: 'Sun', value: 0 },
                          { label: 'Mon', value: 1 },
                          { label: 'Tue', value: 2 },
                          { label: 'Wed', value: 3 },
                          { label: 'Thu', value: 4 },
                          { label: 'Fri', value: 5 },
                          { label: 'Sat', value: 6 },
                        ].map((day) => (
                          <button
                            key={day.value}
                            type="button"
                            onClick={() => {
                              setNewHabitSelectedDays((prev) =>
                                prev.includes(day.value)
                                  ? prev.filter((d) => d !== day.value)
                                  : [...prev, day.value]
                              );
                            }}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors ${newHabitSelectedDays.includes(day.value)
                                ? 'bg-cozy-forest text-white border-cozy-forest'
                                : 'bg-white/70 dark:bg-darkSurface-bg border-cozy-gold/40 text-cozy-brownDark dark:text-darkSurface-text hover:border-cozy-gold'
                              }`}
                          >
                            {day.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {newHabitCustomType === 'interval' && (
                      <div>
                        <label className="block text-xs mb-1 font-semibold">
                          Repeat every
                        </label>

                        <input
                          type="number"
                          min="1"
                          max="365"
                          value={newHabitIntervalDays}
                          onChange={(e) =>
                            setNewHabitIntervalDays(
                              Math.max(1, Math.min(365, Number(e.target.value) || 1))
                            )
                          }
                          className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                        />

                        <p className="text-[11px] text-cozy-brown/70 dark:text-darkSurface-textMuted mt-1">
                          Example: 2 means the habit repeats every 2 days.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-xl text-xs text-cozy-brown dark:text-darkSurface-textMuted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-cozy-forest hover:bg-cozy-forestDark text-white px-5 py-2 rounded-xl text-xs font-semibold font-serif shadow-sm"
              >
                Create Habit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
