/**
 * HaxMetrics AI - Main Analytics Service
 * Orchestrates xG, Passes, Defense, Ratings, and Timeline processing from real simulator game objects.
 */

import { XGEngine } from './xg-engine.js';
import { PassEngine } from './pass-engine.js';
import { DefenseEngine } from './defense-engine.js';
import { RatingEngine } from './rating-engine.js';

export class AnalyticsService {
    /**
     * Fully enrich a real raw game object extracted from Haxball Replay Engine
     */
    static processGame(rawGame, matchIndex = 0) {
        let stadium = 'Classic';
        if (rawGame.stadium) {
            stadium = typeof rawGame.stadium === 'string' 
                ? rawGame.stadium 
                : (rawGame.stadium.name || 'Classic');
        }

        // 1. Calculate Precise Match Duration & Overtime
        let gameTicks = Math.max(600, rawGame.gameTicks || 6000);
        if (Array.isArray(rawGame.goals)) {
            rawGame.goals.forEach(g => {
                if (typeof g.matchTick === 'number' && g.matchTick > gameTicks) {
                    gameTicks = Math.max(gameTicks, g.matchTick + 300);
                }
            });
        }
        const durationSeconds = Math.round(gameTicks / 60);

        // 2. Player Rosters for this specific match
        let redTeamNames = Array.isArray(rawGame.redTeam) ? [...rawGame.redTeam].filter(Boolean) : [];
        let blueTeamNames = Array.isArray(rawGame.blueTeam) ? [...rawGame.blueTeam].filter(Boolean) : [];

        if (redTeamNames.length === 0 && blueTeamNames.length === 0) {
            if (Array.isArray(rawGame.player)) {
                rawGame.player.forEach(p => {
                    const nick = p.nick || p.name;
                    if (nick) {
                        if (p.team === 1 || p.team === 'Red') redTeamNames.push(nick);
                        else if (p.team === 2 || p.team === 'Blue') blueTeamNames.push(nick);
                    }
                });
            }
        }

        // 3. Process Ball Kicks/Touches into Normalized Coordinate Stream
        const rawKicks = Array.isArray(rawGame.kicks) && rawGame.kicks.length > 0 
            ? rawGame.kicks 
            : (Array.isArray(rawGame.touches) ? rawGame.touches : []);

        // Dynamic player team inference if not in roster
        const inferTeam = (playerNick, xCoord, defaultSide) => {
            if (redTeamNames.includes(playerNick)) return 'Red';
            if (blueTeamNames.includes(playerNick)) return 'Blue';
            if (typeof xCoord === 'number') return xCoord < 0 ? 'Red' : 'Blue';
            return defaultSide || 'Red';
        };

        const normalizedTouches = rawKicks.map((k, idx) => {
            const playerNick = typeof k === 'string' ? k : (k.player || 'Player');
            const touchX = typeof k.x === 'number' && Number.isFinite(k.x) ? k.x : 0;
            const touchY = typeof k.y === 'number' && Number.isFinite(k.y) ? k.y : 0;
            const team = inferTeam(playerNick, touchX, 'Red');
            return {
                player: playerNick,
                team,
                x: touchX,
                y: touchY,
                tick: typeof k.tick === 'number' && Number.isFinite(k.tick) ? k.tick : idx * 30
            };
        });

        // 4. Process Goals with Exact Match-Time Interpolation from Kicks
        const rawGoals = Array.isArray(rawGame.goals) ? rawGame.goals.map((g, gIdx) => {
            const scorerName = typeof g.scorer === 'string' ? g.scorer : (g.player || 'Scorer');
            const assistName = typeof g.assist === 'string' ? g.assist : (g.assist && g.assist.player ? g.assist.player : false);
            const goalX = g.shot && typeof g.shot.x === 'number' ? g.shot.x : 0;
            const team = g.for || g.team || inferTeam(scorerName, goalX, 'Red');
            
            // Match relative tick calculation from actual kick index
            let relativeTick = g.matchTick;
            if (typeof relativeTick !== 'number' || relativeTick <= 0) {
                let kickIdx = -1;
                if (g.shot) {
                    kickIdx = rawKicks.findIndex(k => Math.hypot(k.x - g.shot.x, k.y - g.shot.y) < 5.0);
                }
                if (kickIdx >= 0) {
                    const ratio = kickIdx / Math.max(1, rawKicks.length - 1);
                    relativeTick = Math.round(ratio * gameTicks);
                } else {
                    relativeTick = Math.min(gameTicks - 30, Math.round(((gIdx + 1) / (rawGame.goals.length + 1)) * gameTicks));
                }
            }

            return {
                scorer: scorerName,
                assist: assistName,
                team,
                shot: g.shot,
                ballCoord: g.ballCoord,
                currentScore: g.currentScore || [0, 0],
                tick: relativeTick,
                matchTick: relativeTick
            };
        }) : [];

        // 5. Intelligent Shots Extraction
        const isFutsal = stadium.toLowerCase().includes('futsal') || stadium.toLowerCase().includes('4x4');
        const goalPlaneX = isFutsal ? 700 : 370;
        const goalHalfWidth = isFutsal ? 85 : 68;

        const allCandidateShots = [];

        // A) Process rawGame.shots (On-Target & Goal-Mouth Trajectories)
        (rawGame.shots || []).forEach(s => {
            const playerNick = typeof s === 'string' ? s : (s.player || 'Player');
            const fromX = s.from && typeof s.from.x === 'number' ? s.from.x : (typeof s.x === 'number' ? s.x : 0);
            const fromY = s.from && typeof s.from.y === 'number' ? s.from.y : (typeof s.y === 'number' ? s.y : 0);
            
            // Determine attacking team by shot direction if not in team list
            let team;
            if (redTeamNames.includes(playerNick)) team = 'Red';
            else if (blueTeamNames.includes(playerNick)) team = 'Blue';
            else if (s.to && typeof s.to.x === 'number') team = s.to.x > 0 ? 'Red' : 'Blue';
            else team = fromX < 0 ? 'Red' : 'Blue';

            const toX = s.to && typeof s.to.x === 'number' ? s.to.x : (team === 'Red' ? goalPlaneX : -goalPlaneX);
            const toY = s.to && typeof s.to.y === 'number' ? s.to.y : 0;

            const dx = toX - fromX;
            const dy = toY - fromY;
            let onTarget = false;
            if (Math.abs(dx) > 0.001) {
                const targetPlane = team === 'Red' ? goalPlaneX : -goalPlaneX;
                const t = (targetPlane - fromX) / dx;
                if (t > 0) {
                    const yAtGoal = fromY + t * dy;
                    if (Math.abs(yAtGoal) <= goalHalfWidth + 8) {
                        onTarget = true;
                    }
                }
            }

            // Find exact kick index and defending player who blocked/saved this shot
            let shotTick = s.tick;
            let savedBy = null;
            const kickIdx = rawKicks.findIndex(k => Math.hypot(k.x - fromX, k.y - fromY) < 5.0);
            if (kickIdx >= 0) {
                const ratio = kickIdx / Math.max(1, rawKicks.length - 1);
                shotTick = Math.round(ratio * gameTicks);

                // Find next defending touch
                const defTeam = team === 'Red' ? 'Blue' : 'Red';
                for (let j = kickIdx + 1; j < Math.min(rawKicks.length, kickIdx + 8); j++) {
                    const nextK = rawKicks[j];
                    const nextTeam = inferTeam(nextK.player, nextK.x, defTeam);
                    if (nextTeam === defTeam) {
                        savedBy = nextK.player;
                        break;
                    }
                }
            }

            allCandidateShots.push({
                player: playerNick,
                team,
                x: fromX,
                y: fromY,
                from: { x: fromX, y: fromY },
                to: { x: toX, y: toY },
                onTarget,
                isGoal: false,
                tick: shotTick || 1000,
                savedBy
            });
        });

        // B) Extract Off-Target Goal Attempts from Attacking Zone (Filtering out Wall Passes, Dribbles & Crosses)
        for (let i = 0; i < normalizedTouches.length; i++) {
            const touch = normalizedTouches[i];
            const nextTouch = i < normalizedTouches.length - 1 ? normalizedTouches[i + 1] : null;

            const isAttackingZone = (touch.team === 'Red' && touch.x > 180) || (touch.team === 'Blue' && touch.x < -180);
            if (!isAttackingZone) continue;

            // 1. FILTER OUT SELF-PASSES & DRIBBLES:
            if (nextTouch && nextTouch.player === touch.player) continue;

            // 2. FILTER OUT TEAMMATE PASSES & CROSSES:
            if (nextTouch && nextTouch.team === touch.team) continue;

            // 3. FILTER OUT ACUTE CORNER CROSSES / BYLINE DRIBBLES:
            if (Math.abs(touch.y) > 165) continue;

            // 4. DUPLICATE CHECK:
            const alreadyInShots = allCandidateShots.some(s => 
                s.player === touch.player && Math.hypot(s.x - touch.x, s.y - touch.y) < 40 && Math.abs((s.tick || 0) - touch.tick) < 60
            );
            if (alreadyInShots) continue;

            // 5. Genuine Off-Target Goal Attempt
            allCandidateShots.push({
                player: touch.player,
                team: touch.team,
                x: touch.x,
                y: touch.y,
                from: { x: touch.x, y: touch.y },
                to: { 
                    x: touch.team === 'Red' ? goalPlaneX : -goalPlaneX, 
                    y: touch.y * 1.3 + (touch.y >= 0 ? goalHalfWidth + 35 : -goalHalfWidth - 35) 
                },
                onTarget: false, // Off Target
                isGoal: false,
                tick: touch.tick
            });
        }

        const { enrichedShots, teamStats: shotStats } = XGEngine.processMatchShots(
            allCandidateShots, 
            rawGoals, 
            rawGame.players || [],
            stadium
        );

        // 6. Process Passes, Progressive Passes & xA (with direct assist linkage)
        const { passes, passMatrix, playerPassStats } = PassEngine.analyzePasses(
            normalizedTouches, 
            enrichedShots,
            rawGoals,
            stadium
        );

        // 7. Process Defensive Actions, Tackle vs Interception, and Individual Saves
        const { defensiveStats, playerDefenseStats, fieldTilt } = DefenseEngine.analyzeDefense(
            normalizedTouches,
            enrichedShots,
            rawGame.thirds || [0, 0, 0],
            stadium
        );

        // 8. Aggregate Player Metrics
        const playerMap = {};

        const registerPlayer = (name, team) => {
            if (!name) return;
            if (!playerMap[name]) {
                playerMap[name] = {
                    name,
                    team: team || (redTeamNames.includes(name) ? 'Red' : 'Blue'),
                    goals: 0,
                    assists: 0,
                    shots: 0,
                    shotsOnTarget: 0,
                    xg: 0,
                    kicks: 0
                };
            }
        };

        redTeamNames.forEach(name => registerPlayer(name, 'Red'));
        blueTeamNames.forEach(name => registerPlayer(name, 'Blue'));

        // Assign goals and assists directly by incrementing
        rawGoals.forEach(g => {
            if (g.scorer) {
                registerPlayer(g.scorer, g.team);
                playerMap[g.scorer].goals++;
            }
            if (g.assist) {
                const aName = typeof g.assist === 'string' ? g.assist : (g.assist.player || null);
                if (aName) {
                    registerPlayer(aName, g.team);
                    playerMap[aName].assists++;
                }
            }
        });

        // Assign shots and on-target shots to players
        enrichedShots.forEach(shot => {
            if (shot.player && playerMap[shot.player]) {
                playerMap[shot.player].shots++;
                playerMap[shot.player].xg += shot.xg;
                if (shot.onTarget || shot.isGoal) playerMap[shot.player].shotsOnTarget++;
            }
        });

        // Ensure player shots is at least their goals
        Object.values(playerMap).forEach(p => {
            if (p.goals > p.shots) {
                p.shots = p.goals;
                p.shotsOnTarget = p.goals;
            }
            p.xg = parseFloat(p.xg.toFixed(2));
        });

        // Assign touches/kicks count to players
        normalizedTouches.forEach(t => {
            if (t.player && playerMap[t.player]) {
                playerMap[t.player].kicks++;
            }
        });

        // 9. Match Scores and Context
        const scoreRed = typeof rawGame.scoreRed === 'number' 
            ? rawGame.scoreRed 
            : rawGoals.filter(g => g.team === 'Red' || redTeamNames.includes(g.scorer)).length;
        
        const scoreBlue = typeof rawGame.scoreBlue === 'number' 
            ? rawGame.scoreBlue 
            : rawGoals.filter(g => g.team === 'Blue' || blueTeamNames.includes(g.scorer)).length;

        let winnerTeam = 'Draw';
        if (scoreRed > scoreBlue) winnerTeam = 'Red';
        else if (scoreBlue > scoreRed) winnerTeam = 'Blue';

        const matchContext = {
            winnerTeam,
            scoreRed,
            scoreBlue,
            durationSeconds
        };

        // 10. Process Player Ratings & Roles
        const enrichedPlayers = RatingEngine.processAllPlayers(
            Object.values(playerMap),
            playerPassStats,
            playerDefenseStats,
            matchContext
        );

        // 11. Calculate Ball Possession & Effective Possession
        const possRedRaw = rawGame.possRed || (rawGame.thirds ? rawGame.thirds[0] : 1);
        const possBlueRaw = rawGame.possBlue || (rawGame.thirds ? rawGame.thirds[2] : 1);
        const totalPoss = possRedRaw + possBlueRaw || 1;
        const possession = {
            Red: Math.round((possRedRaw / totalPoss) * 100),
            Blue: Math.round((possBlueRaw / totalPoss) * 100)
        };

        const effRedRaw = rawGame.effectivePossRed || possRedRaw;
        const effBlueRaw = rawGame.effectivePossBlue || possBlueRaw;
        const totalEff = effRedRaw + effBlueRaw || 1;
        const effectivePossession = {
            Red: Math.round((effRedRaw / totalEff) * 100),
            Blue: Math.round((effBlueRaw / totalEff) * 100)
        };

        // 12. Build Chronological Match Timeline Events
        const timeline = [];

        rawGoals.forEach(g => {
            const rawSec = Math.round((g.tick || 0) / 60);
            const timeSec = Math.min(durationSeconds, Math.max(0, rawSec));
            const m = Math.floor(timeSec / 60);
            const s = timeSec % 60;
            const team = g.team || (redTeamNames.includes(g.scorer) ? 'Red' : 'Blue');
            const aName = typeof g.assist === 'string' ? g.assist : (g.assist && g.assist.player ? g.assist.player : null);
            
            timeline.push({
                tick: g.tick || 0,
                timeStr: `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`,
                type: 'GOAL',
                team: team,
                player: g.scorer,
                assist: aName,
                scoreRed: g.currentScore ? g.currentScore[0] : scoreRed,
                scoreBlue: g.currentScore ? g.currentScore[1] : scoreBlue,
                description: `${g.scorer} golü attı!${aName ? ` (Asist: ${aName})` : ''}`
            });
        });

        timeline.sort((a, b) => a.tick - b.tick);

        // 13. Aggregate Complete Team Summary
        const teamSummary = {
            Red: {
                score: scoreRed,
                possession: possession.Red,
                effectivePossession: effectivePossession.Red,
                fieldTilt: fieldTilt.Red,
                xg: shotStats.Red.totalXG,
                shots: shotStats.Red.shots || (rawGame.shotsRed || 0),
                shotsOnTarget: shotStats.Red.shotsOnTarget,
                bigChances: shotStats.Red.bigChances,
                bigChancesMissed: shotStats.Red.bigChancesMissed,
                passesCompleted: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.completed, 0) || (rawGame.passesRed || 0),
                passesAttempted: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.attempted, 0),
                passesForward: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.forward, 0),
                passesLateral: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.lateral, 0),
                passesBackward: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.backward, 0),
                passAccuracy: Math.round(
                    Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.completed, 0) /
                    Math.max(1, Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.attempted, 0)) * 100
                ),
                progressivePasses: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.progressive, 0),
                finalThirdEntries: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.finalThirdEntries, 0),
                secondaryAssists: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.secondaryAssists, 0),
                tertiaryAssists: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.tertiaryAssists, 0),
                goalChainTouches: Object.values(playerPassStats).filter(p => p.team === 'Red').reduce((acc, p) => acc + p.goalChainTouches, 0),
                duels: defensiveStats.Red.duels,
                duelWins: defensiveStats.Red.duelWins,
                duelWinRate: defensiveStats.Red.duelWinRate,
                interceptions: defensiveStats.Red.interceptions,
                tackles: defensiveStats.Red.tackles,
                clearances: defensiveStats.Red.clearances,
                dangerousTurnovers: defensiveStats.Red.dangerousTurnovers,
                rebounds: defensiveStats.Red.rebounds,
                counterRuns: defensiveStats.Red.counterRuns,
                sweeperActions: defensiveStats.Red.sweeperActions,
                pressureRelief: defensiveStats.Red.pressureRelief,
                saves: defensiveStats.Red.saves,
                goalsPrevented: defensiveStats.Red.goalsPrevented
            },
            Blue: {
                score: scoreBlue,
                possession: possession.Blue,
                effectivePossession: effectivePossession.Blue,
                fieldTilt: fieldTilt.Blue,
                xg: shotStats.Blue.totalXG,
                shots: shotStats.Blue.shots || (rawGame.shotsBlue || 0),
                shotsOnTarget: shotStats.Blue.shotsOnTarget,
                bigChances: shotStats.Blue.bigChances,
                bigChancesMissed: shotStats.Blue.bigChancesMissed,
                passesCompleted: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.completed, 0) || (rawGame.passesBlue || 0),
                passesAttempted: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.attempted, 0),
                passesForward: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.forward, 0),
                passesLateral: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.lateral, 0),
                passesBackward: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.backward, 0),
                passAccuracy: Math.round(
                    Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.completed, 0) /
                    Math.max(1, Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.attempted, 0)) * 100
                ),
                progressivePasses: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.progressive, 0),
                finalThirdEntries: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.finalThirdEntries, 0),
                secondaryAssists: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.secondaryAssists, 0),
                tertiaryAssists: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.tertiaryAssists, 0),
                goalChainTouches: Object.values(playerPassStats).filter(p => p.team === 'Blue').reduce((acc, p) => acc + p.goalChainTouches, 0),
                duels: defensiveStats.Blue.duels,
                duelWins: defensiveStats.Blue.duelWins,
                duelWinRate: defensiveStats.Blue.duelWinRate,
                interceptions: defensiveStats.Blue.interceptions,
                tackles: defensiveStats.Blue.tackles,
                clearances: defensiveStats.Blue.clearances,
                dangerousTurnovers: defensiveStats.Blue.dangerousTurnovers,
                rebounds: defensiveStats.Blue.rebounds,
                counterRuns: defensiveStats.Blue.counterRuns,
                sweeperActions: defensiveStats.Blue.sweeperActions,
                pressureRelief: defensiveStats.Blue.pressureRelief,
                saves: defensiveStats.Blue.saves,
                goalsPrevented: defensiveStats.Blue.goalsPrevented
            }
        };

        return {
            matchIndex,
            matchLabel: `Maç ${matchIndex + 1} (${scoreRed} - ${scoreBlue})`,
            stadium,
            durationSeconds,
            durationFormatted: `${Math.floor(durationSeconds / 60)}:${(durationSeconds % 60).toString().padStart(2, '0')}`,
            scoreRed,
            scoreBlue,
            winnerTeam,
            teamSummary,
            players: enrichedPlayers,
            shots: enrichedShots,
            touches: normalizedTouches,
            passes,
            passMatrix,
            timeline,
            playerPositions: rawGame.playerPositions || []
        };
    }
}
