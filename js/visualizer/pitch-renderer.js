/**
 * HaxMetrics AI - 2D Tactical Pitch Renderer (Canvas API)
 * Renders Shot Maps (xG), Pass Networks, Player Heatmaps, and Average Formations.
 */

export class PitchRenderer {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        if (!canvasId || !this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
        
        // Pitch internal logical dimensions (matches Haxball Classic -420 to +420, -200 to +200)
        this.pitchWidth = 840;
        this.pitchHeight = 440;
        
        this.currentMode = 'shots'; // 'shots' | 'passes' | 'heatmap' | 'positions'
        this.currentMatch = null;
        this.selectedPlayer = 'ALL';
        this.hoveredItem = null;

        this.setupEventListeners();
        this.resize();
    }

    resize() {
        if (!this.canvas) return;
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width < 50 || rect.height < 50) return;
        const dpr = window.devicePixelRatio || 1;
        
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.scale(dpr, dpr);
        this.render();
    }

    setData(matchData) {
        this.currentMatch = matchData;
        this.selectedPlayer = 'ALL';
        this.hoveredItem = null;
        if (matchData) {
            // Auto-detect stadium scale from coordinate extents
            let maxX = 420;
            let maxY = 220;
            (matchData.touches || []).forEach(t => {
                const tx = typeof t.x === 'number' && Number.isFinite(t.x) ? Math.abs(t.x) : 0;
                const ty = typeof t.y === 'number' && Number.isFinite(t.y) ? Math.abs(t.y) : 0;
                if (tx > maxX) maxX = tx;
                if (ty > maxY) maxY = ty;
            });
            (matchData.shots || []).forEach(s => {
                const sx = typeof s.x === 'number' && Number.isFinite(s.x) ? Math.abs(s.x) : (s.from?.x && Number.isFinite(s.from.x) ? Math.abs(s.from.x) : 0);
                const sy = typeof s.y === 'number' && Number.isFinite(s.y) ? Math.abs(s.y) : (s.from?.y && Number.isFinite(s.from.y) ? Math.abs(s.from.y) : 0);
                if (sx > maxX) maxX = sx;
                if (sy > maxY) maxY = sy;
            });
            this.pitchWidth = Math.max(840, maxX * 2 + 60);
            this.pitchHeight = Math.max(440, maxY * 2 + 40);
        }
        this.resize();
    }

    setMode(mode) {
        this.currentMode = mode;
        this.hoveredItem = null;
        this.render();
    }

    setPlayerFilter(playerName) {
        this.selectedPlayer = playerName || 'ALL';
        this.hoveredItem = null;
        this.render();
    }

    // World to Canvas Coordinate Transformer
    worldToCanvas(x, y) {
        if (!this.canvas) return { x: 0, y: 0 };
        const rect = this.canvas.getBoundingClientRect();
        const w = rect.width;
        const h = rect.height;
        if (w < 50 || h < 50) return { x: 0, y: 0 };

        const safeX = typeof x === 'number' && Number.isFinite(x) ? x : 0;
        const safeY = typeof y === 'number' && Number.isFinite(y) ? y : 0;
        
        const scaleX = (w - 60) / this.pitchWidth;
        const scaleY = (h - 40) / this.pitchHeight;
        
        const canvasX = (safeX + this.pitchWidth / 2) * scaleX + 30;
        const canvasY = (safeY + this.pitchHeight / 2) * scaleY + 20;
        return { x: canvasX, y: canvasY };
    }

    render() {
        if (!this.ctx || !this.canvas) return;
        const rect = this.canvas.getBoundingClientRect();
        const w = rect.width;
        const h = rect.height;

        if (w < 80 || h < 60) return; // Prevent drawing when hidden or zero-size

        this.ctx.clearRect(0, 0, w, h);

        // 1. Draw Pitch Grass and Tactical Lines
        this.drawPitchLines(w, h);

        if (!this.currentMatch) return;

        // 2. Render Active Layer
        if (this.currentMode === 'shots') {
            this.drawShotMap();
        } else if (this.currentMode === 'passes') {
            this.drawPassNetwork();
        } else if (this.currentMode === 'heatmap') {
            this.drawHeatmap();
        } else if (this.currentMode === 'positions') {
            this.drawAveragePositions();
        }

        // 3. Draw Hover Tooltip if applicable
        if (this.hoveredItem) {
            this.drawTooltip(this.hoveredItem);
        }
    }

    /**
     * Draw professional tactical soccer pitch
     */
    drawPitchLines(w, h) {
        const ctx = this.ctx;
        const pLeft = 30;
        const pRight = Math.max(pLeft + 20, w - 30);
        const pTop = 20;
        const pBottom = Math.max(pTop + 20, h - 20);
        const pWidth = Math.max(20, pRight - pLeft);
        const pHeight = Math.max(20, pBottom - pTop);
        const pCenterX = (pLeft + pRight) / 2;
        const pCenterY = (pTop + pBottom) / 2;

        // Pitch Background Gradient
        const grad = ctx.createLinearGradient(0, pTop, 0, pBottom);
        grad.addColorStop(0, '#101d1c');
        grad.addColorStop(1, '#0c1615');
        ctx.fillStyle = grad;
        ctx.fillRect(pLeft, pTop, pWidth, pHeight);

        // Subtle grass stripes
        ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
        const stripeWidth = pWidth / 8;
        for (let i = 0; i < 8; i += 2) {
            ctx.fillRect(pLeft + i * stripeWidth, pTop, stripeWidth, pHeight);
        }

        // Border Line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(pLeft, pTop, pWidth, pHeight);

        // Halfway Line
        ctx.beginPath();
        ctx.moveTo(pCenterX, pTop);
        ctx.lineTo(pCenterX, pBottom);
        ctx.stroke();

        // Center Circle
        ctx.beginPath();
        const centerRadius = Math.max(2, pHeight * 0.18);
        ctx.arc(pCenterX, pCenterY, centerRadius, 0, Math.PI * 2);
        ctx.stroke();

        // Center Spot
        ctx.beginPath();
        ctx.arc(pCenterX, pCenterY, 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.fill();

        // Left Goal Box & Net (Blue Net / Red Attack)
        const boxH = pHeight * 0.45;
        const boxW = pWidth * 0.14;
        ctx.strokeRect(pLeft, pCenterY - boxH / 2, boxW, boxH);

        // Right Goal Box & Net (Red Net / Blue Attack)
        ctx.strokeRect(pRight - boxW, pCenterY - boxH / 2, boxW, boxH);

        // Left Goalposts (Net behind line)
        const goalH = pHeight * 0.28;
        const goalDepth = 18;
        ctx.fillStyle = 'rgba(59, 130, 246, 0.15)'; // Blue goal tint
        ctx.fillRect(pLeft - goalDepth, pCenterY - goalH / 2, goalDepth, goalH);
        ctx.strokeStyle = '#3b82f6';
        ctx.strokeRect(pLeft - goalDepth, pCenterY - goalH / 2, goalDepth, goalH);

        // Right Goalposts (Net behind line)
        ctx.fillStyle = 'rgba(239, 68, 68, 0.15)'; // Red goal tint
        ctx.fillRect(pRight, pCenterY - goalH / 2, goalDepth, goalH);
        ctx.strokeStyle = '#ef4444';
        ctx.strokeRect(pRight, pCenterY - goalH / 2, goalDepth, goalH);
    }

    /**
     * 1. Draw Shot Map with xG Bubble Sizing
     */
    drawShotMap() {
        const ctx = this.ctx;
        if (!this.currentMatch) return;
        const shots = this.currentMatch.shots || [];

        // Sort shots so that goals are rendered on top of normal shots
        const sortedShots = [...shots].sort((a, b) => (a.isGoal ? 1 : 0) - (b.isGoal ? 1 : 0));

        sortedShots.forEach(shot => {
            if (this.selectedPlayer !== 'ALL' && shot.player !== this.selectedPlayer) return;

            const shotX = typeof shot.x === 'number' && Number.isFinite(shot.x) ? shot.x : (shot.from?.x ?? 0);
            const shotY = typeof shot.y === 'number' && Number.isFinite(shot.y) ? shot.y : (shot.from?.y ?? 0);
            const pos = this.worldToCanvas(shotX, shotY);
            const radius = Math.max(6, Math.min(22, (shot.xg || 0.1) * 26 + 5));

            // Trajectory Line to Target
            const defaultTargetX = shot.team === 'Red' ? this.pitchWidth / 2 - 50 : -this.pitchWidth / 2 + 50;
            const targetX = shot.to && typeof shot.to.x === 'number' && Number.isFinite(shot.to.x) ? shot.to.x : defaultTargetX;
            const targetY = shot.to && typeof shot.to.y === 'number' && Number.isFinite(shot.to.y) ? shot.to.y : 0;
            const goalTarget = this.worldToCanvas(targetX, targetY);

            ctx.beginPath();
            ctx.moveTo(pos.x, pos.y);
            ctx.lineTo(goalTarget.x, goalTarget.y);
            ctx.strokeStyle = shot.isGoal 
                ? 'rgba(16, 185, 129, 0.7)' 
                : (shot.onTarget ? 'rgba(245, 158, 11, 0.4)' : 'rgba(255, 255, 255, 0.15)');
            ctx.lineWidth = shot.isGoal ? 2.5 : (shot.onTarget ? 1.5 : 1);
            ctx.setLineDash(shot.isGoal ? [] : (shot.onTarget ? [4, 2] : [3, 3]));
            ctx.stroke();
            ctx.setLineDash([]);

            // Draw xG Node Circle
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);

            if (shot.isGoal) {
                // Goal Marker: Vivid Team Color with Thick Emerald Ring
                ctx.fillStyle = shot.team === 'Red' ? '#e11d48' : '#0284c7';
                ctx.fill();
                ctx.lineWidth = 3;
                ctx.strokeStyle = '#10b981'; // Vibrant Emerald Border
                ctx.stroke();

                // Goal Emoji Indicator in center
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 11px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('⚽', pos.x, pos.y);
            } else if (shot.onTarget) {
                // Shot On Target: Amber Ring
                ctx.fillStyle = shot.team === 'Red' ? 'rgba(244, 63, 94, 0.4)' : 'rgba(56, 189, 248, 0.4)';
                ctx.fill();
                ctx.lineWidth = 2;
                ctx.strokeStyle = '#f59e0b';
                ctx.stroke();
            } else {
                // Off-Target Shot: Subtle dashed outline
                ctx.fillStyle = shot.team === 'Red' ? 'rgba(244, 63, 94, 0.2)' : 'rgba(56, 189, 248, 0.2)';
                ctx.fill();
                ctx.lineWidth = 1.2;
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
                ctx.stroke();
            }

            // Store screen coordinates for hover tooltip detection
            shot.screenPos = { x: pos.x, y: pos.y, radius };
        });
    }

    /**
     * 2. Draw Pass Network & Progressive Passes
     */
    drawPassNetwork() {
        const ctx = this.ctx;
        if (!this.currentMatch) return;
        const passes = this.currentMatch.passes || [];

        passes.forEach(p => {
            if (this.selectedPlayer !== 'ALL' && p.passer !== this.selectedPlayer && p.receiver !== this.selectedPlayer) return;

            const fromX = p.from && typeof p.from.x === 'number' ? p.from.x : 0;
            const fromY = p.from && typeof p.from.y === 'number' ? p.from.y : 0;
            const toX = p.to && typeof p.to.x === 'number' ? p.to.x : 0;
            const toY = p.to && typeof p.to.y === 'number' ? p.to.y : 0;

            const fromPos = this.worldToCanvas(fromX, fromY);
            const toPos = this.worldToCanvas(toX, toY);

            ctx.beginPath();
            ctx.moveTo(fromPos.x, fromPos.y);
            ctx.lineTo(toPos.x, toPos.y);

            if (p.successful) {
                if (p.isProgressive) {
                    ctx.strokeStyle = '#10b981'; // Emerald for progressive
                    ctx.lineWidth = 2.2;
                } else {
                    ctx.strokeStyle = p.team === 'Red' ? 'rgba(239, 68, 68, 0.45)' : 'rgba(59, 130, 246, 0.45)';
                    ctx.lineWidth = 1.4;
                }
            } else {
                ctx.strokeStyle = 'rgba(244, 63, 94, 0.3)'; // Red-pink dashed for intercepted
                ctx.setLineDash([2, 4]);
                ctx.lineWidth = 1;
            }

            ctx.stroke();
            ctx.setLineDash([]);

            // Draw directional arrow on progressive passes
            if (p.isProgressive && p.successful) {
                this.drawArrowhead(fromPos, toPos, 8, '#10b981');
            }
        });
    }

    /**
     * 3. Draw Player Heatmap (Kernel Density Estimation)
     */
    drawHeatmap() {
        const ctx = this.ctx;
        if (!this.currentMatch) return;
        const touches = this.currentMatch.touches || [];
        const filteredTouches = touches.filter(t => 
            this.selectedPlayer === 'ALL' || t.player === this.selectedPlayer
        );

        filteredTouches.forEach(t => {
            const tx = typeof t.x === 'number' ? t.x : 0;
            const ty = typeof t.y === 'number' ? t.y : 0;
            const pos = this.worldToCanvas(tx, ty);
            const radius = 32;

            const radGrad = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, radius);
            if (t.team === 'Red') {
                radGrad.addColorStop(0, 'rgba(239, 68, 68, 0.45)');
                radGrad.addColorStop(0.5, 'rgba(245, 158, 11, 0.25)');
                radGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
            } else {
                radGrad.addColorStop(0, 'rgba(59, 130, 246, 0.45)');
                radGrad.addColorStop(0.5, 'rgba(16, 185, 129, 0.25)');
                radGrad.addColorStop(1, 'rgba(59, 130, 246, 0)');
            }

            ctx.fillStyle = radGrad;
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    /**
     * 4. Draw Average Positions & Tactical Shape
     */
    drawAveragePositions() {
        const ctx = this.ctx;
        if (!this.currentMatch) return;
        const players = this.currentMatch.players || [];
        const touches = this.currentMatch.touches || [];

        players.forEach(p => {
            // Calculate average X and Y from touches
            const pTouches = touches.filter(t => t.player === p.name);
            let avgX = p.team === 'Red' ? 50 : -50;
            let avgY = 0;

            if (pTouches.length > 0) {
                avgX = pTouches.reduce((acc, t) => acc + (typeof t.x === 'number' ? t.x : 0), 0) / pTouches.length;
                avgY = pTouches.reduce((acc, t) => acc + (typeof t.y === 'number' ? t.y : 0), 0) / pTouches.length;
            }

            const pos = this.worldToCanvas(avgX, avgY);

            // Node Circle
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, 14, 0, Math.PI * 2);
            ctx.fillStyle = p.team === 'Red' ? '#ef4444' : '#3b82f6';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();

            // Player Initials
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText((p.name || 'PL').substring(0, 3).toUpperCase(), pos.x, pos.y);

            // Name Label below
            ctx.font = '11px sans-serif';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.fillText(p.name, pos.x, pos.y + 20);
        });
    }

    drawArrowhead(from, to, radius, color) {
        const ctx = this.ctx;
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(to.x, to.y);
        ctx.lineTo(to.x - radius * Math.cos(angle - Math.PI / 6), to.y - radius * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(to.x - radius * Math.cos(angle + Math.PI / 6), to.y - radius * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
    }

    setupEventListeners() {
        if (!this.canvas) return;

        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            if (this.currentMode === 'shots' && this.currentMatch?.shots) {
                let found = null;
                for (const shot of this.currentMatch.shots) {
                    if (this.selectedPlayer !== 'ALL' && shot.player !== this.selectedPlayer) continue;
                    if (shot.screenPos) {
                        const dist = Math.hypot(mouseX - shot.screenPos.x, mouseY - shot.screenPos.y);
                        if (dist <= shot.screenPos.radius + 4) {
                            found = {
                                type: 'shot',
                                data: shot,
                                x: shot.screenPos.x,
                                y: shot.screenPos.y
                            };
                            break;
                        }
                    }
                }
                const isHoverChanged = (this.hoveredItem && !found) || (!this.hoveredItem && found) || (this.hoveredItem && found && this.hoveredItem.data !== found.data);
                if (isHoverChanged) {
                    this.hoveredItem = found;
                    this.render();
                }
            } else if (this.hoveredItem) {
                this.hoveredItem = null;
                this.render();
            }
        });

        this.canvas.addEventListener('mouseleave', () => {
            if (this.hoveredItem) {
                this.hoveredItem = null;
                this.render();
            }
        });

        window.addEventListener('resize', () => this.resize());
    }

    drawTooltip(item) {
        if (item.type !== 'shot') return;
        const ctx = this.ctx;
        const s = item.data;

        const lines = [
            `Oyuncu: ${s.player} (${s.team})`,
            `Beklenen Gol (xG): ${s.xg}`,
            `Sonuç: ${s.isGoal ? '⚽ GOL!' : (s.onTarget ? '🎯 İsabetli' : '❌ Dışarı')}`,
            `Mesafe: ${s.distance}px | Açı: ${s.angleDeg}°`,
            `Kalite: ${s.qualityTier}`
        ];

        ctx.font = '11px sans-serif';
        const padding = 8;
        const boxWidth = 190;
        const boxHeight = lines.length * 16 + padding * 2;

        let boxX = item.x + 15;
        let boxY = item.y - boxHeight / 2;

        if (boxX + boxWidth > this.canvas.width / (window.devicePixelRatio || 1) - 10) {
            boxX = item.x - boxWidth - 15;
        }

        // Draw Tooltip Box
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.strokeStyle = s.isGoal ? '#10b981' : 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 6);
        ctx.fill();
        ctx.stroke();

        // Draw Text Lines
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        lines.forEach((line, idx) => {
            ctx.fillStyle = idx === 0 
                ? '#38bdf8' 
                : (idx === 1 ? '#f59e0b' : (idx === 2 && s.isGoal ? '#10b981' : '#e2e8f0'));
            ctx.font = idx === 0 ? 'bold 11px sans-serif' : '11px sans-serif';
            ctx.fillText(line, boxX + padding, boxY + padding + idx * 16);
        });
    }
}
