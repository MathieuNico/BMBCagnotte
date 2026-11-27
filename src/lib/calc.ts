import type { Data, Fine, Player, Team } from './types';
import { formatEuros, today } from './util';

export interface PlayerStats {
  player: Player;
  fineCount: number;
  total: number;
}

export interface TeamStats {
  team: Team;
  fines: Fine[];
  /** Tous les joueurs, par ordre alphabétique */
  players: PlayerStats[];
  activeCount: number;
  total: number;
  thisMonth: number;
  averagePerPlayer: number;
  /** Ce qui manque pour atteindre le budget du week-end */
  missing: number;
  missingPerPlayer: number;
}

export interface Group {
  label: string;
  count: number;
  total: number;
}

export const sum = (list: { amountCents: number }[]) => list.reduce((t, x) => t + x.amountCents, 0);

export function teamStats(data: Data, team: Team, now = today()): TeamStats {
  const fines = data.fines.filter((f) => f.teamId === team.id);

  const players = data.players
    .filter((p) => p.teamId === team.id)
    .map((player): PlayerStats => {
      const own = fines.filter((f) => f.playerId === player.id);
      return { player, fineCount: own.length, total: sum(own) };
    })
    .sort((a, b) => a.player.name.localeCompare(b.player.name, 'fr'));

  const activeCount = players.filter((p) => p.player.active).length;
  const total = sum(fines);
  const missing = Math.max(0, team.goalCents - total);

  return {
    team,
    fines,
    players,
    activeCount,
    total,
    thisMonth: sum(fines.filter((f) => f.date.slice(0, 7) === now.slice(0, 7))),
    averagePerPlayer: activeCount ? Math.round(total / activeCount) : 0,
    missing,
    missingPerPlayer: activeCount ? Math.ceil(missing / activeCount) : 0,
  };
}

const motifKey = (label: string) => label.trim().toLocaleLowerCase('fr');

/** Amendes regroupées par motif, du plus gros montant au plus petit */
export function byMotif(fines: Fine[]): Group[] {
  const groups = new Map<string, Group>();
  for (const f of fines) {
    const key = motifKey(f.label);
    const g = groups.get(key) ?? { label: f.label.trim(), count: 0, total: 0 };
    g.count++;
    g.total += f.amountCents;
    groups.set(key, g);
  }
  return [...groups.values()].sort(
    (a, b) => b.total - a.total || a.label.localeCompare(b.label, 'fr'),
  );
}

export const OTHER_LABEL = 'Autres';

/**
 * Parts du graphique par motif : les `max` plus gros, le reste regroupé dans « Autres ».
 * L'ordre (donc la couleur) suit la première apparition du motif et non son classement,
 * pour qu'un motif garde sa couleur quand les montants évoluent.
 */
export function motifShares(fines: Fine[], max = 5): Group[] {
  const groups = byMotif(fines);
  const top = groups.slice(0, max);
  const rest = groups.slice(max);
  const firstSeen = (g: Group) =>
    fines
      .filter((f) => motifKey(f.label) === motifKey(g.label))
      .reduce((min, f) => (f.date < min ? f.date : min), '9999');
  top.sort(
    (a, b) => firstSeen(a).localeCompare(firstSeen(b)) || a.label.localeCompare(b.label, 'fr'),
  );
  if (rest.length) {
    top.push({
      label: OTHER_LABEL,
      count: rest.reduce((t, g) => t + g.count, 0),
      total: rest.reduce((t, g) => t + g.total, 0),
    });
  }
  return top;
}

/** « 2026-01 » décalé de n mois */
function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** Totaux des derniers mois (entre `min` et `max` mois, mois vides compris) */
export function monthly(fines: Fine[], now = today(), min = 3, max = 6) {
  const current = now.slice(0, 7);
  const first = fines.reduce((m, f) => (f.date.slice(0, 7) < m ? f.date.slice(0, 7) : m), current);
  let length = 1;
  while (length < max && (length < min || shiftMonth(current, 1 - length) > first)) length++;
  return Array.from({ length }, (_, i) => {
    const month = shiftMonth(current, i - length + 1);
    const own = fines.filter((f) => f.date.slice(0, 7) === month);
    return { month, count: own.length, total: sum(own) };
  });
}

/** Cagnotte cumulée, un point par jour ayant au moins une amende */
export function cumulative(fines: Fine[]) {
  const days = new Map<string, number>();
  for (const f of fines) days.set(f.date, (days.get(f.date) ?? 0) + f.amountCents);
  let total = 0;
  return [...days.keys()].sort().map((date) => ({ date, total: (total += days.get(date)!) }));
}

export function recapText(s: TeamStats): string {
  const lines = [`🏀 Cagnotte ${s.team.name} : ${formatEuros(s.total)}`];
  if (s.team.goalCents > 0) {
    lines.push(`Objectif week-end : ${formatEuros(s.team.goalCents)}`);
  }
  const ranked = s.players.filter((p) => p.total > 0).sort((a, b) => b.total - a.total);
  if (ranked.length) {
    lines.push('', 'Amendes par joueur :');
    for (const p of ranked) lines.push(`• ${p.player.name} : ${formatEuros(p.total)}`);
  }
  return lines.join('\n');
}
