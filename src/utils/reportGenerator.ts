import { notificationService } from '../services/notification/notificationService';
import { formatHHMM12Hour, getTodayISTDate } from './dateUtils';
import type {
  ChallengeCommitment,
  HabitItem,
  HydrationGlass,
  RankInfo,
  RewardVaultItem,
  StudySubject,
  UserProfile,
} from '../types';

export interface PersonalReportInput {
  user: UserProfile;
  userId?: string;
  challenge: ChallengeCommitment;
  currentRank: RankInfo;
  lifetimeXp: number;
  streak: number;
  habits: HabitItem[];
  subjects: StudySubject[];
  hydration: HydrationGlass[];
  rewards: RewardVaultItem[];
}

function escapeHtml(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadPersonalJourneyReport(input: PersonalReportInput): void {
  const {
    user,
    userId,
    challenge,
    currentRank,
    lifetimeXp,
    streak,
    habits,
    subjects,
    hydration,
    rewards,
  } = input;

  const todayIST = getTodayISTDate();
  const events = notificationService.getCalendarEvents(userId);
  const filledGlasses = hydration.filter((g) => g.isFilled).length;
  const totalWaterMl = hydration
    .filter((g) => g.isFilled)
    .reduce((sum, g) => sum + g.amountMl, 0);
  const targetWaterMl = hydration.reduce((sum, g) => sum + g.amountMl, 0);
  const totalStudyMins = Math.round(
    subjects.reduce((sum, s) => sum + s.actualSecondsStudied, 0) / 60
  );
  const claimedRewards = rewards.filter((r) => r.status === 'claimed');
  const unlockedRewards = rewards.filter(
    (r) =>
      r.status !== 'claimed' &&
      (streak >= r.streakRequirement || r.status === 'unlocked')
  );

  const habitRows =
    habits.length === 0
      ? `<tr><td colspan="5" class="muted">No habits recorded yet.</td></tr>`
      : habits
          .map(
            (h) => `
          <tr>
            <td><strong>${escapeHtml(h.name)}</strong></td>
            <td style="text-transform:capitalize">${escapeHtml(h.category)}</td>
            <td>${escapeHtml(h.frequency)}${
              h.dueTime ? ` (By ${escapeHtml(formatHHMM12Hour(h.dueTime))})` : ''
            }</td>
            <td><strong>${h.streak} days</strong></td>
            <td>${
              h.isCompleted
                ? '<span class="pill ok">Done Today</span>'
                : '<span class="pill pending">Pending</span>'
            }</td>
          </tr>`
          )
          .join('');

  const subjectRows =
    subjects.length === 0
      ? `<tr><td colspan="4" class="muted">No study subjects recorded.</td></tr>`
      : subjects
          .map((s) => {
            const mins = Math.round(s.actualSecondsStudied / 60);
            return `
          <tr>
            <td><strong>${escapeHtml(s.name)}</strong></td>
            <td>${escapeHtml(s.scheduledTime)}</td>
            <td>${mins} / ${s.targetMinutes} min</td>
            <td>${
              s.isCompleted
                ? '<span class="pill ok">Completed</span>'
                : '<span class="pill pending">In Progress</span>'
            }</td>
          </tr>`;
          })
          .join('');

  const rewardRows =
    rewards.length === 0
      ? `<tr><td colspan="4" class="muted">No rewards in vault.</td></tr>`
      : rewards
          .map((r) => {
            const isClaimed = r.status === 'claimed';
            const isUnlocked = streak >= r.streakRequirement || r.status === 'unlocked';
            const statusHtml = isClaimed
              ? '<span class="pill ok">Claimed</span>'
              : isUnlocked
              ? '<span class="pill gold">Unlocked</span>'
              : '<span class="pill pending">Locked</span>';
            return `
          <tr>
            <td>${escapeHtml(r.icon)} <strong>${escapeHtml(r.title)}</strong><br><span class="muted">${escapeHtml(r.subtitle)}</span></td>
            <td>${r.streakRequirement}d Streak</td>
            <td>${statusHtml}</td>
            <td>${r.claimedAt ? escapeHtml(r.claimedAt.slice(0, 10)) : '—'}</td>
          </tr>`;
          })
          .join('');

  const eventRows =
    events.length === 0
      ? `<tr><td colspan="3" class="muted">No calendar events scheduled.</td></tr>`
      : events
          .slice()
          .sort((a, b) => `${a.dateStr}${a.time}`.localeCompare(`${b.dateStr}${b.time}`))
          .map(
            (ev) => `
          <tr>
            <td>${escapeHtml(ev.dateStr)}</td>
            <td>${escapeHtml(formatHHMM12Hour(ev.time))}</td>
            <td><strong>${escapeHtml(ev.title)}</strong></td>
          </tr>`
          )
          .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Cozy Vintage Journey Report — ${escapeHtml(user.name)}</title>
  <style>
    body { font-family: Georgia, 'Times New Roman', serif; background: #F6F0E5; color: #2D3D2B; margin: 0; padding: 24px; }
    .container { max-width: 820px; margin: 0 auto; background: #FFFDF8; border: 1px solid #D6BE92; border-radius: 20px; padding: 28px; box-shadow: 0 8px 30px rgba(45,61,43,0.08); }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #E5D3B3; padding-bottom: 16px; margin-bottom: 20px; gap: 12px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: 24px; color: #2F4F2F; }
    h2 { font-size: 16px; color: #2F4F2F; border-left: 4px solid #B68B58; padding-left: 10px; margin: 24px 0 10px; }
    .muted { color: #735943; font-size: 12px; font-family: system-ui, sans-serif; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .stat { background: #F6F0E5; border: 1px solid #E5D3B3; border-radius: 14px; padding: 12px; text-align: center; }
    .stat-label { font-size: 11px; color: #735943; font-family: system-ui, sans-serif; text-transform: uppercase; letter-spacing: 0.04em; }
    .stat-val { font-size: 20px; font-weight: bold; color: #2F4F2F; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-family: system-ui, sans-serif; font-size: 13px; margin-bottom: 12px; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #EFE5D3; }
    th { font-size: 11px; text-transform: uppercase; color: #735943; background: #FAF5EA; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
    .pill.ok { background: #E0EFE0; color: #265426; }
    .pill.gold { background: #FCEFC7; color: #8A5A00; }
    .pill.pending { background: #EFE8DA; color: #735943; }
    .print-btn { background: #2F4F2F; color: #fff; border: none; padding: 9px 16px; border-radius: 10px; cursor: pointer; font-weight: 600; font-size: 12px; }
    @media print { .no-print { display: none; } body { background: #fff; padding: 0; } .container { border: none; box-shadow: none; } }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>🌿 Cozy Vintage — Personal Discipline Report</h1>
        <div class="muted">Prepared for <strong>${escapeHtml(user.name)}</strong> • Generated on ${escapeHtml(todayIST)} (IST)</div>
        <div class="muted">${escapeHtml(challenge.title)} • Started ${escapeHtml(challenge.startDate)} • Day ${challenge.currentDay} of ${challenge.durationDays}</div>
      </div>
      <button class="print-btn no-print" onclick="window.print()">Print / Save as PDF</button>
    </div>

    <div class="stats">
      <div class="stat">
        <div class="stat-label">Current Rank</div>
        <div class="stat-val">${escapeHtml(currentRank.badge)} ${escapeHtml(currentRank.tier)}</div>
      </div>
      <div class="stat">
        <div class="stat-label">Lifetime XP</div>
        <div class="stat-val">${lifetimeXp.toLocaleString()}</div>
      </div>
      <div class="stat">
        <div class="stat-label">Current Streak</div>
        <div class="stat-val">${streak} Days</div>
      </div>
      <div class="stat">
        <div class="stat-label">Rewards Earned</div>
        <div class="stat-val">${claimedRewards.length} Claimed / ${unlockedRewards.length} Ready</div>
      </div>
    </div>

    <h2>Today's Snapshot (${escapeHtml(todayIST)})</h2>
    <p class="muted">
      💧 Hydration: <strong>${filledGlasses} / ${hydration.length} glasses</strong> (${totalWaterMl.toLocaleString()} / ${targetWaterMl.toLocaleString()} ml) &nbsp;|&nbsp;
      📚 Study Logged Today: <strong>${totalStudyMins} min</strong> &nbsp;|&nbsp;
      ✅ Habits Done Today: <strong>${habits.filter((h) => h.isCompleted).length} / ${habits.length}</strong>
    </p>

    <h2>Habits & Past Streaks</h2>
    <table>
      <thead><tr><th>Habit</th><th>Category</th><th>Schedule</th><th>Streak</th><th>Today</th></tr></thead>
      <tbody>${habitRows}</tbody>
    </table>

    <h2>Study Room Subjects</h2>
    <table>
      <thead><tr><th>Subject</th><th>Time Slot</th><th>Progress Today</th><th>Status</th></tr></thead>
      <tbody>${subjectRows}</tbody>
    </table>

    <h2>Achievements & Reward Vault</h2>
    <table>
      <thead><tr><th>Reward</th><th>Requirement</th><th>Status</th><th>Claimed On</th></tr></thead>
      <tbody>${rewardRows}</tbody>
    </table>

    <h2>Calendar Events</h2>
    <table>
      <thead><tr><th>Date</th><th>Time</th><th>Event</th></tr></thead>
      <tbody>${eventRows}</tbody>
    </table>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `cozy-vintage-report-${todayIST}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
