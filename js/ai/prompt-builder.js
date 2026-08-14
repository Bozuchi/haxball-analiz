/**
 * HaxMetrics AI - Clean JSON Statistics Exporter
 * Generates raw, token-efficient JSON payloads for LLMs without biased ratings, roles, or textual descriptions.
 */

export class PromptBuilder {
    /**
     * Extract pure, token-efficient statistical JSON for a single match
     * @param {Object} match - Processed match data from AnalyticsService
     * @returns {Object} Clean JSON object
     */
    static getCleanMatchJson(match) {
        if (!match) return {};

        const teamStatsFormatted = {
            Red: {
                score: match.teamSummary?.Red?.score ?? match.scoreRed ?? 0,
                possession_pct: match.teamSummary?.Red?.possession ?? 50,
                effective_possession_pct: match.teamSummary?.Red?.effectivePossession ?? 50,
                field_tilt_pct: match.teamSummary?.Red?.fieldTilt ?? 50,
                xg: match.teamSummary?.Red?.xg ?? 0,
                shots: match.teamSummary?.Red?.shots ?? 0,
                shots_on_target: match.teamSummary?.Red?.shotsOnTarget ?? 0,
                passes_completed: match.teamSummary?.Red?.passesCompleted ?? 0,
                passes_attempted: match.teamSummary?.Red?.passesAttempted ?? 0,
                pass_accuracy_pct: match.teamSummary?.Red?.passAccuracy ?? 0,
                passes_forward: match.teamSummary?.Red?.passesForward ?? 0,
                passes_lateral: match.teamSummary?.Red?.passesLateral ?? 0,
                passes_backward: match.teamSummary?.Red?.passesBackward ?? 0,
                progressive_passes: match.teamSummary?.Red?.progressivePasses ?? 0,
                final_third_entries: match.teamSummary?.Red?.finalThirdEntries ?? 0,
                secondary_assists: match.teamSummary?.Red?.secondaryAssists ?? 0,
                tertiary_assists: match.teamSummary?.Red?.tertiaryAssists ?? 0,
                goal_chain_touches: match.teamSummary?.Red?.goalChainTouches ?? 0,
                duels: match.teamSummary?.Red?.duels ?? 0,
                duel_wins: match.teamSummary?.Red?.duelWins ?? 0,
                duel_win_rate_pct: match.teamSummary?.Red?.duelWinRate ?? 0,
                tackles: match.teamSummary?.Red?.tackles ?? 0,
                interceptions: match.teamSummary?.Red?.interceptions ?? 0,
                clearances: match.teamSummary?.Red?.clearances ?? 0,
                rebounds: match.teamSummary?.Red?.rebounds ?? 0,
                counter_runs: match.teamSummary?.Red?.counterRuns ?? 0,
                sweeper_actions: match.teamSummary?.Red?.sweeperActions ?? 0,
                pressure_relief_pct: match.teamSummary?.Red?.pressureRelief ?? 100,
                dangerous_turnovers: match.teamSummary?.Red?.dangerousTurnovers ?? 0,
                saves: match.teamSummary?.Red?.saves ?? 0,
                goals_prevented: match.teamSummary?.Red?.goalsPrevented ?? 0
            },
            Blue: {
                score: match.teamSummary?.Blue?.score ?? match.scoreBlue ?? 0,
                possession_pct: match.teamSummary?.Blue?.possession ?? 50,
                effective_possession_pct: match.teamSummary?.Blue?.effectivePossession ?? 50,
                field_tilt_pct: match.teamSummary?.Blue?.fieldTilt ?? 50,
                xg: match.teamSummary?.Blue?.xg ?? 0,
                shots: match.teamSummary?.Blue?.shots ?? 0,
                shots_on_target: match.teamSummary?.Blue?.shotsOnTarget ?? 0,
                passes_completed: match.teamSummary?.Blue?.passesCompleted ?? 0,
                passes_attempted: match.teamSummary?.Blue?.passesAttempted ?? 0,
                pass_accuracy_pct: match.teamSummary?.Blue?.passAccuracy ?? 0,
                passes_forward: match.teamSummary?.Blue?.passesForward ?? 0,
                passes_lateral: match.teamSummary?.Blue?.passesLateral ?? 0,
                passes_backward: match.teamSummary?.Blue?.passesBackward ?? 0,
                progressive_passes: match.teamSummary?.Blue?.progressivePasses ?? 0,
                final_third_entries: match.teamSummary?.Blue?.finalThirdEntries ?? 0,
                secondary_assists: match.teamSummary?.Blue?.secondaryAssists ?? 0,
                tertiary_assists: match.teamSummary?.Blue?.tertiaryAssists ?? 0,
                goal_chain_touches: match.teamSummary?.Blue?.goalChainTouches ?? 0,
                duels: match.teamSummary?.Blue?.duels ?? 0,
                duel_wins: match.teamSummary?.Blue?.duelWins ?? 0,
                duel_win_rate_pct: match.teamSummary?.Blue?.duelWinRate ?? 0,
                tackles: match.teamSummary?.Blue?.tackles ?? 0,
                interceptions: match.teamSummary?.Blue?.interceptions ?? 0,
                clearances: match.teamSummary?.Blue?.clearances ?? 0,
                rebounds: match.teamSummary?.Blue?.rebounds ?? 0,
                counter_runs: match.teamSummary?.Blue?.counterRuns ?? 0,
                sweeper_actions: match.teamSummary?.Blue?.sweeperActions ?? 0,
                pressure_relief_pct: match.teamSummary?.Blue?.pressureRelief ?? 100,
                dangerous_turnovers: match.teamSummary?.Blue?.dangerousTurnovers ?? 0,
                saves: match.teamSummary?.Blue?.saves ?? 0,
                goals_prevented: match.teamSummary?.Blue?.goalsPrevented ?? 0
            }
        };

        const playersFormatted = (match.players || []).map(p => {
            const ps = p.passStats || {};
            const ds = p.defStats || {};
            return {
                name: p.name,
                team: p.team,
                goals: p.goals ?? 0,
                assists: p.assists ?? 0,
                secondary_assists: ps.secondaryAssists ?? 0,
                tertiary_assists: ps.tertiaryAssists ?? 0,
                goal_chain_touches: ps.goalChainTouches ?? 0,
                shots: p.shots ?? 0,
                shots_on_target: p.shotsOnTarget ?? 0,
                xg: p.xg ?? 0,
                xa: ps.xa ?? 0,
                key_passes: ps.keyPasses ?? 0,
                passes_completed: ps.completed ?? 0,
                passes_attempted: ps.attempted ?? 0,
                pass_accuracy_pct: ps.accuracy ?? 0,
                passes_forward: ps.forward ?? 0,
                passes_lateral: ps.lateral ?? 0,
                passes_backward: ps.backward ?? 0,
                progressive_passes: ps.progressive ?? 0,
                final_third_entries: ps.finalThirdEntries ?? 0,
                duels: ds.duels ?? 0,
                duel_wins: ds.duelWins ?? 0,
                duel_win_rate_pct: ds.duelWinRate ?? 0,
                tackles: ds.tackles ?? 0,
                interceptions: ds.interceptions ?? 0,
                clearances: ds.clearances ?? 0,
                rebounds: ds.rebounds ?? 0,
                counter_runs: ds.counterRuns ?? 0,
                sweeper_actions: ds.sweeperActions ?? 0,
                pressure_relief_pct: ds.pressureRelief ?? 100,
                saves: ds.saves ?? 0,
                goals_prevented: ds.goalsPrevented ?? 0,
                dangerous_turnovers: ds.dangerousTurnovers ?? 0
            };
        });

        const timelineFormatted = (match.timeline || []).map(t => ({
            time: t.timeStr,
            type: t.type,
            team: t.team,
            player: t.player,
            assist: t.assist || null,
            score: [t.scoreRed, t.scoreBlue]
        }));

        return {
            match_index: (match.matchIndex ?? 0) + 1,
            stadium: match.stadium,
            duration_seconds: match.durationSeconds,
            duration_formatted: match.durationFormatted,
            score: { Red: match.scoreRed, Blue: match.scoreBlue },
            winner: match.winnerTeam,
            team_stats: teamStatsFormatted,
            players: playersFormatted,
            timeline_events: timelineFormatted
        };
    }

    /**
     * Export Single Match as JSON string
     */
    static buildMatchJsonString(match) {
        return JSON.stringify(this.getCleanMatchJson(match), null, 2);
    }

    /**
     * Export All Matches from Replay as structured JSON string
     * @param {Array} allMatches - Array of processed matches
     */
    static buildAllMatchesJsonString(allMatches = []) {
        const payload = {
            replay_summary: {
                total_matches: allMatches.length,
                total_duration_seconds: allMatches.reduce((acc, m) => acc + (m.durationSeconds || 0), 0),
                matches: allMatches.map(m => this.getCleanMatchJson(m))
            }
        };
        return JSON.stringify(payload, null, 2);
    }
}
