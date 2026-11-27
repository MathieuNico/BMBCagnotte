import { useState } from 'react';
import { Sheet } from '../components/ui';
import { useApp } from '../context';
import { backend } from '../lib/backend';
import type { Team } from '../lib/types';
import { centsToInput, formatCode, parseEuros, uid } from '../lib/util';

const DEFAULT_FINES: [string, number][] = [
  ['Oubli de chaussures', 200],
  ['Retard à l’entraînement', 200],
  ['Absence non prévenue', 500],
  ['Oubli de maillot', 500],
  ['Faute technique', 500],
];

/** Création (sans team) ou modification d'une équipe */
export function TeamForm({ team, onDone }: { team?: Team; onDone: () => void }) {
  const { act, code, busy, snapshot } = useApp();
  const [name, setName] = useState(team?.name ?? '');
  const [goal, setGoal] = useState(team?.goalCents ? centsToInput(team.goalCents) : '');
  const goalCents = goal.trim() ? parseEuros(goal) : 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || goalCents === null) return;
    const id = team?.id ?? uid();
    const ok = await act(
      async () => {
        await backend.save(code, 'team', [{ id, name: name.trim(), goalCents }]);
        if (!team) {
          await backend.save(
            code,
            'fineType',
            DEFAULT_FINES.map(([label, amountCents]) => ({
              id: uid(),
              teamId: id,
              label,
              amountCents,
            })),
          );
        }
      },
      team ? 'Équipe mise à jour' : 'Équipe créée',
    );
    if (ok) onDone();
  }

  async function remove() {
    if (!confirm(`Supprimer « ${team!.name} » avec tous ses joueurs, amendes et paiements ?`)) {
      return;
    }
    if (await act(() => backend.remove(code, 'team', team!.id), 'Équipe supprimée')) {
      location.hash = '';
    }
  }

  return (
    <form onSubmit={submit}>
      <label>
        Nom de l’équipe
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
      </label>
      <label>
        Budget du week-end en € (facultatif)
        <input
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          inputMode="decimal"
          placeholder="600"
        />
      </label>
      {goalCents === null && <p className="error">Montant invalide.</p>}
      <button className="primary" disabled={busy || !name.trim() || goalCents === null}>
        Enregistrer
      </button>
      {team && snapshot.session.role === 'admin' && (
        <button type="button" className="danger" disabled={busy} onClick={remove}>
          Supprimer l’équipe
        </button>
      )}
    </form>
  );
}

export function CodesSheet({ onClose }: { onClose: () => void }) {
  const { snapshot, code, busy, act, toast } = useApp();
  const codes = snapshot.codes;
  if (!codes) return null;

  const entries = [
    { target: 'club', title: 'Club', help: 'Consultation de toutes les équipes', value: codes.club },
    ...snapshot.data.teams.map((t) => ({
      target: t.id,
      title: t.name,
      help: 'Trésorier : peut modifier cette équipe',
      value: codes.teams[t.id],
    })),
  ];

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast('Code copié');
    } catch {
      toast('Copie impossible : note le code à la main');
    }
  }

  return (
    <Sheet title="Codes d’accès" onClose={onClose}>
      {entries.map((entry) => (
        <div key={entry.target} className="card">
          <h3>{entry.title}</h3>
          <p className="muted">{entry.help}</p>
          <p className="code">{formatCode(entry.value ?? '')}</p>
          <div className="actions">
            <button onClick={() => copy(formatCode(entry.value))}>Copier</button>
            <button
              disabled={busy}
              onClick={() =>
                confirm(
                  'Générer un nouveau code ? L’ancien ne marchera plus pour personne.',
                ) && act(() => backend.resetCode(code, entry.target), 'Nouveau code généré')
              }
            >
              Changer
            </button>
          </div>
        </div>
      ))}
    </Sheet>
  );
}
