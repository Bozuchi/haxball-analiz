/**
 * HaxMetrics AI - Player Ability Radar Chart (Canvas API)
 * Draws a 5-axis tactical spider/radar chart for player attributes.
 */

export class RadarChart {
    constructor(canvasId) {
        this.canvasId = canvasId;
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
    }

    resize() {
        this.canvas = document.getElementById(this.canvasId);
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');

        const rect = this.canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const w = rect.width > 50 ? rect.width : 340;
        const h = rect.height > 50 ? rect.height : 260;

        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        this.ctx.resetTransform?.() || this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.scale(dpr, dpr);
    }

    draw(playerData) {
        this.resize();
        if (!this.ctx || !this.canvas || !playerData) return;

        const rect = this.canvas.getBoundingClientRect();
        const w = rect.width > 50 ? rect.width : 340;
        const h = rect.height > 50 ? rect.height : 260;
        const ctx = this.ctx;

        ctx.clearRect(0, 0, w, h);

        const centerX = w / 2;
        const centerY = h / 2;
        
        // Ensure the radar radius allows full room for left/right labels without any clipping
        const radius = Math.max(20, Math.min((centerX - 82), (centerY - 36), 88));

        const axes = [
            { key: 'finishing', label: 'Bitiricilik' },
            { key: 'passing', label: 'Pas & İlerleme' },
            { key: 'vision', label: 'Görüş (xA)' },
            { key: 'defense', label: 'Savunma' },
            { key: 'possession', label: 'Top Güvenliği' }
        ];

        const numAxes = axes.length;
        const angleStep = (Math.PI * 2) / numAxes;

        // 1. Draw Concentric Grid Polygons (Levels 20%, 40%, 60%, 80%, 100%)
        const levels = [0.2, 0.4, 0.6, 0.8, 1.0];
        levels.forEach(lvl => {
            ctx.beginPath();
            for (let i = 0; i < numAxes; i++) {
                const angle = i * angleStep - Math.PI / 2;
                const x = centerX + Math.cos(angle) * (radius * lvl);
                const y = centerY + Math.sin(angle) * (radius * lvl);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.strokeStyle = lvl === 1.0 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.07)';
            ctx.lineWidth = 1;
            ctx.stroke();
        });

        // 2. Draw Radial Axis Lines & Precise Smart Labels
        ctx.font = '600 11px Inter, -apple-system, sans-serif';
        axes.forEach((axis, i) => {
            const angle = i * angleStep - Math.PI / 2;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const nodeX = centerX + cos * radius;
            const nodeY = centerY + sin * radius;

            ctx.beginPath();
            ctx.moveTo(centerX, centerY);
            ctx.lineTo(nodeX, nodeY);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
            ctx.stroke();

            // Smart Alignment based on quadrant
            let labelX = nodeX;
            let labelY = nodeY;

            if (Math.abs(cos) < 0.25) {
                // Top or Bottom axis
                ctx.textAlign = 'center';
                if (sin < 0) {
                    ctx.textBaseline = 'bottom';
                    labelY -= 6;
                } else {
                    ctx.textBaseline = 'top';
                    labelY += 6;
                }
            } else if (cos > 0) {
                // Right side axes (Pas & İlerleme, Görüş)
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                labelX += 8;
            } else {
                // Left side axes (Top Güvenliği, Savunma)
                ctx.textAlign = 'right';
                ctx.textBaseline = 'middle';
                labelX -= 8;
            }

            ctx.fillStyle = '#cbd5e1';
            ctx.fillText(axis.label, labelX, labelY);
        });

        // 3. Draw Player Radar Data Polygon
        const radarValues = playerData.radar || { finishing: 50, passing: 50, vision: 50, defense: 50, possession: 50 };
        ctx.beginPath();

        axes.forEach((axis, i) => {
            const val = Math.min(100, Math.max(12, radarValues[axis.key] || 50)) / 100;
            const angle = i * angleStep - Math.PI / 2;
            const x = centerX + Math.cos(angle) * (radius * val);
            const y = centerY + Math.sin(angle) * (radius * val);

            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });

        ctx.closePath();

        // Fill Color (Team Red vs Team Blue)
        const isRed = playerData.team === 'Red';
        ctx.fillStyle = isRed ? 'rgba(244, 63, 94, 0.35)' : 'rgba(56, 189, 248, 0.35)';
        ctx.fill();

        ctx.strokeStyle = isRed ? '#f43f5e' : '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // 4. Draw Vertex Node Points
        axes.forEach((axis, i) => {
            const val = Math.min(100, Math.max(12, radarValues[axis.key] || 50)) / 100;
            const angle = i * angleStep - Math.PI / 2;
            const x = centerX + Math.cos(angle) * (radius * val);
            const y = centerY + Math.sin(angle) * (radius * val);

            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.strokeStyle = isRed ? '#f43f5e' : '#38bdf8';
            ctx.lineWidth = 2;
            ctx.stroke();
        });
    }
}
