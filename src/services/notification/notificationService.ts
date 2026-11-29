// Cozy Vintage Personality Notification & Reminder System
import type { CalendarEvent } from '../../types';

export interface InAppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'reminder' | 'celebration' | 'wisdom' | 'alert';
  actionLabel?: string;
  actionRoute?: string;
}

export interface ReminderPreferences {
  deviceNotificationsEnabled: boolean;
  waterEnabled: boolean;
  studyEnabled: boolean;
  incompleteTasksEnabled: boolean;
  tasksReminderTime: string; // HH:MM (24h, Asia/Kolkata)
  quotesEnabled: boolean;
  quoteReminderTime: string; // HH:MM (24h, Asia/Kolkata)
  quoteDripMode: 'waking' | '24h';
}

export const DEFAULT_REMINDER_PREFERENCES: ReminderPreferences = {
  deviceNotificationsEnabled: false,
  waterEnabled: true,
  studyEnabled: true,
  incompleteTasksEnabled: true,
  tasksReminderTime: '20:00',
  quotesEnabled: true,
  quoteReminderTime: '07:00',
  quoteDripMode: 'waking',
};

export const PERSONALITY_DIALOGUES = {
  waterDelayed: [
    'Hey! Quick hydration check — grab a fresh glass of water right now. Your focus and energy deserve it! 💧⚡',
    'Pause for 10 seconds and drink a cool glass of water! Let’s keep that mind sharp and unstoppable! 🌊✨',
    'Looking out for you — your brain runs on water! Take a refreshing sip right now and recharge! 💙💧',
  ],
  studyDelayed: [
    'Books aapka intezaar kar rahi hain. Chaliye, 25 minutes se start karte hain. 📖',
    'A fresh page awaits! Start with just 1 problem set or 1 paragraph.',
    'Focus hour is calling! Silence notifications and let’s dive into knowledge.',
  ],
  gymMissed: [
    'Muscles ko bhi aaj thoda pyaar de dijiye! 🏋️‍♂️',
    'Even 20 minutes of movement will reset your energy today. Let’s do it!',
  ],
  readingMissed: [
    'Aaj novel ka ek page bhi nahi? Story aage badhani hai boss! 📚',
    'A quiet cup of tea and 10 pages of your book — perfect evening reset.',
  ],
  familyTime: [
    'Screen se thoda break. Ghar walon ke saath waqt bita lijiye. ❤️',
    'Put the phone face down. Real moments happen across the table.',
  ],
  studyCompleted: [
    'Aaj dimaag ki achhi exercise ho gayi! 💡 Great dedication!',
    'Subject finished! Your knowledge vault grew stronger today.',
  ],
  hydrationCompleted: [
    'Hydration champion! Saare 10 glasses complete! 🌊🏆',
    '3,000 ml achieved! Clean energy and glowing focus for today.',
  ],
  streakMilestone: (days: number) => [
    `${days} days without giving up! Consistency is becoming your superpower. 🌟`,
    `Boss! ${days} days streak? Aap toh kamaal kar rahe ho!`,
  ],
};

class NotificationService {
  private inAppQueue: InAppNotification[] = [];
  private listeners: ((notifications: InAppNotification[]) => void)[] = [];
  private activeUserId: string | null = null;

  constructor() {
    this.inAppQueue = [];
  }

  public setActiveUser(userId: string | null): void {
    if (this.activeUserId !== userId) {
      this.activeUserId = userId;
      this.inAppQueue = [];
      this.notifyListeners();
    }
  }

  public reset(): void {
    this.inAppQueue = [];
    this.notifyListeners();
  }

  public subscribe(cb: (list: InAppNotification[]) => void) {
    this.listeners.push(cb);
    cb(this.inAppQueue);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== cb);
    };
  }

  private notifyListeners() {
    this.listeners.forEach((l) => l([...this.inAppQueue]));
  }

  public getPermissionState(): NotificationPermission | 'unsupported' {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  }

  public async requestBrowserPermission(): Promise<boolean> {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const perm = await Notification.requestPermission();
      return perm === 'granted';
    }
    return false;
  }

  public getReminderPreferences(userId?: string | null): ReminderPreferences {
    const permissionGranted = this.getPermissionState() === 'granted';
    if (!userId) {
      return {
        ...DEFAULT_REMINDER_PREFERENCES,
        deviceNotificationsEnabled: permissionGranted,
      };
    }
    try {
      const raw = localStorage.getItem(`cozy_reminder_prefs_v1_${userId}`);
      if (!raw) {
        return {
          ...DEFAULT_REMINDER_PREFERENCES,
          deviceNotificationsEnabled: permissionGranted,
        };
      }
      const parsed = JSON.parse(raw) as Partial<ReminderPreferences>;
      return {
        deviceNotificationsEnabled:
          parsed.deviceNotificationsEnabled ?? permissionGranted,
        waterEnabled: parsed.waterEnabled ?? DEFAULT_REMINDER_PREFERENCES.waterEnabled,
        studyEnabled: parsed.studyEnabled ?? DEFAULT_REMINDER_PREFERENCES.studyEnabled,
        incompleteTasksEnabled:
          parsed.incompleteTasksEnabled ?? DEFAULT_REMINDER_PREFERENCES.incompleteTasksEnabled,
        tasksReminderTime:
          typeof parsed.tasksReminderTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.tasksReminderTime)
            ? parsed.tasksReminderTime
            : DEFAULT_REMINDER_PREFERENCES.tasksReminderTime,
        quotesEnabled: parsed.quotesEnabled ?? DEFAULT_REMINDER_PREFERENCES.quotesEnabled,
        quoteReminderTime:
          typeof parsed.quoteReminderTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.quoteReminderTime)
            ? parsed.quoteReminderTime
            : DEFAULT_REMINDER_PREFERENCES.quoteReminderTime,
        quoteDripMode:
          parsed.quoteDripMode === '24h' || parsed.quoteDripMode === 'waking'
            ? parsed.quoteDripMode
            : DEFAULT_REMINDER_PREFERENCES.quoteDripMode,
      };
    } catch {
      return { ...DEFAULT_REMINDER_PREFERENCES };
    }
  }

  public saveReminderPreferences(userId: string, prefs: ReminderPreferences): void {
    try {
      localStorage.setItem(`cozy_reminder_prefs_v1_${userId}`, JSON.stringify(prefs));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('cozy-reminder-prefs-updated'));
      }
    } catch {
      // Ignore storage errors
    }
  }

  public clearReminderSentToday(userId: string, slotKey: string, todayDate: string): void {
    try {
      const key = `cozy_reminder_sent_v1_${userId}_${todayDate}`;
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const list: string[] = JSON.parse(raw);
      const filtered = list.filter((k) => k !== slotKey);
      localStorage.setItem(key, JSON.stringify(filtered));
    } catch {
      // Ignore storage errors
    }
  }

  public getCalendarEvents(userId?: string | null): CalendarEvent[] {
    if (!userId) return [];
    try {
      const raw = localStorage.getItem(`cozy_calendar_events_v1_${userId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as CalendarEvent[]) : [];
    } catch {
      return [];
    }
  }

  public saveCalendarEvents(userId: string, events: CalendarEvent[]): void {
    try {
      localStorage.setItem(`cozy_calendar_events_v1_${userId}`, JSON.stringify(events));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('cozy-reminder-prefs-updated'));
      }
    } catch {
      // Ignore storage errors
    }
  }

  public wasReminderSentToday(userId: string, slotKey: string, todayDate: string): boolean {
    try {
      const raw = localStorage.getItem(`cozy_reminder_sent_v1_${userId}_${todayDate}`);
      if (!raw) return false;
      const list = JSON.parse(raw) as unknown;
      return Array.isArray(list) && list.includes(slotKey);
    } catch {
      return false;
    }
  }

  public markReminderSentToday(userId: string, slotKey: string, todayDate: string): void {
    try {
      const key = `cozy_reminder_sent_v1_${userId}_${todayDate}`;
      const raw = localStorage.getItem(key);
      const list: string[] = raw ? JSON.parse(raw) : [];
      if (!list.includes(slotKey)) {
        list.push(slotKey);
        localStorage.setItem(key, JSON.stringify(list));
      }
    } catch {
      // Ignore storage errors
    }
  }

  public async sendDeviceNotification(
    title: string,
    body: string,
    tag?: string
  ): Promise<boolean> {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return false;
    }

    const options: NotificationOptions = {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: tag || `cozy_${Date.now()}`,
    };

    // Prefer Service Worker showNotification (required on Android Chrome / installed PWAs)
    if ('serviceWorker' in navigator) {
      try {
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
        ]);
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, options);
          return true;
        }
      } catch {
        // Fall through to window.Notification
      }
    }

    try {
      new Notification(title, options);
      return true;
    } catch {
      return false;
    }
  }

  public pushReminder(
    userId: string,
    title: string,
    message: string,
    type: 'reminder' | 'celebration' | 'wisdom' = 'reminder'
  ) {
    if (!this.activeUserId || userId !== this.activeUserId) {
      return;
    }

    const item: InAppNotification = {
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title,
      message,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type,
    };

    this.inAppQueue.unshift(item);
    if (this.inAppQueue.length > 8) this.inAppQueue.pop();
    this.notifyListeners();

    // Trigger OS/device notification only if user enabled device notifications and browser permitted it
    const prefs = this.getReminderPreferences(this.activeUserId);
    if (prefs.deviceNotificationsEnabled) {
      void this.sendDeviceNotification(title, message, `cozy_${type}_${Date.now()}`);
    }
  }

  public dismiss(id: string) {
    this.inAppQueue = this.inAppQueue.filter((n) => n.id !== id);
    this.notifyListeners();
  }

  public getRandomDialogue(category: keyof typeof PERSONALITY_DIALOGUES): string {
    const val = PERSONALITY_DIALOGUES[category];
    if (Array.isArray(val)) {
      return val[Math.floor(Math.random() * val.length)];
    }
    return 'Chalo boss, aaj kuch achha karte hain!';
  }

  public getPersonalizedWaterMessage(userName?: string): string {
    const first = userName?.trim().split(/\s+/)[0] || 'Champ';
    const messages = [
      `Hey ${first}! Quick pause for you — grab a fresh glass of water right now. Your focus and energy deserve it! 💧⚡`,
      `${first}, hydration check! Take a deep breath and drink one cool glass of water — let's keep that mind sharp! 🌊✨`,
      `Looking out for you, ${first}! Your brain runs on water — sip a glass now and recharge! 💙💧`,
      `Hey ${first}, don't forget to take care of yourself while grinding — one refreshing glass of water, right now! 💧🌿`,
    ];
    return messages[Math.floor(Math.random() * messages.length)];
  }

  public getPersonalizedHabitMessage(
    userName: string | undefined,
    pendingHabits: number,
    pendingSubjects: number
  ): string {
    const first = userName?.trim().split(/\s+/)[0] || 'Champ';
    const totalPending = pendingHabits + pendingSubjects;
    const messages = [
      `${first}, you've got ${totalPending} small win(s) waiting today — start with just 5 minutes on the easiest one. Future you will be so proud! 🔥`,
      `Hey ${first}! Small promises kept every day build an unstoppable life. Knock out one task right now — I'm rooting for you! ⚔️✨`,
      `You're closer than you think, ${first}! ${pendingHabits} habit(s) and ${pendingSubjects} study block(s) left — one focused push turns today into a victory! 🚀`,
    ];
    return messages[Math.floor(Math.random() * messages.length)];
  }
}

export const notificationService = new NotificationService();
