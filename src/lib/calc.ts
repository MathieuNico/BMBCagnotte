import type { Data, Player, Team } from './types';
import { formatEuros } from './util';

export interface PlayerStats {
  player: Player;
  fineCount: number;
  fined: number;
  paid: number;
  /** Reste à payer (négatif = le joueur a de l'avance) */
  due: number;
}

export interface TeamStats {
  team: Team;
  players: PlayerStats[];
  activeCount: number;
  fined: number;
  paid: number;
  /** Total restant à encaisser auprès des joueurs */
  due: number;
  income: number;
  expenses: number;
  /** Argent réellement disponible */
  cash: number;
  /** Disponible + à encaisser */
  expected: number;
  /** Ce qui manque pour atteindre l'objectif, une fois tout encaissé */
  missing: number;
  missingPerPlayer: number;
  averageFined: number;
}

const sum = (list: { amountCents: number }[]) => list.reduce((t, x) => t + x.amountCents, 0);

export function teamStats(data: Data, team: Team): TeamStats {
  const fines = data.fines.filter((f) => f.teamId === team.id);
  const payments = data.payments.filter((p) => p.teamId === team.id);
  const movements = data.movements.filter((m) => m.teamId === team.id);

  const players = data.players
    .filter((p) => p.teamId === team.id)
    .map((player): PlayerStats => {
      const own = fines.filter((f) => f.playerId === player.id);
      const fined = sum(own);
      const paid = sum(payments.filter((p) => p.playerId === player.id));
      return { player, fineCount: own.length, fined, paid, due: fined - paid };
    })
    .sort((a, b) => a.player.name.localeCompare(b.player.name, 'fr'));

  const activeCount = players.filter((p) => p.player.active).length;
  const fined = sum(fines);
  const paid = sum(payments);
  // L'avance d'un joueur ne compense pas la dette d'un autre
  const due = players.reduce((t, p) => t + Math.max(0, p.due), 0);
  const income = sum(movements.filter((m) => m.amountCents > 0));
  // « 0 - x » plutôt que « -x » : évite d'afficher « -0,00 € »
  const expenses = 0 - sum(movements.filter((m) => m.amountCents < 0));
  const cash = paid + income - expenses;
  const expected = cash + due;
  const missing = Math.max(0, team.goalCents - expected);

  return {
    team,
    players,
    activeCount,
    fined,
    paid,
    due,
    income,
    expenses,
    cash,
    expected,
    missing,
    missingPerPlayer: activeCount ? Math.ceil(missing / activeCount) : 0,
    averageFined: activeCount ? Math.round(fined / activeCount) : 0,
  };
}

export function recapText(s: TeamStats): string {
  const lines = [
    `🏀 Cagnotte ${s.team.name}`,
    `En caisse : ${formatEuros(s.cash)}`,
    `À encaisser : ${formatEuros(s.due)}`,
  ];
  if (s.team.goalCents > 0) {
    lines.push(`Objectif week-end : ${formatEuros(s.team.goalCents)}`);
  }
  const debtors = s.players.filter((p) => p.due > 0).sort((a, b) => b.due - a.due);
  if (debtors.length) {
    lines.push('', 'Reste à payer :');
    for (const p of debtors) lines.push(`• ${p.player.name} : ${formatEuros(p.due)}`);
  }
  return lines.join('\n');
}
