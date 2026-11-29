import React, { useEffect } from 'react';
import {
  Sparkles,
  X,
  Dumbbell,
  BookMarked,
  Users,
  Smartphone,
  Gamepad2,
  Flame,
  Award,
  CheckCircle2,
  Heart,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ReactNode> = {
  Dumbbell: <Dumbbell size={30} />,
  BookMarked: <BookMarked size={30} />,
  Users: <Users size={30} />,
  Smartphone: <Smartphone size={30} />,
  Gamepad2: <Gamepad2 size={30} />,
  Flame: <Flame size={30} />,
  Award: <Award size={30} />,
  Sparkles: <Sparkles size={30} />,
  Heart: <Heart size={30} />,
  Check: <CheckCircle2 size={30} />,
};

export interface CelebrationPayload {
  id: string;
  emoji: string;
  title: string;
  message: string;
  buddyMessage?: string;
  completionRate?: number;
  badgeText?: string;
  variant?: 'water' | 'habit' | 'study' | 'achievement';
}

export function getBuddyPercentageMessage(
  completionRate: number,
  userName?: string
): string {
  const first = userName?.trim().split(/\s+/)[0] || 'Boss';
  if (completionRate >= 100) {
    return `100% COMPLETE!! ${first}, aaj toh aapne aag laga di! Pure champion energy! 🏆🎉`;
  }
  if (completionRate >= 91) {
    return `LEGEND MODE ON! ${completionRate}% ho gaya — 100% bas ek kadam door hai, finish strong yaar! 👑`;
  }
  if (completionRate >= 76) {
    return `Solid consistency, ${first}! ${completionRate}% done — bas thoda sa push aur, aaj record banega! 💪✨`;
  }
  if (completionRate >= 51) {
    return `Kamaal kar diya yaar! ${completionRate}% — aadhe se zyada maidan jeet liya, keep pushing! 🚀`;
  }
  if (completionRate >= 31) {
    return `Halfway ke paas pahunch gaye ${first}! ${completionRate}% done — ab rukna mat! 🔥`;
  }
  if (completionRate >= 16) {
    return `Arre wah ${first}! ${completionRate}% complete — badhiya pace pakad li hai, ek aur phod do! ⚡`;
  }
  return `Shuruat zabardast hai, ${first}! ${completionRate}% done — bas aise hi lage raho, momentum ban raha hai! 🌱`;
}

interface CelebrationCardProps {
  celebration: CelebrationPayload | null;
  onClose: () => void;
}

export const CelebrationCard: React.FC<CelebrationCardProps> = ({
  celebration,
  onClose,
}) => {
  useEffect(() => {
    if (!celebration) return;
    const timer = setTimeout(onClose, 3600);
    return () => clearTimeout(timer);
  }, [celebration, onClose]);

  if (!celebration) return null;

  const accentClasses =
    celebration.variant === 'water'
      ? 'from-sky-50 via-cozy-ivory to-cyan-50 dark:from-darkSurface-card dark:to-darkSurface-bg border-sky-400/60'
      : celebration.variant === 'achievement'
      ? 'from-amber-50 via-cozy-ivory to-yellow-50 dark:from-darkSurface-card dark:to-darkSurface-bg border-cozy-gold'
      : 'from-emerald-50 via-cozy-ivory to-cozy-parchment dark:from-darkSurface-card dark:to-darkSurface-bg border-cozy-sage';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-[2px] animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative max-w-xs w-full rounded-3xl border-2 bg-gradient-to-br ${accentClasses} p-6 shadow-cozy-lg text-center transform transition-all animate-[bounce_0.55s_ease-out_1]`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close celebration"
          className="absolute top-3 right-3 text-cozy-brown/60 hover:text-cozy-forest p-1 rounded-full"
        >
          <X size={15} />
        </button>

        {/* Animated Sparkle Halo */}
        <div className="relative mx-auto w-16 h-16 rounded-2xl bg-white/80 dark:bg-darkSurface-bg border border-cozy-gold/30 shadow-sm flex items-center justify-center mb-3 text-cozy-forest dark:text-cozy-softGold">
          {ICON_MAP[celebration.emoji] ? (
            <div className="animate-pulse">{ICON_MAP[celebration.emoji]}</div>
          ) : (
            <span className="text-4xl animate-pulse">{celebration.emoji}</span>
          )}
          <Sparkles
            size={15}
            className="absolute -top-1.5 -right-1.5 text-cozy-gold animate-spin"
          />
        </div>

        <h3 className="font-serif font-bold text-lg text-cozy-forestDark dark:text-cozy-ivory">
          {celebration.title}
        </h3>

        {celebration.buddyMessage ? (
          <>
            <p className="mt-2 text-sm font-serif font-semibold text-cozy-forestDark dark:text-cozy-ivory leading-relaxed bg-cozy-parchment/85 dark:bg-darkSurface-bg/85 border border-cozy-gold/35 rounded-2xl px-3.5 py-2.5 shadow-xs">
              "{celebration.buddyMessage}"
            </p>
            <p className="text-[11px] text-cozy-brown dark:text-darkSurface-textMuted mt-2">
              {celebration.message}
            </p>
          </>
        ) : (
          <p className="text-xs text-cozy-brown dark:text-darkSurface-textMuted mt-1.5 leading-relaxed">
            {celebration.message}
          </p>
        )}

        {typeof celebration.completionRate === 'number' && (
          <div className="mt-2.5 text-left">
            <div className="flex items-center justify-between text-[10px] font-semibold text-cozy-brown dark:text-darkSurface-textMuted mb-1">
              <span>Today's Progress</span>
              <span className="text-cozy-forest dark:text-cozy-softGold font-bold">
                {celebration.completionRate}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-cozy-parchmentDark/60 dark:bg-darkSurface-border rounded-full overflow-hidden">
              <div
                className="h-full bg-cozy-forest dark:bg-cozy-softGold rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, celebration.completionRate))}%` }}
              />
            </div>
          </div>
        )}

        {celebration.badgeText && (
          <div className="mt-3 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-cozy-forest text-white text-[11px] font-serif font-bold shadow-xs">
            <Sparkles size={11} className="text-cozy-softGold" />
            <span>{celebration.badgeText}</span>
          </div>
        )}

        <div className="mt-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 rounded-xl bg-cozy-gold/20 hover:bg-cozy-gold/30 text-cozy-forestDark dark:text-cozy-ivory text-xs font-serif font-bold transition-colors cursor-pointer"
          >
            Keep Going! ✨
          </button>
        </div>
      </div>
    </div>
  );
};
