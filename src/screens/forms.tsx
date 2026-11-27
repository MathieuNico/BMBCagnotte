import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Avatar } from '../components/ui';
import { useApp } from '../context';
import type { TeamStats } from '../lib/calc';
import { backend } from '../lib/backend';
import type { FineType, Player } from '../lib/types';
import { centsToInput, formatEuros, parseEuros, plural, today, uid } from '../lib/util';

type Done = { onDone: () => void };

const positive = (input: string) => {
  const cents = parseEuros(input);
  return cents && cents > 0 ? cents : null;
};

function AmountInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode="decimal"
        placeholder="2"
        required
      />
    </label>
  );
}

const OTHER = 'autre';

/** Ajout d'amendes : un motif, un ou plusieurs joueurs */
export function FineForm({
  stats,
  playerId,
  onDone,
}: { stats: TeamStats; playerId?: string } & Done) {
  const { snapshot, act, code, busy } = useApp();
  const teamId = stats.team.id;
  const types = snapshot.data.fineTypes
    .filter((t) => t.teamId === teamId)
    .sort((a, b) => a.amountCents - b.amountCents);
  const players = stats.players.map((s) => s.player).filter((p) => p.active || p.id === playerId);

  const [typeId, setTypeId] = useState(types.length ? '' : OTHER);
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [selected, setSelected] = useState<string[]>(playerId ? [playerId] : []);

  const type = types.find((t) => t.id === typeId);
  const finalLabel = type ? type.label : typeId === OTHER ? label.trim() : '';
  const cents = type ? type.amountCents : typeId === OTHER ? positive(amount) : null;
  const valid = !!finalLabel && !!cents && !!date && selected.length > 0;
  const everyone = players.length > 0 && selected.length === players.length;

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const rows = selected.map((id) => ({
      id: uid(),
      teamId,
      playerId: id,
      label: finalLabel,
      amountCents: cents,
      date,
    }));
    const text = rows.length > 1 ? `${rows.length} amendes ajoutées` : 'Amende ajoutée';
    if (await act(() => backend.save(code, 'fine', rows), text)) onDone();
  }

  const hint = !typeId
    ? 'Choisis un motif'
    : !selected.length
      ? 'Choisis au moins un joueur'
      : 'Complète le motif';

  return (
    <form onSubmit={submit}>
      <fieldset>
        <legend>Motif</legend>
        <div className="tiles">
          {types.map((t) => (
            <button
              type="button"
              key={t.id}
              aria-pressed={typeId === t.id}
              onClick={() => setTypeId(t.id)}
            >
              <span>{t.label}</span>
              <strong>{formatEuros(t.amountCents)}</strong>
            </button>
          ))}
          <button type="button" aria-pressed={typeId === OTHER} onClick={() => setTypeId(OTHER)}>
            <span>Autre motif</span>
            <strong>
              <Icon name="plus" size={18} />
            </strong>
          </button>
        </div>
      </fieldset>

      {typeId === OTHER && (
        <div className="fields rise">
          <label>
            Intitulé
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={80}
              required
            />
          </label>
          <AmountInput label="Montant (€)" value={amount} onChange={setAmount} />
        </div>
      )}

      <fieldset>
        <legend>
          Qui ?
          {players.length > 1 && (
            <button
              type="button"
              className="link"
              onClick={() => setSelected(everyone ? [] : players.map((p) => p.id))}
            >
              {everyone ? 'Personne' : 'Tout le monde'}
            </button>
          )}
        </legend>
        {players.length === 0 && <p className="muted">Ajoute d’abord des joueurs.</p>}
        <div className="people">
          {players.map((p) => (
            <button
              type="button"
              key={p.id}
              aria-pressed={selected.includes(p.id)}
              onClick={() => toggle(p.id)}
            >
              <span>
                <Avatar id={p.id} name={p.name} />
                <i>
                  <Icon name="check" size={12} />
                </i>
              </span>
              {p.name}
            </button>
          ))}
        </div>
      </fieldset>

      <label>
        Date
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </label>

      <div className="submit">
        <button className="primary" disabled={busy || !valid}>
          {valid
            ? `Ajouter ${selected.length > 1 ? plural(selected.length, 'amende') : 'l’amende'} · ${formatEuros(cents * selected.length)}`
            : hint}
        </button>
      </div>
    </form>
  );
}

export function FineTypeForm({ teamId, type, onDone }: { teamId: string; type?: FineType } & Done) {
  const { act, code, busy, confirm } = useApp();
  const [label, setLabel] = useState(type?.label ?? '');
  const [amount, setAmount] = useState(type ? centsToInput(type.amountCents) : '');
  const cents = positive(amount);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cents || !label.trim()) return;
    const row = { id: type?.id ?? uid(), teamId, label: label.trim(), amountCents: cents };
    if (await act(() => backend.save(code, 'fineType', [row]), 'Barème mis à jour')) onDone();
  }

  async function remove() {
    const yes = await confirm({
      title: `Retirer « ${type!.label} » ?`,
      text: 'Les amendes déjà données restent dans l’historique.',
      action: 'Retirer',
    });
    if (yes && (await act(() => backend.remove(code, 'fineType', type!.id), 'Motif retiré'))) {
      onDone();
    }
  }

  return (
    <form onSubmit={submit}>
      <label>
        Motif
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={80}
          placeholder="Oubli de chaussures"
          required
        />
      </label>
      <AmountInput label="Montant (€)" value={amount} onChange={setAmount} />
      <button className="primary" disabled={busy || !cents || !label.trim()}>
        Enregistrer
      </button>
      {type && (
        <button type="button" className="danger" disabled={busy} onClick={remove}>
          <Icon name="trash" size={18} /> Retirer du barème
        </button>
      )}
    </form>
  );
}

export function NewPlayersForm({ teamId, onDone }: { teamId: string } & Done) {
  const { act, code, busy } = useApp();
  const [names, setNames] = useState('');
  const list = names
    .split(/[\n,;]/)
    .map((n) => n.trim().slice(0, 60))
    .filter(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!list.length) return;
    const rows = list.map((name) => ({ id: uid(), teamId, name, active: true }));
    const text = rows.length > 1 ? `${rows.length} joueurs ajoutés` : 'Joueur ajouté';
    if (await act(() => backend.save(code, 'player', rows), text)) onDone();
  }

  return (
    <form onSubmit={submit}>
      <label>
        Un nom par ligne
        <textarea
          value={names}
          onChange={(e) => setNames(e.target.value)}
          rows={6}
          placeholder={'Lucas\nKarim\nThéo'}
          required
        />
      </label>
      <button className="primary" disabled={busy || !list.length}>
        {list.length > 1 ? `Ajouter ${list.length} joueurs` : 'Ajouter'}
      </button>
    </form>
  );
}

export function EditPlayerForm({ player, onDone }: { player: Player } & Done) {
  const { act, code, busy, confirm } = useApp();
  const [name, setName] = useState(player.name);
  const save = (next: Player, text: string) =>
    act(() => backend.save(code, 'player', [next]), text);

  async function remove() {
    const yes = await confirm({
      title: `Supprimer ${player.name} ?`,
      text: 'C’est définitif.',
      action: 'Supprimer',
    });
    if (yes && (await act(() => backend.remove(code, 'player', player.id), 'Joueur supprimé'))) {
      onDone();
    }
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (name.trim() && (await save({ ...player, name: name.trim() }, 'Joueur modifié')))
          onDone();
      }}
    >
      <label>
        Nom
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
      </label>
      <button className="primary" disabled={busy || !name.trim()}>
        Enregistrer
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          const next = { ...player, active: !player.active };
          if (await save(next, next.active ? 'Joueur réintégré' : 'Joueur retiré de l’effectif'))
            onDone();
        }}
      >
        {player.active ? 'Retirer de l’effectif' : 'Réintégrer dans l’effectif'}
      </button>
      <button type="button" className="danger" disabled={busy} onClick={remove}>
        <Icon name="trash" size={18} /> Supprimer
      </button>
    </form>
  );
}
