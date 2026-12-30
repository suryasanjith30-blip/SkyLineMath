import React, { useEffect, useState } from 'react';
import { History, RefreshCw, Trophy } from 'lucide-react';
import { multiplayerApi } from '../services/multiplayerApi';
import { MatchResultDto } from '../types/multiplayer';

export const MatchHistoryPanel: React.FC = () => {
  const [results, setResults] = useState<MatchResultDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const loadHistory = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await multiplayerApi.getMatchHistory(20);
      setResults(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch match history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  return (
    <div className="history-card">
      <div className="card-header-row">
        <div className="title-icon-row">
          <History size={20} />
          <h3>Online Match History</h3>
        </div>
        <button type="button" className="btn-secondary" onClick={() => void loadHistory()}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {loading && <p className="muted-text">Loading persisted MySQL match records...</p>}
      {error && <p className="inline-error">{error}</p>}
      {!loading && !error && results.length === 0 && (
        <p className="muted-text">No completed online matches recorded yet.</p>
      )}

      {results.length > 0 && (
        <div className="history-table-wrap">
          <table className="history-table">
            <thead>
              <tr>
                <th>Room</th>
                <th>Mode</th>
                <th>Players</th>
                <th>Score</th>
                <th>Outcome</th>
                <th>Reason</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.matchId}>
                  <td>
                    <code>{r.roomCode}</code>
                  </td>
                  <td>
                    {r.gameType} {r.gridSize}×{r.gridSize} ({r.difficulty})
                  </td>
                  <td>
                    {r.player1Name} vs {r.player2Name}
                  </td>
                  <td>
                    {r.player1CorrectCells}/{r.totalCells} – {r.player2CorrectCells}/{r.totalCells}
                  </td>
                  <td>
                    <span className="outcome-pill">
                      <Trophy size={13} /> {r.winnerName ? `${r.winnerName} Won` : r.outcome}
                    </span>
                  </td>
                  <td>{r.winReason.replace(/_/g, ' ')}</td>
                  <td>{new Date(r.createdAtEpochMs).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
