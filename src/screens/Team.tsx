import { useCallback, useState } from 'react';
import { DueBadge, Empty, Progress, Sheet, Stat } from '../components/ui';
import { useApp } from '../context';
import { backend } from '../lib/backend';
import { recapText, teamStats, type PlayerStats, type TeamStats } from '../lib/calc';
import type { Entity, FineType, Team } from '../lib/types';
import { formatDate, formatEuros } from '../lib/util';
import { TeamForm } from './Admin';
import {
  EditPlayerForm,
  FineForm,
  FineTypeForm,
  MovementForm,
  NewPlayersForm,
  PaymentForm,
} from './forms';

const TABS = [
  ['resume', '📊', 'Résumé'],
  ['joueurs', '👥', 'Joueurs'],
  ['amendes', '🟨', 'Amendes'],
  ['caisse', '💶', 'Caisse'],
] as const;

type Panel =
  | { kind: 'team' }
  | { kind: 'newPlayers' }
  | { kind: 'player'; id: string }
  | { kind: 'editPlayer'; id: string }
  | { kind: 'fine'; playerId?: string }
  | { kind: 'payment'; playerId: string }
  | { kind: 'movement' }
  | { kind: 'fineType'; type?: FineType };

type Open = (panel: Panel) => void;

export function TeamScreen({ team, tab }: { team: Team; tab?: string }) {
  const { snapshot, canEdit } = useApp();
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = useCallback(() => setPanel(null), []);
  const stats = teamStats(snapshot.data, team);
  const editable = canEdit(team.id);
  const current = TABS.find(([id]) => id === tab)?.[0] ?? 'resume';
  const props = { stats, editable, open: setPanel };

  return (
    <main className="with-tabs">
      <header className="top">
        <a className="icon" href="#/" aria-label="Retour aux équipes">
          ‹
        </a>
        <div>
          <h1>{team.name}</h1>
          <span className="muted">{editable ? 'Tu peux modifier' : 'Consultation'}</span>
        </div>
        {editable && (
          <button
            className="icon"
            onClick={() => setPanel({ kind: 'team' })}
            aria-label="Réglages de l’équipe"
          >
            ⚙
          </button>
        )}
      </header>

      {current === 'resume' && <Summary {...props} />}
      {current === 'joueurs' && <Players {...props} />}
      {current === 'amendes' && <Fines {...props} />}
      {current === 'caisse' && <Cash {...props} />}

      <nav className="tabs">
        {TABS.map(([id, icon, label]) => (
          <a
            key={id}
            href={`#/equipe/${team.id}/${id}`}
            aria-current={current === id ? 'page' : undefined}
          >
            <span aria-hidden="true">{icon}</span>
            {label}
          </a>
        ))}
      </nav>

      {panel && <PanelSheet panel={panel} stats={stats} editable={editable} open={setPanel} close={close} />}
    </main>
  );
}

interface TabProps {
  stats: TeamStats;
  editable: boolean;
  open: Open;
}

function Summary({ stats }: TabProps) {
  const { toast } = useApp();
  const { team } = stats;
  const top = stats.players
    .filter((p) => p.fined > 0)
    .sort((a, b) => b.fined - a.fined)
    .slice(0, 3);

  async function share() {
    const text = recapText(stats);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast('Récap copié : colle-le dans le groupe');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Partage impossible sur cet appareil');
    }
  }

  return (
    <>
      <section className="hero">
        <span>En caisse</span>
        <strong>{formatEuros(stats.cash)}</strong>
        <div className="stats">
          <Stat label="À encaisser" cents={stats.due} tone="bad" />
          <Stat label="Total prévu" cents={stats.expected} />
        </div>
      </section>

      {team.goalCents > 0 && (
        <section className="card">
          <div className="row">
            <h3>Objectif week-end</h3>
            <strong>{formatEuros(team.goalCents)}</strong>
          </div>
          <Progress cash={stats.cash} expected={stats.expected} goal={team.goalCents} />
          {stats.missing > 0 ? (
            <p>
              Il manque <strong>{formatEuros(stats.missing)}</strong>
              {stats.activeCount > 0 && (
                <>
                  , soit <strong>{formatEuros(stats.missingPerPlayer)}</strong> par joueur
                </>
              )}{' '}
              <span className="muted">(une fois toutes les amendes payées)</span>
            </p>
          ) : (
            <p className="good">Objectif atteint une fois tout encaissé 🎉</p>
          )}
        </section>
      )}

      <section className="card">
        <div className="stats">
          <Stat label="Total des amendes" cents={stats.fined} />
          <Stat label="Moyenne par joueur" cents={stats.averageFined} />
        </div>
      </section>

      {top.length > 0 && (
        <section className="card">
          <h3>Les plus généreux 🏆</h3>
          <ol className="podium">
            {top.map((p) => (
              <li key={p.player.id}>
                <span>{p.player.name}</span>
                <strong>{formatEuros(p.fined)}</strong>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="actions">
        <button onClick={share}>Partager le récap</button>
      </div>
    </>
  );
}

function Players({ stats, editable, open }: TabProps) {
  const row = (p: PlayerStats) => (
    <li key={p.player.id}>
      <button className="item" onClick={() => open({ kind: 'player', id: p.player.id })}>
        <span>
          <strong>{p.player.name}</strong>
          <small>
            {p.fineCount} amende{p.fineCount > 1 ? 's' : ''} · {formatEuros(p.fined)} au total
          </small>
        </span>
        <DueBadge due={p.due} />
      </button>
    </li>
  );
  const active = stats.players.filter((p) => p.player.active);
  const inactive = stats.players.filter((p) => !p.player.active);

  return (
    <>
      {editable && (
        <div className="actions">
          <button className="primary" onClick={() => open({ kind: 'newPlayers' })}>
            + Ajouter des joueurs
          </button>
        </div>
      )}
      {active.length === 0 && <Empty>Aucun joueur dans l’effectif.</Empty>}
      <ul className="list">{active.map(row)}</ul>
      {inactive.length > 0 && (
        <>
          <h2>Hors effectif</h2>
          <ul className="list faded">{inactive.map(row)}</ul>
        </>
      )}
    </>
  );
}

interface Line {
  id: string;
  entity: Entity;
  title: string;
  date: string;
  cents: number;
  tone: 'good' | 'bad' | 'neutral';
}

const byDate = (a: Line, b: Line) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title);

function History({ lines, editable }: { lines: Line[]; editable: boolean }) {
  const { act, code, busy } = useApp();
  if (!lines.length) return <Empty>Rien pour le moment.</Empty>;
  return (
    <ul className="list">
      {[...lines].sort(byDate).map((l) => (
        <li key={l.id} className="item">
          <span>
            <strong>{l.title}</strong>
            <small>{formatDate(l.date)}</small>
          </span>
          <strong className={l.tone}>{formatEuros(l.cents)}</strong>
          {editable && (
            <button
              className="icon small"
              disabled={busy}
              aria-label={`Supprimer ${l.title}`}
              onClick={() =>
                confirm(`Supprimer « ${l.title} » (${formatEuros(l.cents)}) ?`) &&
                act(() => backend.remove(code, l.entity, l.id), 'Ligne supprimée')
              }
            >
              ✕
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Fines({ stats, editable, open }: TabProps) {
  const { snapshot } = useApp();
  const [view, setView] = useState<'history' | 'scale'>('history');
  const teamId = stats.team.id;
  const names = new Map(stats.players.map((p) => [p.player.id, p.player.name]));
  const lines: Line[] = snapshot.data.fines
    .filter((f) => f.teamId === teamId)
    .map((f) => ({
      id: f.id,
      entity: 'fine',
      title: `${names.get(f.playerId)} : ${f.label}`,
      date: f.date,
      cents: f.amountCents,
      tone: 'neutral',
    }));
  const types = snapshot.data.fineTypes
    .filter((t) => t.teamId === teamId)
    .sort((a, b) => a.amountCents - b.amountCents);

  return (
    <>
      <div className="segmented">
        <button aria-pressed={view === 'history'} onClick={() => setView('history')}>
          Historique
        </button>
        <button aria-pressed={view === 'scale'} onClick={() => setView('scale')}>
          Barème
        </button>
      </div>
      {view === 'history' ? (
        <>
          {editable && (
            <div className="actions">
              <button className="primary" onClick={() => open({ kind: 'fine' })}>
                + Nouvelle amende
              </button>
            </div>
          )}
          <History lines={lines} editable={editable} />
        </>
      ) : (
        <>
          {editable && (
            <div className="actions">
              <button className="primary" onClick={() => open({ kind: 'fineType' })}>
                + Nouveau motif
              </button>
            </div>
          )}
          {types.length === 0 && <Empty>Aucun motif dans le barème.</Empty>}
          <ul className="list">
            {types.map((t) => (
              <li key={t.id}>
                <button
                  className="item"
                  disabled={!editable}
                  onClick={() => open({ kind: 'fineType', type: t })}
                >
                  <span>
                    <strong>{t.label}</strong>
                  </span>
                  <strong>{formatEuros(t.amountCents)}</strong>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Cash({ stats, editable, open }: TabProps) {
  const { snapshot } = useApp();
  const teamId = stats.team.id;
  const names = new Map(stats.players.map((p) => [p.player.id, p.player.name]));
  const lines: Line[] = [
    ...snapshot.data.payments
      .filter((p) => p.teamId === teamId)
      .map((p): Line => ({
        id: p.id,
        entity: 'payment',
        title: `Paiement de ${names.get(p.playerId)}`,
        date: p.date,
        cents: p.amountCents,
        tone: 'good',
      })),
    ...snapshot.data.movements
      .filter((m) => m.teamId === teamId)
      .map((m): Line => ({
        id: m.id,
        entity: 'movement',
        title: m.label,
        date: m.date,
        cents: m.amountCents,
        tone: m.amountCents > 0 ? 'good' : 'bad',
      })),
  ];

  return (
    <>
      <section className="card">
        <div className="stats">
          <Stat label="Payé par les joueurs" cents={stats.paid} />
          <Stat label="Autres recettes" cents={stats.income} />
          <Stat label="Dépenses" cents={stats.expenses} />
          <Stat label="En caisse" cents={stats.cash} tone="good" />
        </div>
      </section>
      {editable && (
        <div className="actions">
          <button className="primary" onClick={() => open({ kind: 'movement' })}>
            + Dépense ou recette
          </button>
        </div>
      )}
      <h2>Opérations</h2>
      <History lines={lines} editable={editable} />
    </>
  );
}

function PanelSheet({
  panel,
  stats,
  editable,
  open,
  close,
}: TabProps & { panel: Panel; close: () => void }) {
  const { snapshot } = useApp();
  const teamId = stats.team.id;
  const find = (id: string) => stats.players.find((p) => p.player.id === id);
  const sheet = (title: string, content: React.ReactNode) => (
    <Sheet title={title} onClose={close}>
      {content}
    </Sheet>
  );

  switch (panel.kind) {
    case 'team':
      return sheet('Réglages de l’équipe', <TeamForm team={stats.team} onDone={close} />);
    case 'newPlayers':
      return sheet('Ajouter des joueurs', <NewPlayersForm teamId={teamId} onDone={close} />);
    case 'fine':
      return sheet(
        'Nouvelle amende',
        <FineForm stats={stats} playerId={panel.playerId} onDone={close} />,
      );
    case 'movement':
      return sheet('Dépense ou recette', <MovementForm teamId={teamId} onDone={close} />);
    case 'fineType':
      return sheet(
        panel.type ? 'Modifier le motif' : 'Nouveau motif',
        <FineTypeForm teamId={teamId} type={panel.type} onDone={close} />,
      );
  }

  // Panneaux liés à un joueur (il peut avoir été supprimé entre-temps)
  const p = find(panel.kind === 'payment' ? panel.playerId : panel.id);
  if (!p) return null;
  const id = p.player.id;

  if (panel.kind === 'payment') {
    return sheet('Encaisser', <PaymentForm stats={stats} playerId={id} onDone={close} />);
  }
  if (panel.kind === 'editPlayer') {
    return sheet('Modifier le joueur', <EditPlayerForm player={p.player} onDone={close} />);
  }

  const lines: Line[] = [
    ...snapshot.data.fines
      .filter((f) => f.playerId === id)
      .map((f): Line => ({
        id: f.id,
        entity: 'fine',
        title: f.label,
        date: f.date,
        cents: f.amountCents,
        tone: 'neutral',
      })),
    ...snapshot.data.payments
      .filter((x) => x.playerId === id)
      .map((x): Line => ({
        id: x.id,
        entity: 'payment',
        title: 'Paiement',
        date: x.date,
        cents: x.amountCents,
        tone: 'good',
      })),
  ];

  return sheet(
    p.player.name,
    <>
      <div className="stats">
        <Stat label="Amendes" cents={p.fined} />
        <Stat label="Payé" cents={p.paid} tone="good" />
        <Stat
          label={p.due < 0 ? 'Avance' : 'Reste à payer'}
          cents={Math.abs(p.due)}
          tone={p.due > 0 ? 'bad' : 'good'}
        />
      </div>
      {editable && (
        <div className="actions">
          <button className="primary" onClick={() => open({ kind: 'payment', playerId: id })}>
            Encaisser
          </button>
          <button onClick={() => open({ kind: 'fine', playerId: id })}>+ Amende</button>
          <button onClick={() => open({ kind: 'editPlayer', id })}>Modifier</button>
        </div>
      )}
      <h3>Historique</h3>
      <History lines={lines} editable={editable} />
    </>,
  );
}
