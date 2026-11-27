import { describe, expect, it } from 'vitest';
import { cumulative, monthly, motifShares, recapText, teamStats } from '../src/lib/calc';
import { demoBackend, DEMO_CODES, type Store } from '../src/lib/demo';
import type { Data, Fine } from '../src/lib/types';
import { formatEuros, parseEuros } from '../src/lib/util';

const team = { id: 't', name: 'Test', goalCents: 10000 };
const fine = (id: string, playerId: string, label: string, amountCents: number, date: string) =>
  ({ id, teamId: 't', playerId, label, amountCents, date }) satisfies Fine;
const data: Data = {
  teams: [team],
  players: [
    { id: 'a', teamId: 't', name: 'Alex', active: true },
    { id: 'b', teamId: 't', name: 'Bob', active: true },
    { id: 'c', teamId: 't', name: 'Zoé', active: false },
  ],
  fineTypes: [],
  fines: [
    fine('f1', 'a', 'Chaussures', 200, '2026-09-10'),
    fine('f2', 'a', 'Maillot', 500, '2026-11-01'),
    fine('f3', 'b', 'chaussures ', 200, '2026-11-01'),
  ],
};

describe('calculs', () => {
  const s = teamStats(data, team, '2026-11-27');

  it('calcule la cagnotte par équipe et par joueur', () => {
    expect(s.total).toBe(900);
    expect(s.thisMonth).toBe(700);
    expect(s.players.map((p) => p.total)).toEqual([700, 200, 0]);
    expect(s.averagePerPlayer).toBe(450); // joueurs actifs seulement
  });

  it("répartit ce qui manque pour l'objectif", () => {
    expect(s.missing).toBe(9100);
    expect(s.missingPerPlayer).toBe(4550);
  });

  it('regroupe par motif et plie le reste dans « Autres »', () => {
    expect(motifShares(s.fines).map((g) => [g.label, g.count, g.total])).toEqual([
      ['Chaussures', 2, 400],
      ['Maillot', 1, 500],
    ]);
    expect(motifShares(s.fines, 1).map((g) => g.label)).toEqual(['Maillot', 'Autres']);
  });

  it('suit la cagnotte dans le temps, mois vides compris', () => {
    expect(monthly(s.fines, '2026-11-27').map((m) => [m.month, m.total])).toEqual([
      ['2026-09', 200],
      ['2026-10', 0],
      ['2026-11', 700],
    ]);
    expect(monthly([], '2026-01-15').map((m) => m.month)).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
    ]);
    expect(monthly([fine('o', 'a', 'x', 1, '2024-01-01')], '2026-11-27')).toHaveLength(6);
    expect(cumulative(s.fines)).toEqual([
      { date: '2026-09-10', total: 200 },
      { date: '2026-11-01', total: 900 },
    ]);
  });

  it('prépare le récap à partager', () => {
    expect(recapText(s)).toContain('• Alex');
    expect(recapText(s)).not.toContain('Zoé');
  });

  it('lit et affiche les montants', () => {
    expect(parseEuros('2')).toBe(200);
    expect(parseEuros('2,5')).toBe(250);
    expect(parseEuros(' 12.05 € ')).toBe(1205);
    expect(parseEuros('-3')).toBeNull();
    expect(parseEuros('abc')).toBeNull();
    expect(parseEuros('1,234')).toBeNull();
    expect(formatEuros(200)).toMatch(/^2\s€$/);
    expect(formatEuros(250)).toMatch(/^2,50\s€$/);
  });
});

describe('mode démo', () => {
  const memory = (): Store => {
    const map = new Map<string, string>();
    return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
  };
  const own = { ...fine('x', 't1-p0', 'Retard', 100, '2026-11-27'), teamId: 't1' };

  it('applique les droits de chaque code', async () => {
    const api = demoBackend(memory());
    await expect(api.load('FAUX')).rejects.toMatchObject({ code: 'CODE_INVALIDE' });
    await expect(api.save(DEMO_CODES.club, 'fine', [own])).rejects.toMatchObject({
      code: 'INTERDIT',
    });
    await expect(
      api.save(DEMO_CODES.manager, 'fine', [{ ...own, teamId: 't2', playerId: 't2-p0' }]),
    ).rejects.toMatchObject({ code: 'INTERDIT' });
    await api.save(DEMO_CODES.manager, 'fine', [own]);
    const snap = await api.load(DEMO_CODES.club);
    expect(snap.data.fines).toContainEqual(own);
    expect(snap.codes).toBeNull();
  });

  it('protège les joueurs ayant des amendes et supprime une équipe en entier', async () => {
    const api = demoBackend(memory());
    await expect(api.remove(DEMO_CODES.admin, 'player', 't1-p0')).rejects.toMatchObject({
      code: 'JOUEUR_AVEC_HISTORIQUE',
    });
    await api.remove(DEMO_CODES.admin, 'team', 't1');
    const { data: left } = await api.load(DEMO_CODES.admin);
    for (const list of [left.players, left.fineTypes, left.fines]) {
      expect(list.every((x) => x.teamId !== 't1')).toBe(true);
    }
  });
});
