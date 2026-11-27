import { useState } from 'react';
import { Empty, Progress, Sheet, Stat } from '../components/ui';
import { useApp } from '../context';
import { teamStats } from '../lib/calc';
import { formatEuros } from '../lib/util';
import { CodesSheet, TeamForm } from './Admin';

const ROLES = { admin: 'Administrateur', manager: 'Trésorier', viewer: 'Consultation' };

export function Home({ onLogout, onRefresh }: { onLogout: () => void; onRefresh: () => void }) {
  const { snapshot } = useApp();
  const [sheet, setSheet] = useState<'team' | 'codes' | null>(null);
  const { data, session } = snapshot;
  const stats = data.teams.map((t) => teamStats(data, t));
  const cash = stats.reduce((t, s) => t + s.cash, 0);
  const due = stats.reduce((t, s) => t + s.due, 0);

  return (
    <main>
      <header className="top">
        <div>
          <h1>BMB Cagnotte</h1>
          <span className="muted">{ROLES[session.role]}</span>
        </div>
        <button className="icon" onClick={onRefresh} aria-label="Actualiser">
          ⟳
        </button>
        <button className="link" onClick={onLogout}>
          Quitter
        </button>
      </header>

      <section className="hero">
        <span>Total en caisse du club</span>
        <strong>{formatEuros(cash)}</strong>
        <div className="stats">
          <Stat label="À encaisser" cents={due} tone="bad" />
          <Stat label="Total prévu" cents={cash + due} />
        </div>
      </section>

      <h2>Équipes</h2>
      {stats.length === 0 && <Empty>Aucune équipe pour le moment.</Empty>}
      {stats.map((s) => (
        <a key={s.team.id} className="card team" href={`#/equipe/${s.team.id}`}>
          <div className="row">
            <h3>
              {s.team.name}
              {session.teamId === s.team.id && <span className="badge info">mon équipe</span>}
            </h3>
            <strong>{formatEuros(s.cash)}</strong>
          </div>
          <div className="row muted">
            <span>
              {s.activeCount} joueur{s.activeCount > 1 ? 's' : ''}
            </span>
            <span>à encaisser {formatEuros(s.due)}</span>
          </div>
          {s.team.goalCents > 0 && (
            <Progress cash={s.cash} expected={s.expected} goal={s.team.goalCents} />
          )}
        </a>
      ))}

      {session.role === 'admin' && (
        <div className="actions">
          <button className="primary" onClick={() => setSheet('team')}>
            + Nouvelle équipe
          </button>
          <button onClick={() => setSheet('codes')}>Codes d’accès</button>
        </div>
      )}

      {sheet === 'team' && (
        <Sheet title="Nouvelle équipe" onClose={() => setSheet(null)}>
          <TeamForm onDone={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet === 'codes' && <CodesSheet onClose={() => setSheet(null)} />}
    </main>
  );
}
