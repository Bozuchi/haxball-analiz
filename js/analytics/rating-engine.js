/**
 * HaxMetrics AI - Player Performance Rating & Archetype Engine
 * Computes a weighted 1.0 - 10.0 overall performance rating, determines MOTM,
 * and categorizes tactical roles and skill attributes.
 */

export class RatingEngine {
    /**
     * Compute comprehensive player rating
     * @param {Object} player - Raw player profile
     * @param {Object} passStats - Pass metrics
     * @param {Object} defStats - Defensive metrics
     * @param {Object} matchContext - Match winner, score, duration
     * @returns {Object} Enriched player profile with rating, role, and attributes
     */
    static calculatePlayerRating(player, passStats = {}, defStats = {}, matchContext = {}) {
        let rating = 6.0; // Baseline average performance

        const goals = player.goals || 0;
        const xg = player.xg || 0;
        const assists = player.assists || 0;
        const xa = passStats.xa || 0;
        const shots = player.shots || 0;
        const shotsOnTarget = player.shotsOnTarget || 0;
        const keyPasses = passStats.keyPasses || 0;
        const progressivePasses = passStats.progressive || 0;
        const forwardPasses = passStats.forward || 0;
        const passAccuracy = passStats.accuracy || 70;
        const completedPasses = passStats.completed || 0;
        
        const duels = defStats.duels || 0;
        const duelWins = defStats.duelWins || 0;
        const duelWinRate = defStats.duelWinRate || 50;
        const tackles = defStats.tackles || 0;
        const interceptions = defStats.interceptions || 0;
        const clearances = defStats.clearances || 0;
        const saves = defStats.saves || 0;
        const dangerousTurnovers = defStats.dangerousTurnovers || 0;
        const rebounds = defStats.rebounds || 0;
        const counterRuns = defStats.counterRuns || 0;

        // 1. Offensive & Transition Impact
        rating += goals * 1.15;
        rating += (goals - xg) * 0.40;
        rating += assists * 0.85;
        rating += xa * 0.50;
        rating += keyPasses * 0.28;
        rating += progressivePasses * 0.08;
        rating += forwardPasses * 0.04;
        rating += counterRuns * 0.15;

        // 2. Passing Efficiency
        if (completedPasses >= 4) {
            rating += (passAccuracy - 70) * 0.03;
        }

        // 3. Defensive & Goalkeeping Impact
        rating += duelWins * 0.12;
        rating += interceptions * 0.18;
        rating += tackles * 0.16;
        rating += clearances * 0.15;
        rating += saves * 0.45;
        rating += rebounds * 0.08;

        // 4. Mistakes & Negative Penalties
        rating -= dangerousTurnovers * 0.40;
        if (shots >= 4 && goals === 0 && xg >= 0.8) {
            rating -= 0.45;
        }

        // 5. Result Context (Winning team bonus)
        if (matchContext.winnerTeam === player.team) {
            rating += 0.25;
        }

        // Clamp between 3.0 and 10.0
        rating = Math.min(Math.max(parseFloat(rating.toFixed(1)), 3.0), 10.0);

        // Determine Tactical Role / Archetype
        const role = this.determinePlayerRole({
            goals, xg, assists, keyPasses, progressivePasses, tackles, interceptions, saves, clearances, duels
        });

        // Compute 5-Axis Radar Attributes (0 - 100)
        const radar = {
            finishing: Math.min(100, Math.round((goals * 30 + xg * 25 + (shotsOnTarget / Math.max(1, shots)) * 25))),
            passing: Math.min(100, Math.round(passAccuracy * 0.5 + forwardPasses * 5 + progressivePasses * 4 + completedPasses * 2)),
            vision: Math.min(100, Math.round(assists * 35 + keyPasses * 15 + xa * 30 + 15)),
            defense: Math.min(100, Math.round(duelWins * 12 + interceptions * 14 + tackles * 12 + clearances * 16 + saves * 25)),
            possession: Math.min(100, Math.round(Math.max(0, 100 - dangerousTurnovers * 20 + (passAccuracy * 0.2) + rebounds * 5)))
        };

        // Determine Key Strengths & Growth Areas
        const strengths = [];
        const growthAreas = [];

        if (goals >= 2 || (goals > xg && goals > 0)) strengths.push('Klinik Bitiricilik');
        if (keyPasses >= 2 || xa >= 0.5) strengths.push('Yaratıcı Pasör');
        if (forwardPasses >= 5 || progressivePasses >= 3) strengths.push('Dikine Oyun');
        if (duelWins >= 4 || duelWinRate >= 65) strengths.push('İkili Mücadele Hakimiyeti');
        if (interceptions + tackles >= 4) strengths.push('Yüksek Savunma Katkısı');
        if (passAccuracy >= 85) strengths.push('Garanti Pas İsabeti');
        if (saves >= 2) strengths.push('Kritik Kurtarışlar');
        if (rebounds >= 3) strengths.push('Dönen Top Hakimiyeti');

        if (dangerousTurnovers >= 2) growthAreas.push('Tehlikeli Bölgede Top Kaybı');
        if (passAccuracy < 60) growthAreas.push('Pas İsabetinde Düşüklük');
        if (shots >= 3 && goals === 0 && xg >= 0.5) growthAreas.push('Harcanan Net Fırsatlar');
        if (duels >= 3 && duelWinRate < 35) growthAreas.push('Düello Kayıpları');

        if (strengths.length === 0) strengths.push('Dengeli Oyun');
        if (growthAreas.length === 0) growthAreas.push('Konsantrasyonun Devamı');

        return {
            ...player,
            rating,
            role,
            radar,
            strengths,
            growthAreas,
            passStats,
            defStats
        };
    }

    /**
     * Categorize tactical role from match statistics
     */
    static determinePlayerRole(stats) {
        if (stats.saves >= 2) return 'Kaleci / Süpürücü (Sweeper)';
        if (stats.goals >= 2 || (stats.shots >= 4 && stats.xg >= 1.0)) return 'Bitirici Forvet (Finisher)';
        if (stats.assists >= 1 || stats.keyPasses >= 3) return 'Oyun Kurucu (Playmaker)';
        if (stats.clearances >= 3 || stats.interceptions >= 3) return 'Savunma Çapası (Anchor Def)';
        if (stats.tackles >= 3 || stats.duels >= 5) return 'Dinamik Orta Saha (Box-to-Box)';
        return 'Çok Yönlü Oyuncu (All-Rounder)';
    }

    /**
     * Process list of players and assign MOTM to the highest rating winner
     */
    static processAllPlayers(players, passStatsMap, defStatsMap, matchContext) {
        const enriched = players.map(p => {
            const pPass = passStatsMap[p.name] || {};
            const pDef = defStatsMap[p.name] || {};
            return this.calculatePlayerRating(p, pPass, pDef, matchContext);
        });

        // Determine Man of the Match (Highest rating on winning team, fallback to overall highest)
        let bestPlayer = null;
        let highestRating = -1;

        enriched.forEach(p => {
            const bonus = (p.team === matchContext.winnerTeam) ? 0.3 : 0;
            const score = p.rating + bonus;
            if (score > highestRating) {
                highestRating = score;
                bestPlayer = p.name;
            }
        });

        return enriched.map(p => ({
            ...p,
            isMOTM: p.name === bestPlayer
        }));
    }
}
