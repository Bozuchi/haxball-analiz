/**
 * HaxMetrics AI - Haxball .hbr2 Replay Parser Bridge
 * Communicates with hax-sim-core.js to simulate the full match physics
 * and extract the array of all games in the recording.
 */

export class HaxReader {
    /**
     * Parse .hbr2 ArrayBuffer using deterministic replay simulator
     * @param {ArrayBuffer} arrayBuffer - Raw replay file bytes
     * @returns {Promise<Array>} List of raw game objects from replay
     */
    static async parse(arrayBuffer) {
        const uint8 = new Uint8Array(arrayBuffer);
        
        // Verify Magic Header "HBR2"
        const magic = String.fromCharCode(uint8[0], uint8[1], uint8[2], uint8[3]);
        if (magic !== 'HBR2') {
            throw new Error(`Geçersiz Replay formatı! Beklenen: HBR2, Gelen: ${magic}`);
        }

        return new Promise((resolve, reject) => {
            let resolved = false;

            // Timeout safety (15 seconds max)
            const timeoutId = setTimeout(() => {
                if (!resolved) {
                    resolved = true;
                    reject(new Error('Replay simülasyonu zaman aşımına uğradı. Dosya bozuk olabilir.'));
                }
            }, 15000);

            // Hook the parsed matches event from hax-sim-core.js
            window.onHaxballReplayParsed = (rawMatches) => {
                if (resolved) return;
                resolved = true;
                clearTimeout(timeoutId);

                if (Array.isArray(rawMatches) && rawMatches.length > 0) {
                    // Filter out empty aborted room states if any
                    const validGames = rawMatches.filter(g => 
                        (g.scoreRed > 0 || g.scoreBlue > 0) || 
                        (g.touches && g.touches.length > 10) || 
                        (g.shots && g.shots.length > 0) ||
                        (g.gameTicks > 300)
                    );
                    resolve(validGames.length > 0 ? validGames : rawMatches);
                } else {
                    reject(new Error('Replay dosyasında oynanmış bir maç bulunamadı.'));
                }
            };

            // Trigger simulator execution
            if (typeof window.loadHaxReplayBuffer === 'function') {
                try {
                    window.loadHaxReplayBuffer(arrayBuffer);
                } catch (err) {
                    clearTimeout(timeoutId);
                    reject(err);
                }
            } else {
                clearTimeout(timeoutId);
                reject(new Error('Haxball Simülasyon motoru (hax-sim-core.js) yüklenemedi.'));
            }
        });
    }
}
