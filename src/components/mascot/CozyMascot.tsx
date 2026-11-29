import React from 'react';
import type { MascotMood } from '../../types';

interface CozyMascotProps {
  mood?: MascotMood;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showDialogue?: boolean;
  customDialogue?: string;
  onClick?: () => void;
  className?: string;
}

export const CozyMascot: React.FC<CozyMascotProps> = ({
  mood = 'warm_smile',
  size = 'lg',
  showDialogue = false,
  customDialogue,
  onClick,
  className = '',
}) => {
  const dim = {
    sm: { w: 64, h: 64 },
    md: { w: 104, h: 104 },
    lg: { w: 148, h: 148 },
    xl: { w: 184, h: 184 },
  }[size];

  const moodDialogues: Record<MascotMood, string> = {
    warm_smile: 'Chalo boss! Aaj kuch solid karte hain together! 🥑',
    happy: 'Arre wah! Mast progress chal rahi hai, keep going! ✨',
    thirsty: 'Oye! Paani pee lo na yaar — main pyaasa ho raha hoon! 💧',
    sad: 'Task ka time nikal gaya... chalo abhi bhi complete kar sakte hain! 🥺',
    disappointed: 'Kitabon aur habits ko chhod ke kahan chal diye? Come back! 😔',
    angry: 'Deadline miss ho gayi boss! Ab phone chhodo aur kaam pe lago! 😤',
    motivated: 'Dimaag aur discipline dono strong ho rahe hain! 🔥',
    celebrating: 'KAMAAL KAR DIYA!! 100% Legend Mode ON! 🎉🏆',
    proud: 'Proud of you yaar! Tu sach mein unstoppable hai! 🌟',
    heroic: 'Streak warrior! Consistency tera superpower ban chuki hai! ⚔️',
    sleepy: 'Shh... Aaj kaafi effort kiya. Rest well tonight! 🌙',
    thinking: 'Hmm... agla smart move plan kar raha hoon! 🤔',
  };

  const currentDialogue = customDialogue || moodDialogues[mood];

  const isLaughing =
    mood === 'celebrating' || mood === 'heroic' || mood === 'proud';
  const isHappy = mood === 'happy' || mood === 'motivated' || mood === 'warm_smile';
  const isAngry = mood === 'angry';
  const isSad = mood === 'sad' || mood === 'disappointed';
  const isThirsty = mood === 'thirsty';
  const isSleepy = mood === 'sleepy';

  return (
    <div
      className={`relative inline-flex flex-col items-end select-none ${
        onClick ? 'cursor-pointer group' : ''
      } ${className}`}
      onClick={onClick}
    >
      {/* Interactive Speech Bubble */}
      {showDialogue && (
        <div className="mb-1.5 max-w-[210px] bg-cozy-parchment/95 dark:bg-darkSurface-card/95 border border-cozy-gold/50 dark:border-darkSurface-border px-3 py-2 rounded-2xl shadow-cozy text-[11px] leading-snug text-cozy-forestDark dark:text-darkSurface-text font-serif italic text-right relative backdrop-blur-sm">
          "{currentDialogue}"
          <div className="absolute -bottom-1.5 right-10 w-3 h-3 bg-cozy-parchment dark:bg-darkSurface-card border-r border-b border-cozy-gold/50 dark:border-darkSurface-border rotate-45" />
        </div>
      )}

      {/* Expressive Avocado Buddy SVG */}
      <div
        className={`relative transition-transform duration-300 group-hover:scale-105 ${
          mood === 'celebrating' ? 'animate-bounce' : ''
        }`}
        style={{ width: dim.w, height: dim.h }}
      >
        <svg
          viewBox="0 0 160 160"
          className="w-full h-full drop-shadow-md overflow-visible"
          aria-label={`Avocado Buddy feeling ${mood}`}
        >
          {/* Leaf Sprout on Top */}
          <path
            d="M80 20 C76 8, 92 4, 96 14 C98 20, 86 24, 80 20 Z"
            fill="#52824A"
            stroke="#2E4C2B"
            strokeWidth="2.5"
          />
          <path
            d="M80 24 L80 15"
            stroke="#2E4C2B"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Outer Dark Avocado Skin */}
          <path
            d="M80 22 C56 22, 44 50, 38 78 C32 106, 46 140, 80 140 C114 140, 128 106, 122 78 C116 50, 104 22, 80 22 Z"
            fill={isAngry ? '#3C5A34' : '#3E6B3E'}
            stroke="#244024"
            strokeWidth="3.5"
          />

          {/* Creamy Inner Avocado Flesh */}
          <path
            d="M80 29 C61 29, 51 54, 46 79 C41 104, 52 132, 80 132 C108 132, 119 104, 114 79 C109 54, 99 29, 80 29 Z"
            fill={isThirsty ? '#D9E5A3' : '#C5E07A'}
          />
          <path
            d="M80 34 C65 34, 57 57, 53 80 C49 102, 58 126, 80 126 C102 126, 111 102, 107 80 C103 57, 95 34, 80 34 Z"
            fill={isThirsty ? '#E8EEBA' : '#DDF0A3'}
          />

          {/* Cute Avocado Pit Belly */}
          <circle cx="80" cy="102" r="22" fill="#8D583A" stroke="#683E26" strokeWidth="2.5" />
          <ellipse cx="73" cy="94" rx="6" ry="4" fill="#AE7656" opacity="0.7" />

          {/* Cheek Blush */}
          {!isSad && (
            <>
              <ellipse
                cx="54"
                cy="74"
                rx="6"
                ry="3.5"
                fill={isAngry ? '#E05A47' : '#F48A8A'}
                opacity={isAngry ? '0.85' : '0.65'}
              />
              <ellipse
                cx="106"
                cy="74"
                rx="6"
                ry="3.5"
                fill={isAngry ? '#E05A47' : '#F48A8A'}
                opacity={isAngry ? '0.85' : '0.65'}
              />
            </>
          )}

          {/* Eyes */}
          {isLaughing ? (
            <>
              <path
                d="M56 64 Q64 53 72 64"
                fill="none"
                stroke="#1F2E1E"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <path
                d="M88 64 Q96 53 104 64"
                fill="none"
                stroke="#1F2E1E"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
            </>
          ) : isSleepy ? (
            <>
              <path d="M58 63 Q64 67 70 63" fill="none" stroke="#1F2E1E" strokeWidth="3" strokeLinecap="round" />
              <path d="M90 63 Q96 67 102 63" fill="none" stroke="#1F2E1E" strokeWidth="3" strokeLinecap="round" />
            </>
          ) : isAngry ? (
            <>
              <circle cx="64" cy="63" r="5" fill="#1F2E1E" />
              <circle cx="96" cy="63" r="5" fill="#1F2E1E" />
              <circle cx="62.5" cy="61.5" r="1.6" fill="#FFFFFF" />
              <circle cx="94.5" cy="61.5" r="1.6" fill="#FFFFFF" />
            </>
          ) : (
            <>
              <circle cx="64" cy="62" r="6" fill="#1F2E1E" />
              <circle cx="96" cy="62" r="6" fill="#1F2E1E" />
              <circle cx="62" cy="59.8" r="2.2" fill="#FFFFFF" />
              <circle cx="94" cy="59.8" r="2.2" fill="#FFFFFF" />
              <circle cx="66" cy="64" r="1.1" fill="#FFFFFF" />
              <circle cx="98" cy="64" r="1.1" fill="#FFFFFF" />
              {isSad && (
                <>
                  <ellipse cx="58" cy="70" rx="2.2" ry="3.2" fill="#60A5FA" opacity="0.9" />
                  <ellipse cx="102" cy="70" rx="2.2" ry="3.2" fill="#60A5FA" opacity="0.9" />
                </>
              )}
            </>
          )}

          {/* Expressive Eyebrows */}
          {isAngry && (
            <>
              <path d="M54 50 L72 57" stroke="#1F2E1E" strokeWidth="3.8" strokeLinecap="round" />
              <path d="M106 50 L88 57" stroke="#1F2E1E" strokeWidth="3.8" strokeLinecap="round" />
            </>
          )}
          {isSad && (
            <>
              <path d="M56 56 L70 51" stroke="#1F2E1E" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M104 56 L90 51" stroke="#1F2E1E" strokeWidth="2.8" strokeLinecap="round" />
            </>
          )}
          {isThirsty && (
            <>
              <path d="M56 54 Q64 50 70 53" fill="none" stroke="#1F2E1E" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M90 53 Q96 50 104 54" fill="none" stroke="#1F2E1E" strokeWidth="2.5" strokeLinecap="round" />
            </>
          )}

          {/* Mouth */}
          {isLaughing && (
            <>
              <path
                d="M68 70 Q80 86 92 70 Z"
                fill="#C94A4A"
                stroke="#1F2E1E"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path d="M74 78 Q80 74 86 78 Q80 82 74 78 Z" fill="#F48A8A" />
            </>
          )}
          {mood === 'happy' && (
            <path
              d="M70 71 Q80 82 90 71 Z"
              fill="#D95D5D"
              stroke="#1F2E1E"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          )}
          {(mood === 'warm_smile' || mood === 'motivated' || mood === 'thinking') && (
            <path
              d="M71 72 Q80 80 89 72"
              fill="none"
              stroke="#1F2E1E"
              strokeWidth="3"
              strokeLinecap="round"
            />
          )}
          {isSad && (
            <path
              d="M71 79 Q80 70 89 79"
              fill="none"
              stroke="#1F2E1E"
              strokeWidth="3"
              strokeLinecap="round"
            />
          )}
          {isAngry && (
            <path
              d="M71 77 Q80 71 89 77"
              fill="none"
              stroke="#1F2E1E"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          )}
          {isThirsty && (
            <>
              <ellipse cx="80" cy="75" rx="6" ry="4.5" fill="#C94A4A" stroke="#1F2E1E" strokeWidth="2.2" />
              <ellipse cx="80" cy="78" rx="3.2" ry="2.5" fill="#F48A8A" />
            </>
          )}
          {isSleepy && (
            <circle cx="80" cy="74" r="2.8" fill="#1F2E1E" />
          )}

          {/* Arms */}
          {isLaughing || mood === 'happy' ? (
            <>
              <path d="M40 82 Q24 64 28 52" fill="none" stroke="#2E4C2B" strokeWidth="5" strokeLinecap="round" />
              <path d="M120 82 Q136 64 132 52" fill="none" stroke="#2E4C2B" strokeWidth="5" strokeLinecap="round" />
            </>
          ) : isAngry ? (
            <>
              <path d="M40 84 Q28 92 38 100" fill="none" stroke="#2E4C2B" strokeWidth="5" strokeLinecap="round" />
              <path d="M120 84 Q132 92 122 100" fill="none" stroke="#2E4C2B" strokeWidth="5" strokeLinecap="round" />
            </>
          ) : (
            <>
              <path d="M40 84 Q28 96 34 104" fill="none" stroke="#2E4C2B" strokeWidth="5" strokeLinecap="round" />
              <path d="M120 84 Q134 74 136 64" fill="none" stroke="#2E4C2B" strokeWidth="5" strokeLinecap="round" />
            </>
          )}

          {/* Little Feet */}
          <path d="M66 138 L66 149 M61 149 L70 149" stroke="#2E4C2B" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M94 138 L94 149 M90 149 L99 149" stroke="#2E4C2B" strokeWidth="4.5" strokeLinecap="round" />

          {/* MoodFX: Sweat Drop when Thirsty */}
          {isThirsty && (
            <path
              d="M114 52 C114 52, 121 62, 121 66 C121 70, 118 73, 114 73 C110 73, 107 70, 107 66 C107 62, 114 52, 114 52 Z"
              fill="#4EA8DE"
              stroke="#276F9B"
              strokeWidth="1.8"
            />
          )}

          {/* MoodFX: Sparkles when Laughing/Happy */}
          {(isLaughing || mood === 'happy') && (
            <>
              <text x="16" y="42" fontSize="16">✨</text>
              <text x="128" y="40" fontSize="15">🌟</text>
            </>
          )}

          {/* MoodFX: Angry Puff */}
          {isAngry && (
            <text x="118" y="42" fontSize="16">💢</text>
          )}

          {/* MoodFX: Sleepy Zzz */}
          {isSleepy && (
            <text x="116" y="44" fontSize="14" fill="#B68B58" fontWeight="bold">Zzz</text>
          )}
        </svg>
      </div>
    </div>
  );
};
