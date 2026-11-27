import { AreaChart, ChartCard, Columns, RankBars, ShareBar } from '../components/charts';
import { Icon } from '../components/Icon';
import { CountUp, Empty, stagger } from '../components/ui';
import { useApp } from '../context';
import {
  byMotif,
  cumulative,
  monthly,
  motifShares,
  recapText,
  teamStats,
  type TeamStats,
} from '../lib/calc';
import { formatDate, formatEuros, formatMonth, plural } from '../lib/util';

export function Stats({ stats }: { stats: TeamStats }) {
  const { snapshot, toast } = useApp();
  const { team, fines } = stats;

  if (!fines.length) {
    return (
      <Empty icon="chart" title="Pas encore de statistiques">
        Les graphiques apparaîtront dès la première amende.
      </Empty>
    );
  }

  const evolution = cumulative(fines);
  const months = monthly(fines);
  const frequent = byMotif(fines).sort((a, b) => b.count - a.count)[0];
  const ranking = stats.players
    .filter((p) => p.total > 0)
    .sort((a, b) => b.total - a.total || a.player.name.localeCompare(b.player.name, 'fr'));
  const teams = snapshot.data.teams
    .map((t) => teamStats(snapshot.data, t))
    .sort((a, b) => b.total - a.total);
  const progress = team.goalCents ? Math.min(1, stats.total / team.goalCents) : 0;

  async function share() {
    const text = recapText(stats);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast('Récap copié : colle-le dans le groupe', true);
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Partage impossible sur cet appareil');
    }
  }

  const kpis = [
    { label: 'Cagnotte', value: <CountUp cents={stats.total} /> },
    { label: 'Ce mois-ci', value: <CountUp cents={stats.thisMonth} /> },
    { label: 'Amendes', value: fines.length },
    { label: 'Moyenne par joueur', value: formatEuros(stats.averagePerPlayer) },
  ];

  return (
    <>
      <div className="kpis">
        {kpis.map((k, i) => (
          <div key={k.label} className="rise" style={stagger(i)}>
            <span>{k.label}</span>
            <strong>{k.value}</strong>
          </div>
        ))}
      </div>

      {team.goalCents > 0 && (
        <ChartCard
          title="Objectif week-end"
          subtitle={`${formatEuros(stats.total)} sur ${formatEuros(team.goalCents)}`}
          index={1}
        >
          <div
            className="meter"
            role="meter"
            aria-label="Objectif week-end"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <i style={{ width: `${progress * 100}%` }} />
          </div>
          <p>
            {stats.missing > 0 ? (
              <>
                <b>{Math.floor(progress * 100)} %</b> atteint · il manque{' '}
                <b>{formatEuros(stats.missing)}</b>
                {stats.activeCount > 0 && (
                  <>, soit {formatEuros(stats.missingPerPlayer)} par joueur</>
                )}
              </>
            ) : (
              <b>Objectif atteint 🎉</b>
            )}
          </p>
        </ChartCard>
      )}

      <ChartCard
        title="La cagnotte grimpe"
        subtitle="Total cumulé des amendes"
        index={2}
        table={{
          head: ['Date', 'Cagnotte'],
          rows: evolution.map((p) => [formatDate(p.date), formatEuros(p.total)]),
        }}
      >
        <AreaChart points={evolution} />
      </ChartCard>

      <ChartCard
        title="Mois par mois"
        subtitle="Montant des amendes données"
        index={3}
        table={{
          head: ['Mois', 'Montant'],
          rows: months.map((m) => [formatMonth(m.month), formatEuros(m.total)]),
        }}
      >
        <Columns data={months} />
      </ChartCard>

      <ChartCard
        title="D’où vient l’argent ?"
        subtitle={`Motif le plus fréquent : ${frequent.label} (${frequent.count}×)`}
        index={4}
      >
        <ShareBar parts={motifShares(fines)} />
      </ChartCard>

      <ChartCard title="Classement des joueurs" subtitle="Les plus généreux 🏆" index={5}>
        <RankBars
          rows={ranking.map((p, i) => ({
            id: p.player.id,
            label: `${i + 1}. ${p.player.name}`,
            detail: plural(p.fineCount, 'amende'),
            value: p.total,
          }))}
        />
      </ChartCard>

      {teams.length > 1 && (
        <ChartCard title="Face aux autres équipes" subtitle="Cagnotte de chaque équipe" index={6}>
          <RankBars
            rows={teams.map((s) => ({
              id: s.team.id,
              label: s.team.name,
              value: s.total,
              muted: s.team.id !== team.id,
            }))}
          />
        </ChartCard>
      )}

      <div className="actions">
        <button className="primary" onClick={share}>
          <Icon name="share" size={18} /> Partager le récap
        </button>
      </div>
    </>
  );
}
