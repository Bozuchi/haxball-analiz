/**
 * HaxMetrics AI - Main Application Controller
 * Manages UI interactions, file drag-and-drop, analytics pipeline, and AI JSON clipboard exports.
 */

import { HaxReader } from './parser/hax-reader.js';
import { AnalyticsService } from './analytics/analytics-service.js';
import { PromptBuilder } from './ai/prompt-builder.js';
import { PitchRenderer } from './visualizer/pitch-renderer.js';
import { RadarChart } from './visualizer/radar-chart.js';

class App {
    constructor() {
        this.pitchRenderer = null;
        this.radarChart = null;
        this.allMatches = [];
        this.currentMatch = null;
        this.currentMatchIndex = 0;

        this.init();
    }

    init() {
        // Setup DOM Event Listeners
        this.bindEvents();

        // Initialize Visualizers
        this.pitchRenderer = new PitchRenderer('pitchCanvas');
        this.radarChart = new RadarChart('radarCanvas');
    }

    bindEvents() {
        const fileInput = document.getElementById('fileInput');
        const dropzone = document.getElementById('dropzone');
        const btnSelectFile = document.getElementById('btnSelectFile');
        const btnCopyActiveMatch = document.getElementById('btnCopyActiveMatchJson');
        const btnCopyAllMatches = document.getElementById('btnCopyAllMatchesJson');
        const playerFilterSelect = document.getElementById('playerFilterSelect');
        const modalCloseBtn = document.getElementById('modalCloseBtn');
        const playerModal = document.getElementById('playerModal');

        // File Input Change
        fileInput?.addEventListener('change', (e) => {
            if (e.target.files && e.target.files.length > 0) {
                this.handleFile(e.target.files[0]);
            }
        });

        // Dropzone Select Button
        btnSelectFile?.addEventListener('click', (e) => {
            e.stopPropagation();
            fileInput?.click();
        });

        // Dropzone Area Click
        dropzone?.addEventListener('click', () => {
            fileInput?.click();
        });

        // Dropzone Drag & Drop
        if (dropzone) {
            ['dragenter', 'dragover'].forEach(eventName => {
                dropzone.addEventListener(eventName, (e) => {
                    e.preventDefault();
                    dropzone.classList.add('dragover');
                });
            });

            ['dragleave', 'drop'].forEach(eventName => {
                dropzone.addEventListener(eventName, (e) => {
                    e.preventDefault();
                    dropzone.classList.remove('dragover');
                });
            });

            dropzone.addEventListener('drop', (e) => {
                e.preventDefault();
                dropzone.classList.remove('dragover');
                const files = e.dataTransfer.files;
                if (files && files.length > 0) {
                    this.handleFile(files[0]);
                }
            });
        }

        // Pitch Mode Switchers
        const modeButtons = document.querySelectorAll('.mode-btn');
        modeButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                modeButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const mode = btn.dataset.mode;
                if (this.pitchRenderer) this.pitchRenderer.setMode(mode);
                this.updatePitchLegend(mode);
            });
        });

        // Player Filter for Heatmap
        playerFilterSelect?.addEventListener('change', (e) => {
            if (this.pitchRenderer) this.pitchRenderer.setPlayerFilter(e.target.value);
        });

        // Copy Single Active Match JSON Button
        btnCopyActiveMatch?.addEventListener('click', () => {
            this.copyActiveMatchJson();
        });

        // Copy All Matches JSON Button
        btnCopyAllMatches?.addEventListener('click', () => {
            this.copyAllMatchesJson();
        });

        // Modal Close
        modalCloseBtn?.addEventListener('click', () => {
            playerModal?.classList.remove('active');
        });

        playerModal?.addEventListener('click', (e) => {
            if (e.target === playerModal) {
                playerModal.classList.remove('active');
            }
        });
    }

    async handleFile(file) {
        const lowerName = file.name.toLowerCase();
        if (!lowerName.endsWith('.hbr2') && !lowerName.endsWith('.hb2') && !lowerName.endsWith('.hbr')) {
            this.showToast('⚠️ Lütfen geçerli bir .hbr2 / .hb2 Haxball replay dosyası seçin!');
            return;
        }

        // Show bottom-right loading toast immediately
        this.showToast('⏳ Replay analiz ediliyor, lütfen bekleyin...');

        // Allow browser to render toast immediately
        await new Promise(r => setTimeout(r, 60));

        try {
            const arrayBuffer = await file.arrayBuffer();
            const rawGames = await HaxReader.parse(arrayBuffer);

            if (!rawGames || rawGames.length === 0) {
                throw new Error('Dosyadan oynanmış geçerli bir maç verisi çıkarılamadı.');
            }

            // Process all matches in recording
            this.allMatches = rawGames.map((g, idx) => AnalyticsService.processGame(g, idx));
            this.currentMatchIndex = 0;

            // Render Match Switcher Bar
            this.renderMatchSwitcher();

            // Display first match
            this.displayMatch(this.allMatches[0]);
            this.showToast(`✅ ${this.allMatches.length} adet maç başarıyla analiz edildi!`);
        } catch (err) {
            console.error('File parse error:', err);
            this.showToast(`❌ Hata: ${err.message}`);
            alert('Replay okunurken hata oluştu: ' + err.message);
        }
    }

    renderMatchSwitcher() {
        const switcherContainer = document.getElementById('matchSwitcherContainer');
        const matchCountBadge = document.getElementById('matchCountBadge');
        const matchTabsList = document.getElementById('matchTabsList');
        const allMatchesCountLabel = document.getElementById('allMatchesCountLabel');

        if (allMatchesCountLabel) {
            allMatchesCountLabel.textContent = `${this.allMatches.length} Maç`;
        }

        if (!switcherContainer || !matchTabsList) return;

        if (this.allMatches.length <= 1) {
            switcherContainer.style.display = 'none';
            return;
        }

        switcherContainer.style.display = 'block';
        if (matchCountBadge) {
            matchCountBadge.textContent = `${this.allMatches.length} Maç Bulundu`;
        }

        let html = '';
        this.allMatches.forEach((m, idx) => {
            const isActive = idx === this.currentMatchIndex;
            html += `
                <button class="match-tab-btn ${isActive ? 'active' : ''}" data-index="${idx}">
                    ⚽ Maç ${idx + 1} (${m.scoreRed} - ${m.scoreBlue})
                </button>
            `;
        });

        matchTabsList.innerHTML = html;

        // Bind match tab clicks
        const tabButtons = matchTabsList.querySelectorAll('.match-tab-btn');
        tabButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.index, 10);
                this.currentMatchIndex = idx;
                tabButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                this.displayMatch(this.allMatches[idx]);
                this.showToast(`⚽ Maç ${idx + 1} yüklendi (${this.allMatches[idx].scoreRed} - ${this.allMatches[idx].scoreBlue})`);
            });
        });

        // Add smooth horizontal scrolling on mouse wheel
        if (!matchTabsList.dataset.wheelBound) {
            matchTabsList.dataset.wheelBound = 'true';
            matchTabsList.addEventListener('wheel', (e) => {
                if (e.deltaY !== 0) {
                    e.preventDefault();
                    matchTabsList.scrollLeft += e.deltaY;
                }
            }, { passive: false });
        }
    }

    displayMatch(match) {
        this.currentMatch = match;

        // Show Dashboard
        const dashboardView = document.getElementById('dashboardView');
        if (dashboardView) dashboardView.style.display = 'block';

        // 1. Update Scoreboard
        const scoreRedEl = document.getElementById('scoreRed');
        const scoreBlueEl = document.getElementById('scoreBlue');
        const stadiumTagEl = document.getElementById('stadiumTag');
        const durationTagEl = document.getElementById('durationTag');

        if (scoreRedEl) scoreRedEl.textContent = match.scoreRed;
        if (scoreBlueEl) scoreBlueEl.textContent = match.scoreBlue;
        if (stadiumTagEl) stadiumTagEl.textContent = match.stadium;
        if (durationTagEl) durationTagEl.textContent = `⏱️ ${match.durationFormatted}`;

        // 2. Update Player Filter Select Dropdown
        const filterSelect = document.getElementById('playerFilterSelect');
        if (filterSelect) {
            filterSelect.innerHTML = '<option value="ALL">Tüm Oyuncular</option>';
            (match.players || []).forEach(p => {
                const opt = document.createElement('option');
                opt.value = p.name;
                opt.textContent = `${p.name} (${p.team})`;
                filterSelect.appendChild(opt);
            });
            filterSelect.value = 'ALL';
        }

        // 3. Render Tactical Pitch with fresh match data & reset player filter
        if (this.pitchRenderer) {
            this.pitchRenderer.setPlayerFilter('ALL');
            this.pitchRenderer.setData(match);
            requestAnimationFrame(() => {
                this.pitchRenderer.resize();
            });
        }

        // 4. Render Team Comparison Stats
        this.renderTeamStats(match.teamSummary);

        // 5. Render Player Table
        this.renderPlayerTable(match.players);

        // 6. Render Match Timeline
        this.renderTimeline(match.timeline);

        // 7. Update Dynamic Pitch Legend for Active Mode
        const activeMode = this.pitchRenderer ? this.pitchRenderer.currentMode : 'shots';
        this.updatePitchLegend(activeMode);
    }

    updatePitchLegend(mode = 'shots') {
        const legendEl = document.getElementById('pitchLegend');
        if (!legendEl) return;

        if (mode === 'shots') {
            legendEl.innerHTML = `
                <div class="legend-group">
                    <div class="legend-badge">
                        <span class="legend-icon-goal">⚽</span>
                        <span class="legend-title">Gol:</span>
                        <span class="legend-desc">Golle sonuçlanan vuruş</span>
                    </div>
                    <div class="legend-badge">
                        <span class="legend-ring-ontarget"></span>
                        <span class="legend-title">İsabetli Şut:</span>
                        <span class="legend-desc">Kaleyi bulan / kurtarılan</span>
                    </div>
                    <div class="legend-badge">
                        <span class="legend-ring-offtarget"></span>
                        <span class="legend-title">İsabetsiz:</span>
                        <span class="legend-desc">Dışarı çıkan deneme</span>
                    </div>
                    <div class="legend-badge">
                        <span class="legend-size-indicator">
                            <span class="size-dot sm"></span>
                            <span class="size-dot md"></span>
                            <span class="size-dot lg"></span>
                        </span>
                        <span class="legend-title">Halka Büyüklüğü:</span>
                        <span class="legend-desc">xG Tehlike Derecesi (0.01 - 0.99)</span>
                    </div>
                </div>
                <div class="legend-hint">
                    <span>💡 Detaylı xG, açı ve mesafe analizi için şutların üzerine gelin.</span>
                </div>
            `;
        } else if (mode === 'passes') {
            legendEl.innerHTML = `
                <div class="legend-group">
                    <div class="legend-badge">
                        <span class="legend-line-progressive"></span>
                        <span class="legend-title">İlerletici Pas:</span>
                        <span class="legend-desc">Topu rakip kaleye dikine yaklaştıran kilit pas (+80px)</span>
                    </div>
                    <div class="legend-badge">
                        <span class="legend-line-team-red"></span>
                        <span class="legend-line-team-blue"></span>
                        <span class="legend-title">Başarılı Pas:</span>
                        <span class="legend-desc">Takım içi isabetli pas bağlantısı</span>
                    </div>
                    <div class="legend-badge">
                        <span class="legend-line-intercepted"></span>
                        <span class="legend-title">Pas Hatası / Araya Girme:</span>
                        <span class="legend-desc">Rakibin kestiği veya dışarı çıkan pas</span>
                    </div>
                </div>
                <div class="legend-hint">
                    <span>💡 Yukarıdaki menüden oyuncu seçerek yalnızca o oyuncunun pas ağını filtreleyebilirsiniz.</span>
                </div>
            `;
        } else if (mode === 'heatmap') {
            legendEl.innerHTML = `
                <div class="legend-group">
                    <div class="legend-badge">
                        <span class="legend-grad-red"></span>
                        <span class="legend-title">Kırmızı Takım:</span>
                        <span class="legend-desc">Topla temas ve aksiyon yoğunluğu</span>
                    </div>
                    <div class="legend-badge">
                        <span class="legend-grad-blue"></span>
                        <span class="legend-title">Mavi Takım:</span>
                        <span class="legend-desc">Topla temas ve aksiyon yoğunluğu</span>
                    </div>
                </div>
                <div class="legend-hint">
                    <span>💡 Yukarıdaki filtre menüsünden belirli bir oyuncuyu seçerek bireysel ısı haritasını görebilirsiniz.</span>
                </div>
            `;
        }
    }

    renderTeamStats(teams) {
        const container = document.getElementById('teamStatBars');
        if (!container) return;

        const metrics = [
            { label: 'Beklenen Gol (xG)', redVal: teams.Red.xg, blueVal: teams.Blue.xg, unit: '' },
            { label: 'Topla Oynama (Genel)', redVal: teams.Red.possession, blueVal: teams.Blue.possession, unit: '%' },
            { label: 'Efektif Topla Oynama', redVal: teams.Red.effectivePossession || teams.Red.possession, blueVal: teams.Blue.effectivePossession || teams.Blue.possession, unit: '%' },
            { label: 'Saha Hakimiyeti (Field Tilt)', redVal: teams.Red.fieldTilt, blueVal: teams.Blue.fieldTilt, unit: '%' },
            { label: 'Toplam Şut (İsabetli)', redVal: `${teams.Red.shots} (${teams.Red.shotsOnTarget})`, blueVal: `${teams.Blue.shots} (${teams.Blue.shotsOnTarget})`, redBar: teams.Red.shots, blueBar: teams.Blue.shots },
            { label: 'Pas İsabeti', redVal: teams.Red.passAccuracy, blueVal: teams.Blue.passAccuracy, unit: '%' },
            { label: 'İleri Pas & 3. Bölge Girişi', redVal: `${teams.Red.passesForward || 0} (${teams.Red.finalThirdEntries || 0})`, blueVal: `${teams.Blue.passesForward || 0} (${teams.Blue.finalThirdEntries || 0})`, redBar: (teams.Red.passesForward || 0) + (teams.Red.finalThirdEntries || 0), blueBar: (teams.Blue.passesForward || 0) + (teams.Blue.finalThirdEntries || 0) },
            { label: 'Düello Kazanma Oranı', redVal: teams.Red.duelWinRate || 50, blueVal: teams.Blue.duelWinRate || 50, unit: '%' },
            { label: 'Baskıdan Kurtulma (Pressure Relief)', redVal: teams.Red.pressureRelief || 100, blueVal: teams.Blue.pressureRelief || 100, unit: '%' },
            { label: 'Dönen Toplar (Rebounds)', redVal: teams.Red.rebounds || 0, blueVal: teams.Blue.rebounds || 0, unit: '' },
            { label: 'Hızlı Geçişler (Kontra Atak)', redVal: teams.Red.counterRuns || 0, blueVal: teams.Blue.counterRuns || 0, unit: '' },
            { label: 'Top Kapma & Pas Arası', redVal: (teams.Red.tackles || 0) + (teams.Red.interceptions || 0), blueVal: (teams.Blue.tackles || 0) + (teams.Blue.interceptions || 0), unit: '' },
            { label: 'Kaleci Kurtarışları & Süpürücü', redVal: `${teams.Red.saves} (${teams.Red.sweeperActions || 0})`, blueVal: `${teams.Blue.saves} (${teams.Blue.sweeperActions || 0})`, redBar: teams.Red.saves + (teams.Red.sweeperActions || 0), blueBar: teams.Blue.saves + (teams.Blue.sweeperActions || 0) }
        ];

        let html = '';
        metrics.forEach(m => {
            let rValNum = typeof m.redBar !== 'undefined' ? m.redBar : parseFloat(m.redVal) || 0;
            let bValNum = typeof m.blueBar !== 'undefined' ? m.blueBar : parseFloat(m.blueVal) || 0;
            const total = rValNum + bValNum || 1;
            const redPct = Math.round((rValNum / total) * 100);
            const bluePct = 100 - redPct;

            html += `
                <div class="stat-row">
                    <div class="stat-row-header">
                        <span class="val-red">${m.redVal}${m.unit || ''}</span>
                        <span class="stat-label">${m.label}</span>
                        <span class="val-blue">${m.blueVal}${m.unit || ''}</span>
                    </div>
                    <div class="stat-bar-track">
                        <div class="stat-fill-red" style="width: ${redPct}%;"></div>
                        <div class="stat-fill-blue" style="width: ${bluePct}%;"></div>
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;
    }

    renderPlayerTable(players) {
        const tbody = document.getElementById('playerTableBody');
        if (!tbody) return;

        let html = '';
        players.forEach(p => {
            let ratingClass = 'rating-average';
            if (p.rating >= 8.0) ratingClass = 'rating-excellent';
            else if (p.rating >= 7.0) ratingClass = 'rating-good';
            else if (p.rating < 5.5) ratingClass = 'rating-low';

            const duelsTotal = p.defStats?.duels || 0;
            const duelsWon = p.defStats?.duelWins || 0;
            const duelWinRate = duelsTotal > 0 ? Math.round((duelsWon / duelsTotal) * 100) : 0;

            html += `
                <tr style="cursor: pointer;" data-player="${p.name}">
                    <td>
                        <div class="player-name-cell">
                            <span class="player-team-indicator" style="background: ${p.team === 'Red' ? 'var(--team-red)' : 'var(--team-blue)'};"></span>
                            <span>${p.name}</span>
                            ${p.isMOTM ? '<span class="motm-badge">👑 MOTM</span>' : ''}
                        </div>
                    </td>
                    <td><span class="rating-badge ${ratingClass}">${p.rating}</span></td>
                    <td style="font-weight: 700; color: #fff;">${p.goals}</td>
                    <td style="font-weight: 700; color: #fff;">${p.assists}</td>
                    <td style="font-family: var(--font-mono); color: var(--text-secondary);">${p.shots} (${p.shotsOnTarget})</td>
                    <td style="font-family: var(--font-mono); color: var(--text-secondary);">${p.xg}</td>
                    <td style="font-family: var(--font-mono); color: var(--accent-cyan);">${p.passStats?.xa || 0}</td>
                    <td style="font-family: var(--font-mono);">${p.passStats?.completed || 0}/${p.passStats?.attempted || 0} (%${p.passStats?.accuracy || 0})</td>
                    <td style="color: var(--accent-emerald); font-weight: 600;">${p.passStats?.forward || 0}</td>
                    <td style="font-family: var(--font-mono); color: ${duelWinRate >= 50 ? 'var(--accent-emerald)' : 'var(--text-secondary)'}; font-weight: 600;">${duelsWon}/${duelsTotal} (%${duelWinRate})</td>
                    <td style="color: var(--accent-emerald); font-weight: 600;">${p.defStats?.tackles || 0}</td>
                    <td style="color: ${(p.defStats?.saves || 0) > 0 ? 'var(--accent-emerald)' : 'var(--text-muted)'}; font-weight: 700;">${p.defStats?.saves || 0}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;

        // Bind Row Clicks for Player Modal & Radar
        const rows = tbody.querySelectorAll('tr');
        rows.forEach(r => {
            r.addEventListener('click', () => {
                const playerName = r.dataset.player;
                const playerObj = players.find(p => p.name === playerName);
                if (playerObj) this.openPlayerModal(playerObj);
            });
        });
    }

    openPlayerModal(player) {
        const modal = document.getElementById('playerModal');
        if (!modal) return;

        document.getElementById('modalPlayerName').textContent = player.name;
        
        const teamBadge = document.getElementById('modalTeamBadge');
        if (teamBadge) {
            teamBadge.style.backgroundColor = player.team === 'Red' ? 'var(--team-red)' : 'var(--team-blue)';
        }

        const ratingBadge = document.getElementById('modalPlayerRating');
        ratingBadge.textContent = player.rating;
        ratingBadge.className = `rating-badge ${player.rating >= 8 ? 'rating-excellent' : (player.rating >= 7 ? 'rating-good' : 'rating-average')}`;

        const motmBadge = document.getElementById('modalMotmBadge');
        motmBadge.style.display = player.isMOTM ? 'inline-block' : 'none';

        // Strengths & Growth Chips
        const strengthsContainer = document.getElementById('modalStrengths');
        const growthContainer = document.getElementById('modalGrowth');

        strengthsContainer.innerHTML = (player.strengths || []).map(s => 
            `<span style="background: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3); font-size: 11px; padding: 4px 8px; border-radius: 4px;">✔ ${s}</span>`
        ).join('') || '<span style="color: var(--text-muted); font-size: 11px;">Belirgin avantaj saptanmadı</span>';

        growthContainer.innerHTML = (player.growthAreas || []).map(g => 
            `<span style="background: rgba(245, 158, 11, 0.15); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.3); font-size: 11px; padding: 4px 8px; border-radius: 4px;">⚠ ${g}</span>`
        ).join('') || '<span style="color: var(--text-muted); font-size: 11px;">Belirgin eksiklik saptanmadı</span>';

        // Comprehensive Detailed Stats Grid
        const statsGrid = document.getElementById('modalStatsGrid');
        if (statsGrid) {
            const duelsTotal = player.defStats?.duels || 0;
            const duelsWon = player.defStats?.duelWins || 0;
            const duelWinRate = duelsTotal > 0 ? Math.round((duelsWon / duelsTotal) * 100) : 0;

            const statCards = [
                { label: 'Gol / Asist', val: `${player.goals} / ${player.assists}`, color: '#ffffff', icon: '⚽' },
                { label: '2. / 3. Asist (Gol Zinciri)', val: `${player.passStats?.secondaryAssists || 0} / ${player.passStats?.tertiaryAssists || 0} (${player.passStats?.goalChainTouches || 0} temas)`, color: 'var(--accent-amber)', icon: '🔗' },
                { label: 'Şut (İsabetli) & xG', val: `${player.shots} (${player.shotsOnTarget}) - ${player.xg} xG`, color: '#ffffff', icon: '🎯' },
                { label: 'xA (Beklenen Asist)', val: `${player.passStats?.xa || 0}`, color: 'var(--accent-cyan)', icon: '👁️' },
                { label: 'Kilit Pas', val: `${player.passStats?.keyPasses || 0}`, color: 'var(--accent-amber)', icon: '🔑' },
                { label: 'Pas İsabeti', val: `${player.passStats?.completed || 0}/${player.passStats?.attempted || 0} (%${player.passStats?.accuracy || 0})`, color: '#ffffff', icon: '📐' },
                { label: 'İleri / Yan / Geri Pas', val: `${player.passStats?.forward || 0} / ${player.passStats?.lateral || 0} / ${player.passStats?.backward || 0}`, color: 'var(--accent-emerald)', icon: '➡️' },
                { label: 'İlerletici Pas & 3. Bölge Girişi', val: `${player.passStats?.progressive || 0} / ${player.passStats?.finalThirdEntries || 0}`, color: 'var(--accent-emerald)', icon: '🚀' },
                { label: 'İkili Mücadele (Düello)', val: `${duelsWon}/${duelsTotal} (%${duelWinRate})`, color: (duelWinRate >= 50 ? 'var(--accent-emerald)' : 'var(--text-secondary)'), icon: '⚔️' },
                { label: 'Top Kapma & Pas Arası', val: `${player.defStats?.tackles || 0} / ${player.defStats?.interceptions || 0}`, color: 'var(--accent-cyan)', icon: '🛡️' },
                { label: 'Baskıdan Kurtulma (Pressure Relief)', val: `%${player.defStats?.pressureRelief ?? 100}`, color: 'var(--accent-cyan)', icon: '🛡️' },
                { label: 'Dönen Top Kazanımı (Rebound)', val: `${player.defStats?.rebounds || 0}`, color: 'var(--accent-amber)', icon: '🔄' },
                { label: 'Hızlı Geçiş (Kontra Atak)', val: `${player.defStats?.counterRuns || 0}`, color: 'var(--accent-emerald)', icon: '⚡' },
                { label: 'Kurtarış & Önlenen xG', val: `${player.defStats?.saves || 0} (${player.defStats?.goalsPrevented || 0} xG)`, color: ((player.defStats?.saves || 0) > 0 ? 'var(--accent-emerald)' : 'var(--text-secondary)'), icon: '🧤' },
                { label: 'Süpürücü Hamle (Sweeper)', val: `${player.defStats?.sweeperActions || 0}`, color: ((player.defStats?.sweeperActions || 0) > 0 ? 'var(--accent-emerald)' : 'var(--text-secondary)'), icon: '🧹' },
                { label: 'Ceza Sahası Uzaklaştırma', val: `${player.defStats?.clearances || 0}`, color: 'var(--text-secondary)', icon: '🛡️' },
                { label: 'Tehlikeli Top Kaybı', val: `${player.defStats?.dangerousTurnovers || 0}`, color: ((player.defStats?.dangerousTurnovers || 0) > 0 ? 'var(--team-red)' : 'var(--text-muted)'), icon: '⚠️' }
            ];

            statsGrid.innerHTML = statCards.map(s => `
                <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid var(--border-color); border-radius: 8px; padding: 8px 12px; display: flex; flex-direction: column; gap: 2px;">
                    <div style="font-size: 11px; color: var(--text-muted); display: flex; align-items: center; gap: 6px;">
                        <span>${s.icon}</span> <span>${s.label}</span>
                    </div>
                    <div style="font-size: 13px; font-weight: 700; font-family: var(--font-mono); color: ${s.color};">
                        ${s.val}
                    </div>
                </div>
            `).join('');
        }

        // Draw Radar Chart
        modal.classList.add('active');
        setTimeout(() => {
            this.radarChart.draw(player);
        }, 80);
    }

    renderTimeline(timeline) {
        const stream = document.getElementById('timelineStream');
        if (!stream) return;

        if (!timeline || timeline.length === 0) {
            stream.innerHTML = '<p style="color: var(--text-muted); font-size: 12px;">Bu maçta kaydedilen kritik olay bulunamadı.</p>';
            return;
        }

        let html = '';
        timeline.forEach(item => {
            const isGoal = item.type === 'GOAL';
            const itemClass = isGoal ? (item.team === 'Red' ? 'goal-red' : 'goal-blue') : 'miss';
            const icon = isGoal ? '⚽' : '⚠️';

            html += `
                <div class="timeline-item ${itemClass}">
                    <span class="timeline-time">${item.timeStr}</span>
                    <span style="font-size: 14px;">${icon}</span>
                    <div class="timeline-content">
                        <strong>${item.player}</strong> (${item.team}) - ${item.description}
                        ${item.scoreRed !== undefined ? `<span style="float: right; font-family: var(--font-mono); font-weight: 700; color: #fff;">${item.scoreRed} - ${item.scoreBlue}</span>` : ''}
                    </div>
                </div>
            `;
        });

        stream.innerHTML = html;
    }

    async copyActiveMatchJson() {
        if (!this.currentMatch) {
            alert('Lütfen önce bir maç yükleyin!');
            return;
        }

        const jsonStr = PromptBuilder.buildMatchJsonString(this.currentMatch);
        await this.copyTextToClipboard(jsonStr, `📋 Seçili Maç (${this.currentMatch.matchLabel}) JSON Formatında Panoya Kopyalandı!`);
    }

    async copyAllMatchesJson() {
        if (!this.allMatches || this.allMatches.length === 0) {
            alert('Lütfen önce bir replay yükleyin!');
            return;
        }

        const jsonStr = PromptBuilder.buildAllMatchesJsonString(this.allMatches);
        await this.copyTextToClipboard(jsonStr, `🌐 Tüm Replay (${this.allMatches.length} Maç) JSON Formatında Panoya Kopyalandı!`);
    }

    async copyTextToClipboard(text, successMessage) {
        try {
            await navigator.clipboard.writeText(text);
            this.showToast(successMessage);
        } catch (err) {
            console.error('Clipboard copy failed, using fallback:', err);
            const textarea = document.createElement('textarea');
            textarea.value = text;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            this.showToast(successMessage);
        }
    }

    showToast(message) {
        const toast = document.getElementById('toast');
        const toastMessage = document.getElementById('toastMessage');
        if (toast && toastMessage) {
            toastMessage.textContent = message;
            toast.classList.add('show');
            setTimeout(() => {
                toast.classList.remove('show');
            }, 3500);
        }
    }
}

// Start Application on DOM Ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});
