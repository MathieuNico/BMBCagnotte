import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Avatar, CountUp, Empty, Sheet, stagger } from '../components/ui';
import { useApp } from '../context';
import { teamStats } from '../lib/calc';
import { formatEuros, plural } from '../lib/util';
import { CodesSheet, TeamForm } from './Admin';

const ROLES = { admin: 'Administrateur', manager: 'Trésorier', viewer: 'Joueur' };

export function Home({ onLogout, onRefresh }: { onLogout: () => void; onRefresh: () => void }) {
  const { snapshot, player, changePlayer, confirm } = useApp();
  const [sheet, setSheet] = useState<'team' | 'codes' | null>(null);
  const { data, session } = snapshot;
  const stats = data.teams.map((t) => teamStats(data, t));
  const total = stats.reduce((t, s) => t + s.total, 0);
  const month = stats.reduce((t, s) => t + s.thisMonth, 0);
  const max = Math.max(...stats.map((s) => s.total), 1);
  const myTeam = session.teamId ?? player?.teamId;

  async function logout() {
    const yes = await confirm({
      title: 'Se déconnecter ?',
      text: 'Il faudra saisir à nouveau le code.',
      action: 'Se déconnecter',
    });
    if (yes) onLogout();
  }

  return (
    <>
      <main className="page">
        <header className="top">
          <div>
            <span className="eyebrow">{player ? `Salut ${player.name}` : ROLES[session.role]}</span>
            <h1>BMB Cagnotte</h1>
          </div>
          <button className="icon" onClick={onRefresh} aria-label="Actualiser">
            <Icon name="refresh" size={19} />
          </button>
          <button className="icon" onClick={logout} aria-label="Se déconnecter">
            <Icon name="logout" size={19} />
          </button>
        </header>

        <section className="hero rise">
          <span>Cagnotte du club</span>
          <strong>
            <CountUp cents={total} />
          </strong>
          <p>+ {formatEuros(month)} ce mois-ci</p>
        </section>

        <h2>Les équipes</h2>
        {stats.length === 0 && (
          <Empty icon="users" title="Aucune équipe">
            {session.role === 'admin'
              ? 'Crée ta première équipe pour commencer.'
              : 'L’administrateur n’a pas encore créé d’équipe.'}
          </Empty>
        )}
        {stats.map((s, i) => (
          <a
            key={s.team.id}
            className="card team rise"
            style={stagger(i + 1)}
            href={`#/equipe/${s.team.id}`}
          >
            <Avatar id={s.team.id} name={s.team.name} />
            <div>
              <h3>{s.team.name}</h3>
              <p className="muted">
                {plural(s.activeCount, 'joueur')} · {plural(s.fines.length, 'amende')}
                {myTeam === s.team.id && <span className="tag">mon équipe</span>}
              </p>
              <div className="track">
                <i style={{ width: `${(s.total / max) * 100}%` }} />
              </div>
            </div>
            <strong>{formatEuros(s.total)}</strong>
          </a>
        ))}

        {player && (
          <div className="actions">
            <button className="link" onClick={changePlayer}>
              Tu n’es pas {player.name} ? Changer de joueur
            </button>
          </div>
        )}

        {session.role === 'admin' && (
          <div className="actions">
            <button className="primary" onClick={() => setSheet('team')}>
              <Icon name="plus" size={18} /> Équipe
            </button>
            <button onClick={() => setSheet('codes')}>
              <Icon name="key" size={18} /> Codes d’accès
            </button>
          </div>
        )}
      </main>

      {sheet === 'team' && (
        <Sheet title="Nouvelle équipe" onClose={() => setSheet(null)}>
          <TeamForm onDone={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet === 'codes' && <CodesSheet onClose={() => setSheet(null)} />}
    </>
  );
}
