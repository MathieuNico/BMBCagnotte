import { useState } from 'react';
import { useApp } from '../context';
import { backend } from '../lib/backend';
import type { TeamStats } from '../lib/calc';
import type { FineType, Player } from '../lib/types';
import { centsToInput, formatEuros, parseEuros, today, uid } from '../lib/util';

type Done = { onDone: () => void };

const positive = (input: string) => {
  const cents = parseEuros(input);
  return cents && cents > 0 ? cents : null;
};

function AmountDate(props: {
  amount: string;
  setAmount: (v: string) => void;
  date?: string;
  setDate?: (v: string) => void;
  amountLabel?: string;
}) {
  return (
    <div className="fields">
      <label>
        {props.amountLabel ?? 'Montant (€)'}
        <input
          value={props.amount}
          onChange={(e) => props.setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="2"
          required
        />
      </label>
      {props.setDate && (
        <label>
          Date
          <input
            type="date"
            value={props.date}
            onChange={(e) => props.setDate!(e.target.value)}
            required
          />
        </label>
      )}
    </div>
  );
}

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

  const [typeId, setTypeId] = useState('');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [selected, setSelected] = useState<string[]>(playerId ? [playerId] : []);
  const cents = positive(amount);
  const valid = !!label.trim() && !!cents && !!date && selected.length > 0;

  function pick(type: FineType) {
    setTypeId(type.id);
    setLabel(type.label);
    setAmount(centsToInput(type.amountCents));
  }

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const rows = selected.map((id) => ({
      id: uid(),
      teamId,
      playerId: id,
      label: label.trim(),
      amountCents: cents,
      date,
    }));
    const text = rows.length > 1 ? `${rows.length} amendes ajoutées` : 'Amende ajoutée';
    if (await act(() => backend.save(code, 'fine', rows), text)) onDone();
  }

  return (
    <form onSubmit={submit}>
      <fieldset>
        <legend>Joueur(s)</legend>
        {players.length === 0 && <p className="muted">Ajoute d’abord des joueurs.</p>}
        <div className="chips">
          {players.map((p) => (
            <button
              type="button"
              key={p.id}
              aria-pressed={selected.includes(p.id)}
              onClick={() => toggle(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Motif</legend>
        <div className="chips">
          {types.map((t) => (
            <button type="button" key={t.id} aria-pressed={typeId === t.id} onClick={() => pick(t)}>
              {t.label} · {formatEuros(t.amountCents)}
            </button>
          ))}
        </div>
      </fieldset>
      <label>
        Intitulé
        <input
          value={label}
          onChange={(e) => {
            setLabel(e.target.value);
            setTypeId('');
          }}
          maxLength={80}
          placeholder="Choisis ci-dessus ou écris ici"
          required
        />
      </label>
      <AmountDate
        amount={amount}
        setAmount={setAmount}
        date={date}
        setDate={setDate}
        amountLabel="Montant par joueur (€)"
      />
      <button className="primary" disabled={busy || !valid}>
        {valid && selected.length > 1
          ? `Ajouter ${selected.length} amendes (${formatEuros(cents * selected.length)})`
          : 'Ajouter l’amende'}
      </button>
    </form>
  );
}

export function PaymentForm({
  stats,
  playerId,
  onDone,
}: { stats: TeamStats; playerId: string } & Done) {
  const { act, code, busy } = useApp();
  const player = stats.players.find((p) => p.player.id === playerId)!;
  const [amount, setAmount] = useState(player.due > 0 ? centsToInput(player.due) : '');
  const [date, setDate] = useState(today);
  const cents = positive(amount);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cents) return;
    const row = { id: uid(), teamId: stats.team.id, playerId, amountCents: cents, date };
    if (await act(() => backend.save(code, 'payment', [row]), 'Paiement enregistré')) onDone();
  }

  return (
    <form onSubmit={submit}>
      <p>
        <strong>{player.player.name}</strong>
        {player.due > 0 ? ` doit ${formatEuros(player.due)}.` : ' n’a rien à payer.'}
      </p>
      <AmountDate
        amount={amount}
        setAmount={setAmount}
        date={date}
        setDate={setDate}
        amountLabel="Montant reçu (€)"
      />
      <button className="primary" disabled={busy || !cents || !date}>
        Encaisser {cents ? formatEuros(cents) : ''}
      </button>
    </form>
  );
}

export function MovementForm({ teamId, onDone }: { teamId: string } & Done) {
  const { act, code, busy } = useApp();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const cents = positive(amount);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cents || !label.trim()) return;
    const row = {
      id: uid(),
      teamId,
      label: label.trim(),
      amountCents: kind === 'expense' ? -cents : cents,
      date,
    };
    if (await act(() => backend.save(code, 'movement', [row]), 'Opération enregistrée')) onDone();
  }

  return (
    <form onSubmit={submit}>
      <div className="segmented">
        <button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>
          Dépense
        </button>
        <button type="button" aria-pressed={kind === 'income'} onClick={() => setKind('income')}>
          Recette
        </button>
      </div>
      <label>
        Intitulé
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={80}
          placeholder={kind === 'expense' ? 'Acompte du gîte' : 'Buvette, tombola…'}
          required
        />
      </label>
      <AmountDate amount={amount} setAmount={setAmount} date={date} setDate={setDate} />
      <button className="primary" disabled={busy || !cents || !label.trim() || !date}>
        Enregistrer
      </button>
    </form>
  );
}

export function FineTypeForm({
  teamId,
  type,
  onDone,
}: { teamId: string; type?: FineType } & Done) {
  const { act, code, busy } = useApp();
  const [label, setLabel] = useState(type?.label ?? '');
  const [amount, setAmount] = useState(type ? centsToInput(type.amountCents) : '');
  const cents = positive(amount);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!cents || !label.trim()) return;
    const row = { id: type?.id ?? uid(), teamId, label: label.trim(), amountCents: cents };
    if (await act(() => backend.save(code, 'fineType', [row]), 'Barème mis à jour')) onDone();
  }

  return (
    <form onSubmit={submit}>
      <label>
        Motif
        <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} required />
      </label>
      <AmountDate amount={amount} setAmount={setAmount} />
      <button className="primary" disabled={busy || !cents || !label.trim()}>
        Enregistrer
      </button>
      {type && (
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={async () => {
            if (!confirm(`Retirer « ${type.label} » du barème ? Les amendes déjà données restent.`))
              return;
            if (await act(() => backend.remove(code, 'fineType', type.id), 'Motif supprimé'))
              onDone();
          }}
        >
          Supprimer du barème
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
  const { act, code, busy } = useApp();
  const [name, setName] = useState(player.name);
  const save = (next: Player, text: string) =>
    act(() => backend.save(code, 'player', [next]), text);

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
      <button
        type="button"
        className="danger"
        disabled={busy}
        onClick={async () => {
          if (!confirm(`Supprimer définitivement ${player.name} ?`)) return;
          if (await act(() => backend.remove(code, 'player', player.id), 'Joueur supprimé'))
            onDone();
        }}
      >
        Supprimer
      </button>
    </form>
  );
}
