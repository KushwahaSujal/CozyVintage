import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Clock,
  Sparkles,
  Calculator,
  BookOpen,
  Brain,
  Compass,
  Lightbulb,
  Edit2,
  Plus,
  Trash2,
} from 'lucide-react';
import { sounds } from '../../services/audio/soundEffects';
import { haptic } from '../../services/haptic/hapticFeedback';
import { fireGoldenSparkles } from '../../utils/confetti';
import type { StudySubject } from '../../types';

interface StudyRoomProps {
  subjects: StudySubject[];
  onUpdateSubjectTime: (id: string, seconds: number, isCompleted: boolean) => void;
  onAddSubject?: (subject: StudySubject) => void;
  onUpdateSubjectTarget?: (
    id: string,
    targetMinutes: number,
    name?: string,
    scheduledTime?: string
  ) => void;
  onDeleteSubject?: (id: string) => void;
}

export const StudyRoom: React.FC<StudyRoomProps> = ({
  subjects,
  onUpdateSubjectTime,
  onAddSubject,
  onUpdateSubjectTarget,
  onDeleteSubject,
}) => {
  const [activeSubjectId, setActiveSubjectId] = useState<string>('maths');
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [showManualModal, setShowManualModal] = useState<boolean>(false);
  const [manualMinutesInput, setManualMinutesInput] = useState<string>('30');
  const [showAddSubjectModal, setShowAddSubjectModal] = useState<boolean>(false);
  const [newSubjectName, setNewSubjectName] = useState<string>('');
  const [newSubjectMinutes, setNewSubjectMinutes] = useState<number>(60);
  const [newSubjectSchedule, setNewSubjectSchedule] = useState<string>('Flexible');
  const [showEditTargetModal, setShowEditTargetModal] = useState<boolean>(false);
  const [editSubjectName, setEditSubjectName] = useState<string>('');
  const [editSubjectMinutes, setEditSubjectMinutes] = useState<number>(60);
  const [editSubjectSchedule, setEditSubjectSchedule] = useState<string>('');

  const currentSubject = subjects.find((s) => s.id === activeSubjectId) || subjects[0];
  const lastTickMsRef = useRef<number | null>(null);
  const latestSubjectRef = useRef<StudySubject | undefined>(currentSubject);

  useEffect(() => {
    latestSubjectRef.current = currentSubject;
  }, [currentSubject]);

  // Drift-free timer interval handling (survives background tab throttling)
  useEffect(() => {
    if (!isRunning || !currentSubject) {
      lastTickMsRef.current = null;
      return;
    }

    lastTickMsRef.current = Date.now();

    const syncElapsed = () => {
      const sub = latestSubjectRef.current;
      if (!sub || lastTickMsRef.current === null) return;

      const now = Date.now();
      const elapsedSec = Math.floor((now - lastTickMsRef.current) / 1000);
      if (elapsedSec <= 0) return;

      lastTickMsRef.current += elapsedSec * 1000;
      const newSec = sub.actualSecondsStudied + elapsedSec;
      const targetSec = Math.max(1, sub.targetMinutes * 60);
      const shouldComplete = newSec >= targetSec && !sub.isCompleted;

      if (shouldComplete) {
        sounds.playBulbIllumination();
        haptic.celebrate();
        fireGoldenSparkles();
      }

      onUpdateSubjectTime(sub.id, newSec, newSec >= targetSec || sub.isCompleted);
    };

    const interval = setInterval(syncElapsed, 1000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncElapsed();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      lastTickMsRef.current = null;
    };
  }, [isRunning, currentSubject?.id, onUpdateSubjectTime]);

  const handleStartTimer = () => {
    sounds.playClick();
    haptic.medium();
    setIsRunning(true);
  };

  const handlePauseTimer = () => {
    sounds.playClick();
    haptic.light();
    setIsRunning(false);
  };

  const handleResetSession = () => {
    sounds.playClick();
    setIsRunning(false);
    onUpdateSubjectTime(currentSubject.id, 0, false);
  };

  const handleManualAdd = (minutes: number) => {
    sounds.playClick();
    haptic.light();
    const newSec = currentSubject.actualSecondsStudied + minutes * 60;
    const targetSec = currentSubject.targetMinutes * 60;
    const isCompleted = newSec >= targetSec;
    if (isCompleted && !currentSubject.isCompleted) {
      sounds.playBulbIllumination();
      haptic.celebrate();
      fireGoldenSparkles();
    }
    onUpdateSubjectTime(currentSubject.id, newSec, isCompleted);
    setShowManualModal(false);
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim() || !onAddSubject) return;
    sounds.playFanfare();
    haptic.light();
    const id = `sub_${Date.now()}`;
    const safeMinutes = Math.max(5, Math.min(480, Math.round(newSubjectMinutes || 60)));
    const newSub: StudySubject = {
      id,
      name: newSubjectName.trim(),
      targetMinutes: safeMinutes,
      actualSecondsStudied: 0,
      scheduledTime: newSubjectSchedule.trim() || 'Flexible',
      isCompleted: false,
      xp: 25,
      icon: '📖',
      category: 'custom',
    };
    onAddSubject(newSub);
    setActiveSubjectId(id);
    setNewSubjectName('');
    setNewSubjectMinutes(60);
    setNewSubjectSchedule('Flexible');
    setShowAddSubjectModal(false);
  };

  const openEditTargetModal = () => {
    if (!currentSubject) return;
    sounds.playClick();
    setEditSubjectName(currentSubject.name);
    setEditSubjectMinutes(currentSubject.targetMinutes);
    setEditSubjectSchedule(currentSubject.scheduledTime);
    setShowEditTargetModal(true);
  };

  const handleSaveSubjectTarget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSubject || !onUpdateSubjectTarget) return;
    sounds.playFanfare();
    haptic.light();
    onUpdateSubjectTarget(
      currentSubject.id,
      editSubjectMinutes,
      editSubjectName,
      editSubjectSchedule
    );
    setShowEditTargetModal(false);
  };

  // Helper icon mapper
  const getSubjectIcon = (id: string) => {
    switch (id) {
      case 'maths':
        return <Calculator size={18} />;
      case 'english':
        return <BookOpen size={18} />;
      case 'reasoning':
        return <Brain size={18} />;
      case 'gk_gs':
        return <Compass size={18} />;
      default:
        return <BookOpen size={18} />;
    }
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (!currentSubject) {
    return null;
  }

  const targetSeconds = Math.max(1, currentSubject.targetMinutes * 60);
  const progressPercent = Math.min(
    100,
    Math.round((currentSubject.actualSecondsStudied / targetSeconds) * 100)
  );

  const totalStudiedMinutesAll = Math.round(
    subjects.reduce((sum, s) => sum + s.actualSecondsStudied, 0) / 60
  );
  const totalTargetMinutesAll = subjects.reduce((sum, s) => sum + s.targetMinutes, 0);

  return (
    <div className="bg-cozy-parchment/65 dark:bg-darkSurface-card border border-cozy-gold/30 dark:border-darkSurface-border rounded-3xl p-5 shadow-cozy transition-all">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-2xl bg-cozy-gold/20 flex items-center justify-center text-cozy-gold">
            <Lightbulb size={20} className={currentSubject.isCompleted ? 'fill-cozy-gold text-cozy-gold' : ''} />
          </div>
          <div>
            <h3 className="font-serif font-bold text-base text-cozy-forest dark:text-cozy-ivory flex items-center gap-1.5">
              Study Room
              <span className="text-[11px] font-sans bg-cozy-gold/20 text-cozy-brownDark dark:text-cozy-goldLight px-2 py-0.5 rounded-full font-semibold">
                {Math.round(totalTargetMinutesAll / 60)}h Target
              </span>
            </h3>
            <p className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted">
              {totalStudiedMinutesAll}m logged of {Math.round(totalTargetMinutesAll / 60)}h total
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onAddSubject && (
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setShowAddSubjectModal(true);
              }}
              className="text-xs bg-cozy-forest hover:bg-cozy-forestDark text-white px-2.5 py-1.5 rounded-xl shadow-xs flex items-center gap-1 font-semibold cursor-pointer"
            >
              <Plus size={13} /> Subject
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowManualModal(true)}
            className="text-xs text-cozy-brown dark:text-darkSurface-textMuted hover:text-cozy-forest flex items-center gap-1 bg-cozy-ivory dark:bg-darkSurface-bg px-2.5 py-1.5 rounded-xl border border-cozy-gold/30 cursor-pointer"
          >
            <Edit2 size={12} /> Log
          </button>
        </div>
      </div>

      {/* 4 Subjects Selector Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        {subjects.map((sub) => {
          const isSelected = sub.id === activeSubjectId;
          const subProgress = Math.min(100, Math.round((sub.actualSecondsStudied / (sub.targetMinutes * 60)) * 100));

          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => {
                sounds.playClick();
                setActiveSubjectId(sub.id);
                setIsRunning(false);
              }}
              className={`p-2.5 rounded-2xl border text-left transition-all ${
                isSelected
                  ? 'border-cozy-gold bg-cozy-ivory dark:bg-darkSurface-bg ring-2 ring-cozy-gold/40 shadow-sm'
                  : 'border-cozy-parchmentDark/40 dark:border-darkSurface-border bg-cozy-ivory/60 dark:bg-darkSurface-bg/40 opacity-80'
              }`}
            >
              <div className="flex items-center justify-between text-cozy-forest dark:text-cozy-ivory">
                <span className="text-cozy-gold">{getSubjectIcon(sub.id)}</span>
                {sub.isCompleted ? (
                  <span className="text-cozy-sageDark dark:text-cozy-sage">
                    <CheckCircle2 size={14} />
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-cozy-brown dark:text-darkSurface-textMuted">
                    {subProgress}%
                  </span>
                )}
              </div>
              <div className="text-xs font-semibold mt-1 truncate text-cozy-forestDark dark:text-cozy-ivory">
                {sub.name}
              </div>
              <div className="text-[10px] text-cozy-brown dark:text-darkSurface-textMuted truncate">
                {Math.round(sub.actualSecondsStudied / 60)} / {sub.targetMinutes} min
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Study Desk Box */}
      <div className="relative bg-cozy-ivory dark:bg-darkSurface-bg rounded-2xl p-5 border border-cozy-gold/30 dark:border-darkSurface-border flex flex-col items-center justify-center overflow-hidden">
        {/* Glow backdrop when illuminated */}
        {currentSubject.isCompleted && (
          <div className="absolute inset-0 bg-gradient-to-b from-amber-300/15 via-transparent to-amber-300/5 pointer-events-none" />
        )}

        {/* Vintage Desk Bulb SVG (Illuminates when goal achieved) */}
        <div className="relative mb-2">
          <svg
            viewBox="0 0 100 100"
            className={`w-20 h-20 transition-all duration-700 ${
              currentSubject.isCompleted
                ? 'drop-shadow-glow-gold filter scale-105'
                : 'opacity-70 grayscale-[30%]'
            }`}
          >
            <defs>
              <radialGradient id="lampGlow" cx="50%" cy="40%" r="50%">
                <stop offset="0%" stopColor="#FFF2A3" />
                <stop offset="60%" stopColor="#E5C378" />
                <stop offset="100%" stopColor="#B68B58" />
              </radialGradient>
            </defs>

            {/* Ceiling fixture line */}
            <line x1="50" y1="0" x2="50" y2="28" stroke="#735943" strokeWidth="3" />
            {/* Vintage Brass Cap */}
            <path d="M 42 28 L 58 28 L 55 38 L 45 38 Z" fill="#B68B58" stroke="#735943" strokeWidth="1.5" />
            {/* Filament */}
            <path
              d="M 47 48 Q 50 42 53 48"
              fill="none"
              stroke={currentSubject.isCompleted ? '#E65100' : '#888'}
              strokeWidth="2"
            />
            {/* Glass Bulb Dome */}
            <path
              d="M 45 38 C 30 40, 26 62, 38 76 C 44 82, 56 82, 62 76 C 74 62, 70 40, 55 38 Z"
              fill={currentSubject.isCompleted ? 'url(#lampGlow)' : '#E7DDCA'}
              stroke="#B68B58"
              strokeWidth="2.5"
              opacity={currentSubject.isCompleted ? 1 : 0.6}
            />

            {/* Radiant light rays when completed */}
            {currentSubject.isCompleted && (
              <g stroke="#CF9E65" strokeWidth="2.5" strokeLinecap="round" className="animate-sparkle">
                <line x1="16" y1="56" x2="6" y2="56" />
                <line x1="84" y1="56" x2="94" y2="56" />
                <line x1="24" y1="36" x2="16" y2="28" />
                <line x1="76" y1="36" x2="84" y2="28" />
                <line x1="28" y1="78" x2="20" y2="86" />
                <line x1="72" y1="78" x2="80" y2="86" />
              </g>
            )}
          </svg>
        </div>

        {/* Current Active Subject Info */}
        <div className="text-center mb-3">
          <div className="font-serif font-bold text-lg text-cozy-forest dark:text-cozy-ivory">
            {currentSubject.name}
          </div>
          <div className="text-xs text-cozy-brown dark:text-darkSurface-textMuted flex items-center justify-center gap-1.5 mt-0.5">
            <Clock size={12} /> Scheduled: {currentSubject.scheduledTime}
          </div>
        </div>

        {/* Big Stopwatch Display */}
        <div className="font-mono text-4xl font-bold tracking-wider text-cozy-forest dark:text-cozy-ivory my-1">
          {formatTimer(currentSubject.actualSecondsStudied)}
        </div>

        <div className="text-[11px] font-semibold text-cozy-brown dark:text-darkSurface-textMuted mb-4 flex items-center justify-center gap-2">
          <span>
            Target: {currentSubject.targetMinutes} minutes ({currentSubject.xp} XP reward)
          </span>
          {onUpdateSubjectTarget && (
            <button
              type="button"
              onClick={openEditTargetModal}
              title="Edit subject name & target time"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cozy-parchment dark:bg-darkSurface-card border border-cozy-gold/30 text-[10px] text-cozy-forest dark:text-cozy-softGold hover:border-cozy-gold cursor-pointer"
            >
              <Edit2 size={10} /> Set Time
            </button>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-3">
          {!isRunning ? (
            <button
              type="button"
              onClick={handleStartTimer}
              className="bg-cozy-forest hover:bg-cozy-forestDark text-white px-5 py-2.5 rounded-2xl shadow-cozy flex items-center space-x-2 text-xs font-semibold font-serif transition-transform active:scale-95"
            >
              <Play size={15} className="fill-white" />
              <span>{currentSubject.actualSecondsStudied > 0 ? 'Resume Study' : 'Start Session'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePauseTimer}
              className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 rounded-2xl shadow-cozy flex items-center space-x-2 text-xs font-semibold font-serif transition-transform active:scale-95"
            >
              <Pause size={15} className="fill-white" />
              <span>Pause Focus</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleResetSession}
            title="Reset timer"
            className="p-2.5 rounded-2xl border border-cozy-gold/30 hover:bg-cozy-parchment dark:hover:bg-darkSurface-card text-cozy-brown dark:text-darkSurface-textMuted transition-all"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {/* Manual Quick Add Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-cozy-ivory dark:bg-darkSurface-card border border-cozy-gold rounded-3xl p-6 max-w-sm w-full shadow-cozy-lg animate-fadeIn">
            <h4 className="font-serif font-bold text-lg text-cozy-forest dark:text-cozy-ivory mb-2">
              Log Offline Study Time
            </h4>
            <p className="text-xs text-cozy-brown dark:text-darkSurface-textMuted mb-4">
              Add study duration already completed away from the screen for{' '}
              <strong>{currentSubject.name}</strong>.
            </p>

            <div className="grid grid-cols-3 gap-2 mb-4">
              {[15, 30, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleManualAdd(m)}
                  className="py-2.5 px-3 rounded-xl border border-cozy-gold/40 text-xs font-semibold text-cozy-forest dark:text-cozy-ivory hover:bg-cozy-sage/20"
                >
                  +{m} min
                </button>
              ))}
            </div>

            <div className="flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="px-4 py-2 rounded-xl text-xs text-cozy-brown dark:text-darkSurface-textMuted"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Add Subject Modal */}
      {showAddSubjectModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubject}
            className="bg-cozy-ivory dark:bg-darkSurface-card border border-cozy-gold rounded-3xl p-6 max-w-sm w-full shadow-cozy-lg animate-fadeIn space-y-3"
          >
            <h4 className="font-serif font-bold text-lg text-cozy-forest dark:text-cozy-ivory">
              Add Study Subject
            </h4>

            <div>
              <label className="text-xs font-semibold">Subject Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Physics / Coding / History"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold">Target Minutes</label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  required
                  value={newSubjectMinutes}
                  onChange={(e) => setNewSubjectMinutes(parseInt(e.target.value, 10) || 60)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Time Slot (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. 5:00 PM – 6:00 PM"
                  value={newSubjectSchedule}
                  onChange={(e) => setNewSubjectSchedule(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddSubjectModal(false)}
                className="px-4 py-2 rounded-xl text-xs text-cozy-brown dark:text-darkSurface-textMuted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-cozy-forest hover:bg-cozy-forestDark text-white px-5 py-2 rounded-xl text-xs font-semibold font-serif shadow-sm cursor-pointer"
              >
                Add Subject
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Subject Target Time Modal */}
      {showEditTargetModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSubjectTarget}
            className="bg-cozy-ivory dark:bg-darkSurface-card border border-cozy-gold rounded-3xl p-6 max-w-sm w-full shadow-cozy-lg animate-fadeIn space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-serif font-bold text-lg text-cozy-forest dark:text-cozy-ivory">
                Edit Subject & Target Time
              </h4>
              {onDeleteSubject && subjects.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteSubject(currentSubject.id);
                    setShowEditTargetModal(false);
                  }}
                  title="Delete subject"
                  className="text-red-500 hover:text-red-600 p-1.5 rounded-xl hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold">Subject Name</label>
              <input
                type="text"
                required
                value={editSubjectName}
                onChange={(e) => setEditSubjectName(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold">Study Goal (Minutes)</label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  required
                  value={editSubjectMinutes}
                  onChange={(e) => setEditSubjectMinutes(parseInt(e.target.value, 10) || 60)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Time Slot</label>
                <input
                  type="text"
                  value={editSubjectSchedule}
                  onChange={(e) => setEditSubjectSchedule(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-cozy-gold/40 bg-white dark:bg-darkSurface-bg text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEditTargetModal(false)}
                className="px-4 py-2 rounded-xl text-xs text-cozy-brown dark:text-darkSurface-textMuted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-cozy-forest hover:bg-cozy-forestDark text-white px-5 py-2 rounded-xl text-xs font-semibold font-serif shadow-sm cursor-pointer"
              >
                Save Goal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
