import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Avatar, Empty, stagger } from '../components/ui';
import { useApp } from '../context';
import type { Player, Team } from '../lib/types';
import { plural } from '../lib/util';

/** Première connexion d'un joueur : son équipe, puis son prénom */
export function Welcome({
  onChoose,
  onRefresh,
  onQuit,
}: {
  onChoose: (player: Player) => void;
  onRefresh: () => void;
  onQuit: () => void;
}) {
  const { snapshot, confirm } = useApp();
  const { teams, players } = snapshot.data;
  const [teamId, setTeamId] = useState('');
  const [search, setSearch] = useState('');
  const team = teams.find((t) => t.id === teamId);

  const roster = (t: Team) =>
    players
      .filter((p) => p.teamId === t.id && p.active)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

  async function choose(player: Player) {
    const yes = await confirm({
      title: `Tu es bien ${player.name} ?`,
      text: `${team!.name}. L’application s’en souviendra sur ce téléphone.`,
      action: 'C’est moi',
    });
    if (yes) onChoose(player);
  }

  const back = () => {
    setTeamId('');
    setSearch('');
  };
  const list = team ? roster(team) : [];
  const matches = list.filter((p) =>
    p.name.toLocaleLowerCase('fr').includes(search.trim().toLocaleLowerCase('fr')),
  );

  return (
    <main className="page" key={team?.id ?? 'teams'}>
      <header className="top">
        <button className="icon" onClick={team ? back : onQuit} aria-label="Retour">
          <Icon name="back" size={19} />
        </button>
        <div>
          <span className="eyebrow">Étape {team ? 2 : 1} sur 2</span>
          <h1>{team ? 'Qui es-tu ?' : 'Ton équipe ?'}</h1>
        </div>
        <button className="icon" onClick={onRefresh} aria-label="Actualiser">
          <Icon name="refresh" size={19} />
        </button>
      </header>

      {!team && (
        <>
          {teams.length === 0 && (
            <Empty icon="users" title="Aucune équipe pour le moment">
              Reviens quand le club aura créé les équipes.
            </Empty>
          )}
          <ul className="list">
            {teams.map((t, i) => (
              <li key={t.id} className="rise" style={stagger(i)}>
                <button className="item" onClick={() => setTeamId(t.id)}>
                  <Avatar id={t.id} name={t.name} />
                  <span>
                    <strong>{t.name}</strong>
                    <small>{plural(roster(t).length, 'joueur')}</small>
                  </span>
                  <Icon name="next" size={16} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {team && (
        <>
          <p className="muted center">{team.name}</p>
          {list.length > 8 && (
            <div className="search">
              <Icon name="search" size={18} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Chercher mon prénom"
                aria-label="Chercher mon prénom"
              />
            </div>
          )}
          {list.length === 0 ? (
            <Empty icon="users" title="Effectif pas encore saisi">
              Demande à ton trésorier d’ajouter les joueurs, puis touche Actualiser.
            </Empty>
          ) : (
            <>
              <ul className="list">
                {matches.map((p, i) => (
                  <li key={p.id} className="rise" style={stagger(i)}>
                    <button className="item" onClick={() => choose(p)}>
                      <Avatar id={p.id} name={p.name} />
                      <span>
                        <strong>{p.name}</strong>
                      </span>
                      <Icon name="next" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="muted center">
                Ton prénom n’apparaît pas ? Demande à ton trésorier de t’ajouter.
              </p>
            </>
          )}
        </>
      )}
    </main>
  );
}
