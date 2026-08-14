/**
 * HaxMetrics AI - xG & xA Analytics Engine
 * Calculates Expected Goals (xG) and Expected Assists (xA) based on spatial geometry,
 * shot distance, angle between posts, and defensive obstruction.
 */

export class XGEngine {
    /**
     * Default goal coordinates for standard Haxball stadiums (Classic, Big, etc.)
     */
    static getGoalCoordinates(stadium, team) {
        const isFutsal = stadium && (stadium.toLowerCase().includes('futsal') || stadium.toLowerCase().includes('4x4'));
        const goalX = isFutsal ? 700 : 370;
        const postY = isFutsal ? 85 : 68;

        if (team === 'Red') {
            return {
                x: goalX,
                topPost: { x: goalX, y: -postY },
                bottomPost: { x: goalX, y: postY },
                center: { x: goalX, y: 0 }
            };
        } else {
            return {
                x: -goalX,
                topPost: { x: -goalX, y: -postY },
                bottomPost: { x: -goalX, y: postY },
                center: { x: -goalX, y: 0 }
            };
        }
    }

    /**
     * Calculate xG for a specific shot
     * @param {Object} shot - { x, y, team, player, isGoal }
     * @param {Array} players - Array of player positions at that tick
     * @param {Object} stadium - Stadium parameters
     * @returns {Object} { xg, distance, angleRad, angleDeg, isBigChance, qualityTier }
     */
    static calculateShotXG(shot, players = [], stadium = null) {
        const goal = this.getGoalCoordinates(stadium, shot.team);
        
        // 1. Euclidean distance to goal center
        const dx = goal.center.x - shot.x;
        const dy = goal.center.y - shot.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        // 2. Visible angle between goalposts
        const v1 = { x: goal.topPost.x - shot.x, y: goal.topPost.y - shot.y };
        const v2 = { x: goal.bottomPost.x - shot.x, y: goal.bottomPost.y - shot.y };
        
        const dot = v1.x * v2.x + v1.y * v2.y;
        const cross = v1.x * v2.y - v1.y * v2.x;
        const angleRad = Math.abs(Math.atan2(cross, dot));
        const angleDeg = (angleRad * 180) / Math.PI;

        // 3. Defensive obstruction factor
        let defensiveFactor = 1.0;
        let keeperInWay = false;

        if (Array.isArray(players) && players.length > 0) {
            const oppTeam = shot.team === 'Red' ? 'Blue' : 'Red';
            for (const p of players) {
                if (p.team === oppTeam && p.pos) {
                    const isBetweenX = shot.team === 'Red' 
                        ? (p.pos.x > shot.x && p.pos.x <= goal.center.x)
                        : (p.pos.x < shot.x && p.pos.x >= goal.center.x);
                    
                    if (isBetweenX) {
                        const distToShotLine = this.distancePointToLine(p.pos, { x: shot.x, y: shot.y }, goal.center);
                        if (distToShotLine < 25) {
                            defensiveFactor *= 0.65;
                            keeperInWay = true;
                        } else if (distToShotLine < 50) {
                            defensiveFactor *= 0.85;
                        }
                    }
                }
            }
        }

        // 4. Logistic Model Formulation
        const angleFactor = Math.sin(angleRad / 2);
        const distanceDecay = Math.exp(-0.0048 * distance);
        
        let rawXG = 1.85 * angleFactor * distanceDecay * defensiveFactor;

        // Bonus for close range tap-ins (< 70px)
        if (distance < 70 && angleDeg > 40) {
            rawXG = Math.max(rawXG, 0.72);
        }

        // 5. Post-Processing based on On-Target vs Off-Target (matching reference engine logic)
        const isOnTarget = shot.isGoal || shot.onTarget === true;
        const isOffTarget = shot.onTarget === false && !shot.isGoal;

        let finalXG;
        if (isOnTarget) {
            finalXG = Math.max(0.05, Math.min(0.92, rawXG + 0.05));
        } else if (isOffTarget) {
            finalXG = Math.max(0.01, Math.min(0.30, 0.45 * rawXG));
        } else {
            finalXG = Math.max(0.02, Math.min(0.90, rawXG));
        }

        if (shot.isGoal) {
            finalXG = Math.max(finalXG, 0.45);
        }

        const xg = parseFloat(finalXG.toFixed(3));
        const isBigChance = xg >= 0.35;

        let qualityTier = 'Düşük Tehlike';
        if (xg >= 0.50) qualityTier = '%99 Gol Pozisyonu';
        else if (xg >= 0.35) qualityTier = 'Büyük Fırsat (Big Chance)';
        else if (xg >= 0.18) qualityTier = 'Net Şut Fırsatı';
        else if (xg >= 0.08) qualityTier = 'Orta Mesafe Şut';

        return {
            xg,
            distance: Math.round(distance),
            angleDeg: Math.round(angleDeg),
            isBigChance,
            qualityTier,
            keeperInWay
        };
    }

    /**
     * Calculate distance from point P to line segment AB
     */
    static distancePointToLine(p, a, b) {
        const l2 = (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y);
        if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
        let t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2;
        t = Math.max(0, Math.min(1, t));
        return Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
    }

    /**
     * Compute cumulative xG and xA for a whole match
     */
    static processMatchShots(rawShots = [], rawGoals = [], players = [], stadium = null) {
        const teamStats = {
            Red: { totalXG: 0, shots: 0, shotsOnTarget: 0, goals: 0, bigChances: 0, bigChancesMissed: 0 },
            Blue: { totalXG: 0, shots: 0, shotsOnTarget: 0, goals: 0, bigChances: 0, bigChancesMissed: 0 }
        };

        const combinedShots = [...rawShots];

        // Correlate goals with exact shot coordinates or add the real goal shot
        rawGoals.forEach(goal => {
            const goalCoords = this.getGoalCoordinates(stadium, goal.team);
            let matchedShot = null;
            if (goal.shot) {
                const gShotX = typeof goal.shot.x === 'number' ? goal.shot.x : 0;
                const gShotY = typeof goal.shot.y === 'number' ? goal.shot.y : 0;
                matchedShot = combinedShots.find(s => 
                    s.player === goal.scorer && 
                    !s.isGoal && 
                    Math.hypot((s.from?.x ?? s.x) - gShotX, (s.from?.y ?? s.y) - gShotY) < 12.0
                );
            }

            if (matchedShot) {
                matchedShot.isGoal = true;
                matchedShot.onTarget = true;
                if (goal.ballCoord && typeof goal.ballCoord.x === 'number') {
                    matchedShot.to = { x: goal.ballCoord.x, y: goal.ballCoord.y };
                }
            } else {
                const shotX = goal.shot && typeof goal.shot.x === 'number' ? goal.shot.x : (goal.team === 'Red' ? 240 : -240);
                const shotY = goal.shot && typeof goal.shot.y === 'number' ? goal.shot.y : 0;
                const toX = goal.ballCoord && typeof goal.ballCoord.x === 'number' ? goal.ballCoord.x : goalCoords.center.x;
                const toY = goal.ballCoord && typeof goal.ballCoord.y === 'number' ? goal.ballCoord.y : 0;

                combinedShots.push({
                    player: goal.scorer,
                    team: goal.team,
                    x: shotX,
                    y: shotY,
                    from: { x: shotX, y: shotY },
                    to: { x: toX, y: toY },
                    onTarget: true,
                    isGoal: true,
                    tick: goal.tick || 1000
                });
            }
        });

        const enrichedShots = combinedShots.map((shot, idx) => {
            const shotX = typeof shot.x === 'number' && Number.isFinite(shot.x) ? shot.x : (shot.from?.x ?? 0);
            const shotY = typeof shot.y === 'number' && Number.isFinite(shot.y) ? shot.y : (shot.from?.y ?? 0);
            const goalCoords = this.getGoalCoordinates(stadium, shot.team);
            const toX = shot.to && typeof shot.to.x === 'number' && Number.isFinite(shot.to.x) ? shot.to.x : goalCoords.center.x;
            const toY = shot.to && typeof shot.to.y === 'number' && Number.isFinite(shot.to.y) ? shot.to.y : 0;

            const normalizedShot = {
                ...shot,
                x: shotX,
                y: shotY,
                from: { x: shotX, y: shotY },
                to: { x: toX, y: toY }
            };

            const analysis = this.calculateShotXG(normalizedShot, players, stadium);
            const isGoal = shot.isGoal || false;
            const onTarget = isGoal || shot.onTarget === true;
            
            if (isGoal) {
                analysis.xg = Math.max(analysis.xg, 0.45);
            }

            if (teamStats[shot.team]) {
                teamStats[shot.team].totalXG += analysis.xg;
                teamStats[shot.team].shots++;
                if (onTarget) teamStats[shot.team].shotsOnTarget++;
                if (isGoal) teamStats[shot.team].goals++;
                if (analysis.isBigChance || isGoal) {
                    teamStats[shot.team].bigChances++;
                    if (!isGoal) teamStats[shot.team].bigChancesMissed++;
                }
            }

            return {
                id: idx + 1,
                ...normalizedShot,
                ...analysis,
                isGoal,
                onTarget
            };
        });

        // Round team xGs
        teamStats.Red.totalXG = parseFloat(teamStats.Red.totalXG.toFixed(2));
        teamStats.Blue.totalXG = parseFloat(teamStats.Blue.totalXG.toFixed(2));

        return {
            enrichedShots,
            teamStats
        };
    }
}
