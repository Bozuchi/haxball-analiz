/**
 * HaxMetrics AI - Directional Passing & Playmaking Engine
 * Analyzes completed passes, pass accuracy, directional distribution (Forward, Lateral, Backward),
 * progressive passes, key passes, expected assists (xA), and generates pass trajectories for visualizer.
 */

export class PassEngine {
    /**
     * Analyze passes and playmaking metrics from touch stream and shots
     */
    static analyzePasses(touches = [], shots = [], goals = [], stadium = null) {
        const passStats = {
            Red: { attempted: 0, completed: 0, forward: 0, lateral: 0, backward: 0, accuracy: 0, progressive: 0, finalThirdEntries: 0, keyPasses: 0, totalXA: 0, secondaryAssists: 0, tertiaryAssists: 0, goalChainTouches: 0 },
            Blue: { attempted: 0, completed: 0, forward: 0, lateral: 0, backward: 0, accuracy: 0, progressive: 0, finalThirdEntries: 0, keyPasses: 0, totalXA: 0, secondaryAssists: 0, tertiaryAssists: 0, goalChainTouches: 0 }
        };

        const playerPassStats = {};
        const passes = [];

        const initPlayer = (name, team) => {
            if (!playerPassStats[name]) {
                playerPassStats[name] = {
                    name,
                    team,
                    attempted: 0,
                    completed: 0,
                    forward: 0,
                    lateral: 0,
                    backward: 0,
                    accuracy: 0,
                    progressive: 0,
                    finalThirdEntries: 0,
                    keyPasses: 0,
                    xa: 0,
                    assists: 0,
                    secondaryAssists: 0,
                    tertiaryAssists: 0,
                    goalChainTouches: 0
                };
            }
        };

        const stadiumStr = typeof stadium === 'string' ? stadium : (stadium?.name || '');
        const isFutsal = stadiumStr.toLowerCase().includes('futsal') || stadiumStr.toLowerCase().includes('4x4');
        const finalThirdX = isFutsal ? 350 : 200;

        // 1. Analyze Sequential Touches for Pass Events, Trajectories & Direction
        for (let i = 0; i < touches.length - 1; i++) {
            const current = touches[i];
            const next = touches[i + 1];

            if (!current.player || !next.player) continue;
            initPlayer(current.player, current.team);
            initPlayer(next.player, next.team);

            // Same player consecutive touches (dribbling/carrying) - ignore as a pass
            if (current.player === next.player) continue;

            const passerTeam = current.team;
            playerPassStats[current.player].attempted++;
            passStats[passerTeam].attempted++;

            const dx = next.x - current.x;
            const dy = next.y - current.y;
            const passDistance = Math.hypot(dx, dy);

            // Directional Pass Classification (Trigonometric Angle relative to attacking goal)
            // Red attacks towards +X (targetAngle = 0), Blue attacks towards -X (targetAngle = PI)
            const targetAngle = passerTeam === 'Red' ? 0 : Math.PI;
            const passAngle = Math.atan2(dy, dx);
            let diffAngle = Math.abs(passAngle - targetAngle);
            if (diffAngle > Math.PI) diffAngle = 2 * Math.PI - diffAngle;
            const deg = (180 * diffAngle) / Math.PI;

            let direction = 'forward';
            if (deg < 60) {
                direction = 'forward';
            } else if (deg < 120) {
                direction = 'lateral';
            } else {
                direction = 'backward';
            }

            const progressiveGain = passerTeam === 'Red' ? dx : -dx;
            const isProgressive = progressiveGain >= 80 && passDistance >= 100;
            const isSuccessful = current.team === next.team;

            // Final Third Entry: Pass landing deep in attacking territory
            const isFinalThirdEntry = isSuccessful && (
                (passerTeam === 'Red' && next.x >= finalThirdX && current.x < finalThirdX) ||
                (passerTeam === 'Blue' && next.x <= -finalThirdX && current.x > -finalThirdX)
            );

            // Completed pass: consecutive touch is received by a teammate
            if (isSuccessful) {
                playerPassStats[current.player].completed++;
                passStats[passerTeam].completed++;

                if (direction === 'forward') {
                    playerPassStats[current.player].forward++;
                    passStats[passerTeam].forward++;
                } else if (direction === 'lateral') {
                    playerPassStats[current.player].lateral++;
                    passStats[passerTeam].lateral++;
                } else {
                    playerPassStats[current.player].backward++;
                    passStats[passerTeam].backward++;
                }

                if (isProgressive) {
                    playerPassStats[current.player].progressive++;
                    passStats[passerTeam].progressive++;
                }

                if (isFinalThirdEntry) {
                    playerPassStats[current.player].finalThirdEntries++;
                    passStats[passerTeam].finalThirdEntries++;
                }
            }

            // Record pass trajectory for 2D pitch visualizer
            passes.push({
                passer: current.player,
                receiver: next.player,
                team: current.team,
                from: { x: current.x, y: current.y },
                to: { x: next.x, y: next.y },
                successful: isSuccessful,
                isProgressive: isProgressive && isSuccessful,
                isFinalThirdEntry,
                direction
            });
        }

        // Calculate Pass Accuracy Percentages
        ['Red', 'Blue'].forEach(team => {
            const t = passStats[team];
            t.accuracy = t.attempted > 0 ? Math.round((t.completed / t.attempted) * 100) : 0;
        });

        Object.values(playerPassStats).forEach(p => {
            p.accuracy = p.attempted > 0 ? Math.round((p.completed / p.attempted) * 100) : 0;
        });

        // 2. Link Key Passes & Expected Assists (xA) to Shots
        (shots || []).forEach(shot => {
            const shotTick = shot.tick || 0;
            const shooterTeam = shot.team;
            const xgVal = parseFloat((shot.xg || 0.15).toFixed(2));

            // Find teammate touch immediately preceding the shot (within 240 ticks / 4 seconds)
            const priorTouches = touches.filter(t => 
                t.team === shooterTeam && 
                t.player !== shot.player && 
                t.tick < shotTick && 
                (shotTick - t.tick) <= 240
            );

            if (priorTouches.length > 0) {
                const passerTouch = priorTouches[priorTouches.length - 1];
                const passer = passerTouch.player;

                if (playerPassStats[passer]) {
                    playerPassStats[passer].keyPasses++;
                    playerPassStats[passer].xa = parseFloat((playerPassStats[passer].xa + xgVal).toFixed(2));
                    passStats[shooterTeam].keyPasses++;
                    passStats[shooterTeam].totalXA = parseFloat((passStats[shooterTeam].totalXA + xgVal).toFixed(2));
                }
            }
        });

        // 3. Goal Chain Build-up (Secondary & Tertiary Assists, Goal Chain Touches)
        (goals || []).forEach(goal => {
            const goalTick = goal.tick || 1000;
            const goalTeam = goal.team;

            // Collect all team touches within 720 ticks (12 seconds) prior to the goal
            const teamBuildUpTouches = touches.filter(t => 
                t.team === goalTeam && 
                t.tick <= goalTick && 
                (goalTick - t.tick) <= 720
            );

            // Traverse backwards from goal and collect distinct contributors (up to 5 players)
            const chainPlayers = [];
            for (let k = teamBuildUpTouches.length - 1; k >= 0; k--) {
                const pName = teamBuildUpTouches[k].player;
                if (pName && (chainPlayers.length === 0 || chainPlayers[chainPlayers.length - 1] !== pName)) {
                    chainPlayers.push(pName);
                    if (chainPlayers.length >= 5) break;
                }
            }

            // Index 0: Scorer, Index 1: Primary Assist, Index 2: 2nd Assist, Index 3: 3rd Assist
            chainPlayers.forEach((pName, idx) => {
                initPlayer(pName, goalTeam);
                playerPassStats[pName].goalChainTouches++;
                passStats[goalTeam].goalChainTouches++;

                if (idx === 2) {
                    // Secondary Assist (2nd Assist)
                    playerPassStats[pName].secondaryAssists++;
                    passStats[goalTeam].secondaryAssists++;
                } else if (idx === 3) {
                    // Tertiary Assist (3rd Assist)
                    playerPassStats[pName].tertiaryAssists++;
                    passStats[goalTeam].tertiaryAssists++;
                }
            });

            // 4. Ensure Official Goal Assists are fully credited
            if (goal.assist && goal.scorer !== goal.assist) {
                initPlayer(goal.assist, goal.team);
                const aPlayer = playerPassStats[goal.assist];
                aPlayer.assists = (aPlayer.assists || 0) + 1;
                
                // If xA wasn't captured from shot stream, ensure xA includes goal xG
                const goalXG = goal.shot ? (parseFloat(goal.shot.xg) || 0.40) : 0.40;
                if (aPlayer.xa === 0) {
                    aPlayer.xa = parseFloat(goalXG.toFixed(2));
                    aPlayer.keyPasses = Math.max(1, aPlayer.keyPasses);
                }
            }
        });

        return {
            passes,
            passStats,
            playerPassStats
        };
    }
}
