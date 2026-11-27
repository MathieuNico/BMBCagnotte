import { describe, expect, it } from 'vitest';
import { recapText, teamStats } from '../src/lib/calc';
import { demoBackend, DEMO_CODES, type Store } from '../src/lib/demo';
import type { Data } from '../src/lib/types';
import { parseEuros } from '../src/lib/util';

const team = { id: 't', name: 'Test', goalCents: 10000 };
const base = { teamId: 't', date: '2026-11-01' };
const data: Data = {
  teams: [team],
  players: [
    { id: 'a', teamId: 't', name: 'Alex', active: true },
    { id: 'b', teamId: 't', name: 'Bob', active: true },
  ],
  fineTypes: [],
  fines: [
    { ...base, id: 'f1', playerId: 'a', label: 'Chaussures', amountCents: 200 },
    { ...base, id: 'f2', playerId: 'a', label: 'Maillot', amountCents: 500 },
    { ...base, id: 'f3', playerId: 'b', label: 'Retard', amountCents: 200 },
  ],
  payments: [
    { ...base, id: 'p1', playerId: 'a', amountCents: 300 },
    { ...base, id: 'p2', playerId: 'b', amountCents: 1000 },
  ],
  movements: [
    { ...base, id: 'm1', label: 'Buvette', amountCents: 2000 },
    { ...base, id: 'm2', label: 'Acompte', amountCents: -500 },
  ],
};

describe('calculs', () => {
  const s = teamStats(data, team);

  it('calcule la caisse et le reste à encaisser', () => {
    expect(s.cash).toBe(300 + 1000 + 2000 - 500);
    expect(s.due).toBe(400); // l'avance de Bob ne compense pas la dette d'Alex
    expect(s.expected).toBe(3200);
    expect(s.players.map((p) => p.due)).toEqual([400, -800]);
  });

  it("répartit ce qui manque pour l'objectif", () => {
    expect(s.missing).toBe(6800);
    expect(s.missingPerPlayer).toBe(3400);
  });

  it('liste les joueurs en retard dans le récap', () => {
    expect(recapText(s)).toContain('• Alex');
    expect(recapText(s)).not.toContain('• Bob');
  });

  it('lit les montants saisis', () => {
    expect(parseEuros('2')).toBe(200);
    expect(parseEuros('2,5')).toBe(250);
    expect(parseEuros(' 12.05 € ')).toBe(1205);
    expect(parseEuros('-3')).toBeNull();
    expect(parseEuros('abc')).toBeNull();
    expect(parseEuros('1,234')).toBeNull();
  });
});

describe('mode démo', () => {
  const memory = (): Store => {
    const map = new Map<string, string>();
    return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
  };
  const payment = { id: 'x', teamId: 't1', playerId: 't1-p0', amountCents: 100, date: '2026-11-27' };

  it('applique les droits de chaque code', async () => {
    const api = demoBackend(memory());
    await expect(api.load('FAUX')).rejects.toMatchObject({ code: 'CODE_INVALIDE' });
    await expect(api.save(DEMO_CODES.club, 'payment', [payment])).rejects.toMatchObject({
      code: 'INTERDIT',
    });
    await expect(
      api.save(DEMO_CODES.manager, 'payment', [{ ...payment, teamId: 't2', playerId: 't2-p0' }]),
    ).rejects.toMatchObject({ code: 'INTERDIT' });
    await api.save(DEMO_CODES.manager, 'payment', [payment]);
    const snap = await api.load(DEMO_CODES.club);
    expect(snap.data.payments).toContainEqual(payment);
    expect(snap.codes).toBeNull();
  });

  it('protège les joueurs ayant un historique et supprime une équipe en entier', async () => {
    const api = demoBackend(memory());
    await expect(api.remove(DEMO_CODES.admin, 'player', 't1-p0')).rejects.toMatchObject({
      code: 'JOUEUR_AVEC_HISTORIQUE',
    });
    await api.remove(DEMO_CODES.admin, 'team', 't1');
    const { data: left } = await api.load(DEMO_CODES.admin);
    for (const list of [left.players, left.fines, left.payments, left.movements]) {
      expect(list.every((x) => x.teamId !== 't1')).toBe(true);
    }
  });
});
