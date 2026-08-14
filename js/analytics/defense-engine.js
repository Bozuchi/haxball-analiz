/**
 * HaxMetrics AI - Defensive Actions, Duels & Transition Engine
 * Analyzes duels, duel win rate %, tackles, interceptions, clearances,
 * dangerous turnovers, second-ball rebounds, counter-runs, and goalkeeper saves.
 */

export class DefenseEngine {
    /**
     * Process defensive duels, turnovers, saves, rebounds, sweeper actions, and pressure relief
     */
    static analyzeDefense(touches = [], shots = [], thirds = [0, 0, 0], stadium = null) {
        const defensiveStats = {
            Red: { 
                duels: 0, duelWins: 0, duelLosses: 0, duelWinRate: 0,
                cornerDuels: 0, interceptionDuels: 0,
                tackles: 0, interceptions: 0, clearances: 0, 
                dangerousTurnovers: 0, saves: 0, goalsPrevented: 0,
                rebounds: 0, counterRuns: 0, sweeperActions: 0,
                pressuredTouches: 0, pressureRelief: 100
            },
            Blue: { 
                duels: 0, duelWins: 0, duelLosses: 0, duelWinRate: 0,
                cornerDuels: 0, interceptionDuels: 0,
                tackles: 0, interceptions: 0, clearances: 0, 
                dangerousTurnovers: 0, saves: 0, goalsPrevented: 0,
                rebounds: 0, counterRuns: 0, sweeperActions: 0,
                pressuredTouches: 0, pressureRelief: 100
            }
        };

        const playerDefenseStats = {};

        const initPlayer = (name, team) => {
            if (!playerDefenseStats[name]) {
                playerDefenseStats[name] = {
                    name,
                    team,
                    duels: 0,
                    duelWins: 0,
                    duelLosses: 0,
                    duelWinRate: 0,
                    cornerDuels: 0,
                    interceptionDuels: 0,
                    tackles: 0,
                    interceptions: 0,
                    clearances: 0,
                    dangerousTurnovers: 0,
                    saves: 0,
                    goalsPrevented: 0,
                    rebounds: 0,
                    counterRuns: 0,
                    sweeperActions: 0,
                    pressuredTouches: 0,
                    totalTouches: 0,
                    pressureRelief: 100,
                    deepBoxTouches: 0
                };
            }
        };

        const stadiumStr = typeof stadium === 'string' ? stadium : (stadium?.name || '');
        const isFutsal = stadiumStr.toLowerCase().includes('futsal') || stadiumStr.toLowerCase().includes('4x4');
        const cornerX = isFutsal ? 600 : 320;
        const cornerY = isFutsal ? 220 : 130;
        const defBoxX = isFutsal ? 450 : 220;
        const sweeperThreshold = isFutsal ? 350 : 200;

        // 1. Analyze Duels, Tackles, Interceptions, Clearances, Rebounds, and Turnovers
        for (let i = 0; i < touches.length - 1; i++) {
            const current = touches[i];
            const next = touches[i + 1];

            if (!current.player || !next.player) continue;
            initPlayer(current.player, current.team);
            initPlayer(next.player, next.team);

            playerDefenseStats[current.player].totalTouches++;

            const dx = next.x - current.x;
            const dy = next.y - current.y;
            const distance = Math.hypot(dx, dy);
            const dt = Math.abs((next.tick || 0) - (current.tick || 0));

            // Track deep defensive box presence to detect goalkeepers
            if ((current.team === 'Red' && current.x < -defBoxX) || (current.team === 'Blue' && current.x > defBoxX)) {
                playerDefenseStats[current.player].deepBoxTouches++;
            }

            // A) Possession turnover / duel contest between opposing players
            if (current.team !== next.team) {
                const winner = next.player;
                const loser = current.player;
                const winnerTeam = next.team;
                const loserTeam = current.team;

                // Mark pressured touches
                playerDefenseStats[loser].pressuredTouches++;
                defensiveStats[loserTeam].pressuredTouches++;
                if (distance < 60 || dt < 25) {
                    playerDefenseStats[winner].pressuredTouches++;
                    defensiveStats[winnerTeam].pressuredTouches++;
                }

                // Duel categorization: Corner duel vs Interception duel vs Open duel
                const isCorner = Math.abs(current.x) > cornerX && Math.abs(current.y) > cornerY;
                const isInterceptionDuel = distance >= 60;

                // Update Duel Counts & Win/Loss
                playerDefenseStats[winner].duels++;
                playerDefenseStats[winner].duelWins++;
                defensiveStats[winnerTeam].duels++;
                defensiveStats[winnerTeam].duelWins++;

                playerDefenseStats[loser].duels++;
                playerDefenseStats[loser].duelLosses++;
                defensiveStats[loserTeam].duels++;
                defensiveStats[loserTeam].duelLosses++;

                if (isCorner) {
                    playerDefenseStats[winner].cornerDuels++;
                    defensiveStats[winnerTeam].cornerDuels++;
                }
                if (isInterceptionDuel) {
                    playerDefenseStats[winner].interceptionDuels++;
                    defensiveStats[winnerTeam].interceptionDuels++;
                }

                // Tackle (<55px physical contest) vs Interception (>=55px ball reading)
                if (distance < 55 || dt < 25) {
                    playerDefenseStats[winner].tackles++;
                    defensiveStats[winnerTeam].tackles++;
                } else {
                    playerDefenseStats[winner].interceptions++;
                    defensiveStats[winnerTeam].interceptions++;
                }

                // Dangerous Turnover in defensive third
                const isDangerous = (loserTeam === 'Red' && current.x < (isFutsal ? -300 : -140)) ||
                                    (loserTeam === 'Blue' && current.x > (isFutsal ? 300 : 140));
                if (isDangerous) {
                    playerDefenseStats[loser].dangerousTurnovers++;
                    defensiveStats[loserTeam].dangerousTurnovers++;
                }

                // Defensive Clearance out of dangerous penalty box
                const isClearance = (winnerTeam === 'Red' && next.x < (isFutsal ? -420 : -220)) ||
                                    (winnerTeam === 'Blue' && next.x > (isFutsal ? 420 : 220));
                if (isClearance) {
                    playerDefenseStats[winner].clearances++;
                    defensiveStats[winnerTeam].clearances++;
                }

                // Counter Run / Fast Transition: Turnover won in defensive half and moving fast into attack
                const wonInDefHalf = (winnerTeam === 'Red' && next.x < 0) || (winnerTeam === 'Blue' && next.x > 0);
                if (wonInDefHalf) {
                    let reachedAttack = false;
                    for (let k = i + 1; k < Math.min(touches.length, i + 5); k++) {
                        const futTouch = touches[k];
                        if (futTouch.team === winnerTeam) {
                            if ((winnerTeam === 'Red' && futTouch.x > (isFutsal ? 350 : 180)) ||
                                (winnerTeam === 'Blue' && futTouch.x < (isFutsal ? -350 : -180))) {
                                reachedAttack = true;
                                break;
                            }
                        } else {
                            break;
                        }
                    }
                    if (reachedAttack) {
                        playerDefenseStats[winner].counterRuns++;
                        defensiveStats[winnerTeam].counterRuns++;
                    }
                }
            } else {
                // Same team sequential touch: Check Rebound / Second Ball Recovery
                if (current.player === next.player && dt > 0 && dt <= 12) {
                    playerDefenseStats[current.player].rebounds++;
                    defensiveStats[current.team].rebounds++;
                }
            }
        }

        // Identify primary Goalkeepers based on deep box presence
        let redKeeper = null, maxRedBox = 0;
        let blueKeeper = null, maxBlueBox = 0;

        Object.values(playerDefenseStats).forEach(p => {
            if (p.team === 'Red' && p.deepBoxTouches > maxRedBox) {
                maxRedBox = p.deepBoxTouches;
                redKeeper = p.name;
            } else if (p.team === 'Blue' && p.deepBoxTouches > maxBlueBox) {
                maxBlueBox = p.deepBoxTouches;
                blueKeeper = p.name;
            }
        });

        // Detect Sweeper Actions (Keeper active defensive interventions outside deep defensive box)
        touches.forEach(t => {
            if (t.player === redKeeper && t.x > -sweeperThreshold) {
                playerDefenseStats[redKeeper].sweeperActions++;
                defensiveStats.Red.sweeperActions++;
            } else if (t.player === blueKeeper && t.x < sweeperThreshold) {
                playerDefenseStats[blueKeeper].sweeperActions++;
                defensiveStats.Blue.sweeperActions++;
            }
        });

        // Calculate Duel Win Rate and Pressure Relief
        ['Red', 'Blue'].forEach(team => {
            const t = defensiveStats[team];
            t.duelWinRate = t.duels > 0 ? Math.round((t.duelWins / t.duels) * 100) : 0;
        });

        Object.values(playerDefenseStats).forEach(p => {
            p.duelWinRate = p.duels > 0 ? Math.round((p.duelWins / p.duels) * 100) : 0;
            
            // Pressure Relief % (Percentage of possession touches without physical turnover contest)
            const totalT = Math.max(1, p.totalTouches);
            p.pressureRelief = Math.max(0, Math.min(100, Math.round((1 - p.pressuredTouches / totalT) * 100)));
        });

        ['Red', 'Blue'].forEach(team => {
            const teamPlayers = Object.values(playerDefenseStats).filter(p => p.team === team);
            if (teamPlayers.length > 0) {
                defensiveStats[team].pressureRelief = Math.round(
                    teamPlayers.reduce((acc, p) => acc + p.pressureRelief, 0) / teamPlayers.length
                );
            }
        });

        // 2. Pure Goalkeeper & Goal-Line Saves
        const countedSaveTicks = new Set();

        (shots || []).forEach(shot => {
            if (shot.onTarget && !shot.isGoal) {
                let saverName = shot.savedBy;
                
                if (!saverName) {
                    const defTouches = touches.filter(t => 
                        t.team !== shot.team && 
                        t.tick >= shot.tick && 
                        (t.tick - shot.tick) <= 180
                    );
                    if (defTouches.length > 0) {
                        saverName = defTouches[0].player;
                    }
                }

                if (!saverName) return;

                const defendingTeam = shot.team === 'Red' ? 'Blue' : 'Red';
                const xgVal = parseFloat((shot.xg || 0.20).toFixed(2));
                const shotTick = shot.tick || 0;

                const saveKey = `${saverName}_${Math.floor(shotTick / 30)}`;
                if (!countedSaveTicks.has(saveKey)) {
                    countedSaveTicks.add(saveKey);
                    defensiveStats[defendingTeam].saves++;
                    defensiveStats[defendingTeam].goalsPrevented = parseFloat((defensiveStats[defendingTeam].goalsPrevented + xgVal).toFixed(2));

                    if (playerDefenseStats[saverName]) {
                        playerDefenseStats[saverName].saves++;
                        playerDefenseStats[saverName].goalsPrevented = parseFloat((playerDefenseStats[saverName].goalsPrevented + xgVal).toFixed(2));
                    }
                }
            }
        });

        // 3. Field Tilt Calculation
        const totalThirdTicks = (thirds[0] || 0) + (thirds[1] || 0) + (thirds[2] || 0);
        let redFieldTilt = 50;
        let blueFieldTilt = 50;

        if (totalThirdTicks > 0) {
            const redAttackingTouches = thirds[2] || 1;
            const blueAttackingTouches = thirds[0] || 1;
            const totalAttackingTouches = redAttackingTouches + blueAttackingTouches;

            redFieldTilt = Math.round((redAttackingTouches / Math.max(1, totalAttackingTouches)) * 100);
            blueFieldTilt = 100 - redFieldTilt;
        }

        return {
            defensiveStats,
            playerDefenseStats,
            fieldTilt: {
                Red: redFieldTilt,
                Blue: blueFieldTilt
            }
        };
    }
}
