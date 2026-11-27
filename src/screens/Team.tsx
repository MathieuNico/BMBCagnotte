import { useCallback, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Avatar, CountUp, Empty, Sheet, stagger } from '../components/ui';
import { useApp } from '../context';
import { backend } from '../lib/backend';
import { byMotif, teamStats, type PlayerStats, type TeamStats } from '../lib/calc';
import type { Fine, FineType, Team } from '../lib/types';
import { formatDate, formatEuros, formatMonth, plural } from '../lib/util';
import { TeamForm } from './Admin';
import { EditPlayerForm, FineForm, FineTypeForm, NewPlayersForm } from './forms';
import { Stats } from './Stats';

const TABS: { id: string; icon: IconName; label: string }[] = [
  { id: 'amendes', icon: 'list', label: 'Amendes' },
  { id: 'joueurs', icon: 'users', label: 'Joueurs' },
  { id: 'stats', icon: 'chart', label: 'Stats' },
  { id: 'bareme', icon: 'tag', label: 'Barème' },
];

type Panel =
  | { kind: 'team' }
  | { kind: 'newPlayers' }
  | { kind: 'player'; id: string }
  | { kind: 'editPlayer'; id: string }
  | { kind: 'fine'; playerId?: string }
  | { kind: 'fineType'; type?: FineType };

type Open = (panel: Panel) => void;

interface TabProps {
  stats: TeamStats;
  editable: boolean;
  open: Open;
}

export function TeamScreen({ team, tab }: { team: Team; tab?: string }) {
  const { snapshot, canEdit, player } = useApp();
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = useCallback(() => setPanel(null), []);
  const stats = teamStats(snapshot.data, team);
  const editable = canEdit(team.id);
  const current = TABS.find((t) => t.id === tab)?.id ?? 'amendes';
  const props = { stats, editable, open: setPanel };

  const link = (t: (typeof TABS)[number]) => (
    <a
      key={t.id}
      href={`#/equipe/${team.id}/${t.id}`}
      aria-current={current === t.id ? 'page' : undefined}
    >
      <Icon name={t.icon} />
      {t.label}
    </a>
  );

  return (
    <>
      <main className="with-nav page">
        <header className="top">
          <a className="icon" href="#/" aria-label="Retour aux équipes">
            <Icon name="back" size={19} />
          </a>
          <div>
            <span className="eyebrow">
              {player ? `Salut ${player.name}` : editable ? 'Gestion' : 'Consultation'}
            </span>
            <h1>{team.name}</h1>
          </div>
          {editable && (
            <button
              className="icon"
              onClick={() => setPanel({ kind: 'team' })}
              aria-label="Réglages de l’équipe"
            >
              <Icon name="gear" size={19} />
            </button>
          )}
        </header>

        <div key={current} className="tab">
          {current === 'amendes' && <Fines {...props} />}
          {current === 'joueurs' && <Players {...props} />}
          {current === 'stats' && <Stats stats={stats} />}
          {current === 'bareme' && <Scale {...props} />}
        </div>
      </main>

      <nav className={editable ? 'nav with-add' : 'nav'}>
        {TABS.slice(0, 2).map(link)}
        {editable && (
          <button
            className="add"
            onClick={() => setPanel({ kind: 'fine' })}
            aria-label="Nouvelle amende"
          >
            <Icon name="plus" size={28} />
          </button>
        )}
        {TABS.slice(2).map(link)}
      </nav>

      {panel && <PanelSheet {...props} panel={panel} close={close} />}
    </>
  );
}

/** Liste d'amendes ; `name` est affiché quand plusieurs joueurs sont mélangés */
function FineList({
  fines,
  editable,
  names,
}: {
  fines: Fine[];
  editable: boolean;
  names?: Map<string, string>;
}) {
  const { act, code, busy, confirm } = useApp();

  async function remove(f: Fine) {
    const yes = await confirm({
      title: 'Supprimer cette amende ?',
      text: `${names ? `${names.get(f.playerId)} · ` : ''}${f.label} · ${formatEuros(f.amountCents)}`,
      action: 'Supprimer',
    });
    if (yes) await act(() => backend.remove(code, 'fine', f.id), 'Amende supprimée');
  }

  return (
    <ul className="list">
      {fines.map((f, i) => (
        <li key={f.id} className="item rise" style={stagger(i)}>
          {names && <Avatar id={f.playerId} name={names.get(f.playerId) ?? '?'} />}
          <span>
            <strong>{names ? names.get(f.playerId) : f.label}</strong>
            {names && <small>{f.label}</small>}
          </span>
          <span className="value">
            <b className="amount">{formatEuros(f.amountCents)}</b>
            <small>{formatDate(f.date)}</small>
          </span>
          {editable && (
            <button
              className="icon ghost"
              disabled={busy}
              onClick={() => remove(f)}
              aria-label={`Supprimer l’amende ${f.label} du ${formatDate(f.date)}`}
            >
              <Icon name="trash" size={17} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

const newestFirst = (a: Fine, b: Fine) => b.date.localeCompare(a.date);
const PAGE = 30;

function Fines({ stats, editable }: TabProps) {
  const [limit, setLimit] = useState(PAGE);
  const names = new Map(stats.players.map((p) => [p.player.id, p.player.name]));
  const visible = [...stats.fines].sort(newestFirst).slice(0, limit);
  const months = [...new Set(visible.map((f) => f.date.slice(0, 7)))];

  return (
    <>
      <section className="hero rise">
        <span>La cagnotte</span>
        <strong>
          <CountUp cents={stats.total} />
        </strong>
        <p>
          {plural(stats.fines.length, 'amende')} · + {formatEuros(stats.thisMonth)} ce mois-ci
        </p>
      </section>
      {stats.fines.length === 0 && (
        <Empty icon="list" title="Aucune amende">
          {editable ? 'Touche le bouton + pour ajouter la première.' : 'L’équipe est exemplaire !'}
        </Empty>
      )}
      {months.map((month) => (
        <section key={month}>
          <h2>{formatMonth(month)}</h2>
          <FineList
            fines={visible.filter((f) => f.date.startsWith(month))}
            editable={editable}
            names={names}
          />
        </section>
      ))}
      {stats.fines.length > limit && (
        <div className="actions">
          <button onClick={() => setLimit(limit + PAGE)}>Voir plus</button>
        </div>
      )}
    </>
  );
}

function Players({ stats, editable, open }: TabProps) {
  const me = useApp().player?.id;
  const [search, setSearch] = useState('');
  const matches = (p: PlayerStats) =>
    p.player.name.toLocaleLowerCase('fr').includes(search.trim().toLocaleLowerCase('fr'));
  const active = stats.players.filter((p) => p.player.active && matches(p));
  const inactive = stats.players.filter((p) => !p.player.active && matches(p));

  const row = (p: PlayerStats, i: number) => (
    <li key={p.player.id} className="rise" style={stagger(i)}>
      <button className="item" onClick={() => open({ kind: 'player', id: p.player.id })}>
        <Avatar id={p.player.id} name={p.player.name} />
        <span>
          <strong>
            {p.player.name}
            {p.player.id === me && <span className="tag">toi</span>}
          </strong>
          <small>{plural(p.fineCount, 'amende')}</small>
        </span>
        <b className="amount">{formatEuros(p.total)}</b>
        <Icon name="next" size={16} />
      </button>
    </li>
  );

  return (
    <>
      <div className="section-head">
        <h2>{plural(stats.activeCount, 'joueur')}</h2>
        {editable && (
          <button className="primary small" onClick={() => open({ kind: 'newPlayers' })}>
            <Icon name="plus" size={16} /> Ajouter
          </button>
        )}
      </div>
      {stats.players.length > 8 && (
        <div className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Chercher un joueur"
            aria-label="Chercher un joueur"
          />
        </div>
      )}
      {stats.players.length === 0 && (
        <Empty icon="users" title="Aucun joueur">
          {editable ? 'Ajoute les joueurs de l’équipe.' : 'L’effectif n’est pas encore saisi.'}
        </Empty>
      )}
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

function Scale({ stats, editable, open }: TabProps) {
  const { snapshot } = useApp();
  const types = snapshot.data.fineTypes
    .filter((t) => t.teamId === stats.team.id)
    .sort((a, b) => a.amountCents - b.amountCents || a.label.localeCompare(b.label, 'fr'));

  return (
    <>
      <div className="section-head">
        <h2>Barème</h2>
        {editable && (
          <button className="primary small" onClick={() => open({ kind: 'fineType' })}>
            <Icon name="plus" size={16} /> Motif
          </button>
        )}
      </div>
      {types.length === 0 && (
        <Empty icon="tag" title="Barème vide">
          {editable ? 'Ajoute les motifs et leur prix.' : 'Aucun motif pour le moment.'}
        </Empty>
      )}
      <ul className="scale">
        {types.map((t, i) => (
          <li key={t.id} className="rise" style={stagger(i)}>
            <button disabled={!editable} onClick={() => open({ kind: 'fineType', type: t })}>
              <strong>{formatEuros(t.amountCents)}</strong>
              <span>{t.label}</span>
            </button>
          </li>
        ))}
      </ul>
      {editable && types.length > 0 && (
        <p className="muted center">Touche un motif pour le modifier.</p>
      )}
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
  const teamId = stats.team.id;
  const sheet = (title: string, content: React.ReactNode) => (
    <Sheet title={title} onClose={close}>
      <div key={panel.kind} className="rise">
        {content}
      </div>
    </Sheet>
  );

  if (panel.kind === 'team') {
    return sheet('Réglages de l’équipe', <TeamForm team={stats.team} onDone={close} />);
  }
  if (panel.kind === 'newPlayers') {
    return sheet('Ajouter des joueurs', <NewPlayersForm teamId={teamId} onDone={close} />);
  }
  if (panel.kind === 'fine') {
    return sheet(
      'Nouvelle amende',
      <FineForm stats={stats} playerId={panel.playerId} onDone={close} />,
    );
  }
  if (panel.kind === 'fineType') {
    return sheet(
      panel.type ? 'Modifier le motif' : 'Nouveau motif',
      <FineTypeForm teamId={teamId} type={panel.type} onDone={close} />,
    );
  }

  // Panneaux liés à un joueur (il peut avoir été supprimé entre-temps)
  const p = stats.players.find((x) => x.player.id === panel.id);
  if (!p) return null;
  if (panel.kind === 'editPlayer') {
    return sheet('Modifier le joueur', <EditPlayerForm player={p.player} onDone={close} />);
  }

  const fines = stats.fines.filter((f) => f.playerId === panel.id).sort(newestFirst);
  const favourite = byMotif(fines).sort((a, b) => b.count - a.count)[0];

  return sheet(
    p.player.name,
    <>
      <div className="tiles-stats">
        <div>
          <span>Total</span>
          <strong>{formatEuros(p.total)}</strong>
        </div>
        <div>
          <span>Amendes</span>
          <strong>{p.fineCount}</strong>
        </div>
      </div>
      {favourite && (
        <p className="muted center">
          Sa spécialité : <b>{favourite.label}</b> ({favourite.count}×)
        </p>
      )}
      {editable && (
        <div className="actions">
          <button className="primary" onClick={() => open({ kind: 'fine', playerId: panel.id })}>
            <Icon name="plus" size={18} /> Amende
          </button>
          <button onClick={() => open({ kind: 'editPlayer', id: panel.id })}>Modifier</button>
        </div>
      )}
      <h3>Historique</h3>
      {fines.length === 0 ? (
        <p className="muted">Aucune amende pour le moment.</p>
      ) : (
        <FineList fines={fines} editable={editable} />
      )}
    </>,
  );
}
