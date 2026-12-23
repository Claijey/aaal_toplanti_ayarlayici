import { MODE_LABEL } from './constants';
import { periodRange, timeRange } from './optimizer';
import type { Candidate, ClubProfile } from './types';

/**
 * WhatsApp grubuna yapıştırmak için düz metin (emojisiz) toplantı özeti üretir.
 */
export function buildSummary(
  c: Candidate,
  profile: ClubProfile,
  totalMembers: number,
  lunch?: { start: string; end: string; afterPeriod: number } | null,
): string {
  const modes = c.modes.map((m) => MODE_LABEL[m]).join(', ');
  const avg = c.average.toFixed(1).replace('.', ',');
  const ease = Math.round(c.easeRatio * 100);
  const lines: string[] = [
    `${profile.name} — Toplantı Önerisi`,
    `${c.dayName}, ${timeRange(c)} (${periodRange(c)})`,
    `Mod: ${modes} | Skor: ${c.score.toFixed(1).replace('.', ',')}/100`,
    `Hacim: ${c.volume} kişi-ders | Ort: ${avg}/${totalMembers} kişi | Min: ${c.minAttendance} kişi | Kapsam: ${c.coveredClasses}/${c.totalClasses} şube | İzin kolaylığı: %${ease}`,
    '',
    'Ders Ders Katılım:',
  ];

  for (const d of c.details) {
    const att = d.attending.length
      ? d.attending.map((a) => `${a.className} (${a.members}k - ${a.code})`).join(', ')
      : 'Yok';
    const blk = d.blocked.length
      ? d.blocked.map((b) => `${b.className} (${b.members}k - ${b.code}: ${b.label})`).join(', ')
      : 'Yok';
    lines.push(`${d.period.index}. ders (${d.period.start}–${d.period.end}) — ${d.attendees}/${totalMembers} kişi`);
    lines.push(`  Katılan: ${att}`);
    lines.push(`  Korunan: ${blk}`);
  }

  if (lunch) {
    lines.push('');
    lines.push(`Not: Öğle arası ${lunch.start}–${lunch.end} (sıfır ders kaybı).`);
  }

  return lines.join('\n');
}

/**
 * Öğle arası sıfır kayıp seçeneği için WhatsApp özet metni.
 */
export function buildLunchSummary(
  profile: ClubProfile,
  totalMembers: number,
  lunch: { start: string; end: string; afterPeriod: number },
): string {
  const classes = profile.participants
    .filter((p) => p.members > 0)
    .map((p) => `${p.className} (${p.members}k)`)
    .join(', ');
  return [
    `${profile.name} — Öğle Arası Seçeneği`,
    `${lunch.start}–${lunch.end} (${lunch.afterPeriod}. ve ${lunch.afterPeriod + 1}. ders arası)`,
    `Ders kaybı: 0 | Katılım: ${totalMembers}/${totalMembers} kişi`,
    classes ? `Şubeler: ${classes}` : 'Şube seçilmedi.',
  ].join('\n');
}
