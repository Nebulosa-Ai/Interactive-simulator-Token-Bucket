(function () {
    'use strict';
    const DEFAULT_CAPACITY = 10;
    const DEFAULT_REFILL_RATE = 2;
    const clients = {
        client_alpha: createClientState(DEFAULT_CAPACITY, DEFAULT_REFILL_RATE),
        client_beta: createClientState(DEFAULT_CAPACITY, DEFAULT_REFILL_RATE),
        mobile_app: createClientState(DEFAULT_CAPACITY, DEFAULT_REFILL_RATE),
    };

    let activeClientId = 'client_alpha';
    let autoTrafficInterval = null;
    let autoTrafficRps = 3;
    let burstTimeoutIds = [];
    let totalEventsLogged = 0;
    const HISTORY_SECONDS = 30;
    let telemetryHistory = initTelemetryHistory();

    function createClientState(capacity, refillRate) {
        return {
            capacity: capacity,
            refillRate: refillRate,
            tokens: capacity,
            lastRefillMs: performance.now(),
            totalRequests: 0,
            acceptedRequests: 0,
            rejectedRequests: 0,
        };
    }

    function initTelemetryHistory() {
        const nowSec = Math.floor(Date.now() / 1000);
        const arr = [];
        for (let i = HISTORY_SECONDS - 1; i >= 0; i--) {
            arr.push({
                second: nowSec - i,
                accepted: 0,
                rejected: 0,
                tokensSnapshot: DEFAULT_CAPACITY,
            });
        }
        return arr;
    }
    const el = {
        kpiTotal: document.getElementById('kpi-total'),
        kpiClientLabel: document.getElementById('kpi-client-label'),
        kpiAccepted: document.getElementById('kpi-accepted'),
        kpiAcceptedPct: document.getElementById('kpi-accepted-pct'),
        kpiRejected: document.getElementById('kpi-rejected'),
        kpiRejectedPct: document.getElementById('kpi-rejected-pct'),
        bucketStatusBadge: document.getElementById('bucket-status-badge'),
        kpiTokensInt: document.getElementById('kpi-tokens-int'),
        kpiTokensCap: document.getElementById('kpi-tokens-cap'),
        kpiRefillInfo: document.getElementById('kpi-refill-info'),

        capacityRange: document.getElementById('capacity-range'),
        capacityInput: document.getElementById('capacity-input'),
        refillRange: document.getElementById('refill-range'),
        refillInput: document.getElementById('refill-input'),

        exactTokensDisplay: document.getElementById('exact-tokens-display'),
        bucketLiquid: document.getElementById('bucket-liquid'),
        tokensGrid: document.getElementById('tokens-grid'),
        bucketEmptyOverlay: document.getElementById('bucket-empty-overlay'),
        nextTokenCountdown: document.getElementById('next-token-countdown'),
        fractionalPct: document.getElementById('fractional-pct'),
        fractionalBar: document.getElementById('fractional-bar'),

        btnSingleReq: document.getElementById('btn-single-req'),
        btnBurstReq: document.getElementById('btn-burst-req'),
        btnRefillBucket: document.getElementById('btn-refill-bucket'),
        btnResetAll: document.getElementById('btn-reset-all'),
        btnClearLogs: document.getElementById('btn-clear-logs'),

        toggleAutoTraffic: document.getElementById('toggle-auto-traffic'),
        toggleKnob: document.getElementById('toggle-knob'),

        httpStatusPill: document.getElementById('http-status-pill'),
        httpInspectorCode: document.getElementById('http-inspector-code'),
        eventLogList: document.getElementById('event-log-list'),
        logCounter: document.getElementById('log-counter'),

        chartContainer: document.getElementById('chart-container'),
        metricsCanvas: document.getElementById('metrics-canvas'),

        toast: document.getElementById('toast'),
        toastMsg: document.getElementById('toast-msg'),
    };

    function refillClientTokens(client, nowMs) {
        const elapsedSeconds = Math.max(0, (nowMs - client.lastRefillMs) / 1000);
        if (elapsedSeconds > 0) {
            const addedTokens = elapsedSeconds * client.refillRate;
            client.tokens = Math.min(client.capacity, client.tokens + addedTokens);
            client.lastRefillMs = nowMs;
        }
    }

    function processIncomingRequest(clientId = activeClientId) {
        const nowMs = performance.now();
        const client = clients[clientId];
        refillClientTokens(client, nowMs);

        client.totalRequests += 1;
        const currentSec = Math.floor(Date.now() / 1000);
        syncTelemetryBucket(currentSec, client.tokens);
        const currentPoint = telemetryHistory[telemetryHistory.length - 1];

        let allowed = false;
        let retryAfterSec = 0;

        if (client.tokens >= 1) {
            client.tokens -= 1;
            client.acceptedRequests += 1;
            allowed = true;
            if (clientId === activeClientId) {
                currentPoint.accepted += 1;
            }
        } else {
            client.rejectedRequests += 1;
            allowed = false;
            retryAfterSec = Math.max(0.05, (1 - client.tokens) / client.refillRate);
            if (clientId === activeClientId) {
                currentPoint.rejected += 1;
            }
        }

        if (clientId === activeClientId) {
            currentPoint.tokensSnapshot = client.tokens;
            updateHttpInspector(clientId, client, allowed, retryAfterSec);
            appendEventLog(clientId, client, allowed, retryAfterSec);
            renderUI();
        }
    }

    function syncTelemetryBucket(currentSec, currentTokens) {
        const lastEntry = telemetryHistory[telemetryHistory.length - 1];
        if (!lastEntry) return;

        if (currentSec > lastEntry.second) {
            const diff = Math.min(HISTORY_SECONDS, currentSec - lastEntry.second);
            for (let i = 1; i <= diff; i++) {
                telemetryHistory.push({
                    second: lastEntry.second + i,
                    accepted: 0,
                    rejected: 0,
                    tokensSnapshot: currentTokens,
                });
            }
            while (telemetryHistory.length > HISTORY_SECONDS) {
                telemetryHistory.shift();
            }
        } else {
            lastEntry.tokensSnapshot = currentTokens;
        }
    }

    let lastRenderedIntTokens = -1;

    function renderUI() {
        const client = clients[activeClientId];
        const wholeTokens = Math.floor(client.tokens);
        const fillPct = Math.min(100, Math.max(0, (client.tokens / client.capacity) * 100));

        el.kpiClientLabel.textContent = activeClientId;
        el.kpiTotal.textContent = client.totalRequests;
        el.kpiAccepted.textContent = client.acceptedRequests;
        el.kpiRejected.textContent = client.rejectedRequests;

        const accPct = client.totalRequests > 0 ? ((client.acceptedRequests / client.totalRequests) * 100).toFixed(1) : '0.0';
        const rejPct = client.totalRequests > 0 ? ((client.rejectedRequests / client.totalRequests) * 100).toFixed(1) : '0.0';
        el.kpiAcceptedPct.textContent = `${accPct}%`;
        el.kpiRejectedPct.textContent = `${rejPct}%`;

        el.kpiTokensInt.textContent = wholeTokens;
        el.kpiTokensCap.textContent = `/ ${client.capacity} tokens`;
        el.kpiRefillInfo.textContent = `+${client.refillRate.toFixed(1)} tok/s`;

        if (wholeTokens >= 1) {
            el.bucketStatusBadge.textContent = 'DISPONIBLE';
            el.bucketStatusBadge.className = 'px-2 py-0.5 text-[10px] font-mono font-bold rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
            el.bucketEmptyOverlay.classList.add('hidden');
        } else {
            el.bucketStatusBadge.textContent = 'LIMITADO (429)';
            el.bucketStatusBadge.className = 'px-2 py-0.5 text-[10px] font-mono font-bold rounded-md bg-rose-500/15 text-rose-400 border border-rose-500/30';
            el.bucketEmptyOverlay.classList.remove('hidden');
            const secsToNext = Math.max(0, (1 - client.tokens) / client.refillRate);
            el.nextTokenCountdown.textContent = `Próximo token en ${secsToNext.toFixed(2)}s`;
        }

        el.exactTokensDisplay.textContent = `${client.tokens.toFixed(2)} / ${client.capacity}`;
        el.bucketLiquid.style.height = `${fillPct}%`;

        const fractional = client.tokens >= client.capacity ? 1 : (client.tokens - wholeTokens);
        const fracPercent = Math.round(fractional * 100);
        el.fractionalPct.textContent = client.tokens >= client.capacity ? 'LLENA' : `${fracPercent}%`;
        el.fractionalBar.style.width = `${fracPercent}%`;

        if (wholeTokens !== lastRenderedIntTokens) {
            lastRenderedIntTokens = wholeTokens;
            renderTokenPills(wholeTokens, client.capacity);
        }
    }

    function renderTokenPills(count, capacity) {
        const fragment = document.createDocumentFragment();
        const compact = capacity > 24;
        const pillClass = compact
            ? 'token-pill w-5 h-5 rounded-md bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 font-mono text-[10px] font-extrabold flex items-center justify-center shadow-sm shadow-cyan-500/30'
            : 'token-pill w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 font-mono text-xs font-extrabold flex items-center justify-center shadow-md shadow-cyan-500/30';

        for (let i = 0; i < count; i++) {
            const pill = document.createElement('div');
            pill.className = pillClass;
            pill.textContent = 'T';
            pill.title = `Token #${i + 1}`;
            fragment.appendChild(pill);
        }
        el.tokensGrid.innerHTML = '';
        el.tokensGrid.appendChild(fragment);
    }

    function updateHttpInspector(clientId, client, allowed, retryAfterSec) {
        const remaining = Math.floor(client.tokens);
        const missingTokens = Math.max(0, client.capacity - client.tokens);
        const resetSeconds = Math.ceil(missingTokens / client.refillRate);

        if (allowed) {
            el.httpStatusPill.textContent = '200 OK';
            el.httpStatusPill.className = 'px-2.5 py-0.5 rounded-md text-xs font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';

            el.httpInspectorCode.textContent =
                `HTTP/1.1 200 OK
                        X-Client-ID: ${clientId}
                        X-RateLimit-Limit: ${client.capacity}
                        X-RateLimit-Remaining: ${remaining}
                        X-RateLimit-Reset: ${resetSeconds}s
                        Content-Type: application/json

                        {
                        "status": "success",
                        "data": { "resource_id": "srv_98a2f", "region": "sa-east-1" },
                        "rate_limit": {
                            "tokens_remaining": ${client.tokens.toFixed(2)},
                            "refill_rate_per_sec": ${client.refillRate}
                        }
                        }`;
        } else {
            const retryHeader = Math.max(1, Math.ceil(retryAfterSec));
            el.httpStatusPill.textContent = '429 TOO MANY REQUESTS';
            el.httpStatusPill.className = 'px-2.5 py-0.5 rounded-md text-xs font-mono font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30';

            el.httpInspectorCode.textContent =
                `HTTP/1.1 429 Too Many Requests
                        X-Client-ID: ${clientId}
                        X-RateLimit-Limit: ${client.capacity}
                        X-RateLimit-Remaining: 0
                        X-RateLimit-Reset: ${resetSeconds}s
                        Retry-After: ${retryHeader}
                        Content-Type: application/json

                        {
                        "error": "rate_limit_exceeded",
                        "message": "Cuota agotada. Intenta nuevamente en ${retryAfterSec.toFixed(2)}s.",
                        "retry_after_seconds": ${retryAfterSec.toFixed(2)}
                        }`;
        }
    }

    function appendEventLog(clientId, client, allowed, retryAfterSec) {
        totalEventsLogged += 1;
        el.logCounter.textContent = `${totalEventsLogged} eventos`;

        const now = new Date();
        const timeStr = now.toTimeString().split(' ')[0] + '.' + String(now.getMilliseconds()).padStart(3, '0');

        const row = document.createElement('div');
        row.className = 'flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg ' +
            (allowed ? 'bg-emerald-950/25 border border-emerald-500/15' : 'bg-rose-950/30 border border-rose-500/25');

        if (allowed) {
            row.innerHTML = `
                        <div class="flex items-center gap-2">
                        <span class="text-slate-500">[${timeStr}]</span>
                        <span class="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 text-[11px]">${clientId}</span>
                        <span class="text-slate-300">GET /api/v1/resource</span>
                        <span class="font-bold text-emerald-400">→ 200 OK</span>
                        </div>
                        <span class="text-slate-400 text-[11px]">tokens: <strong class="text-emerald-300">${client.tokens.toFixed(2)}</strong>/${client.capacity}</span>
                    `;
        } else {
            row.innerHTML = `
                        <div class="flex items-center gap-2">
                        <span class="text-slate-500">[${timeStr}]</span>
                        <span class="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 text-[11px]">${clientId}</span>
                        <span class="text-slate-300">GET /api/v1/resource</span>
                        <span class="font-bold text-rose-400">→ 429 TOO MANY REQUESTS</span>
                        </div>
                        <span class="text-rose-300 text-[11px]">Retry-After: <strong>${retryAfterSec.toFixed(2)}s</strong></span>
                    `;
        }

        if (totalEventsLogged === 1) {
            el.eventLogList.innerHTML = '';
        }

        el.eventLogList.prepend(row);

        while (el.eventLogList.children.length > 80) {
            el.eventLogList.removeChild(el.eventLogList.lastChild);
        }
    }

    function drawTelemetryChart() {
        const canvas = el.metricsCanvas;
        const container = el.chartContainer;
        const dpr = window.devicePixelRatio || 1;
        const rect = container.getBoundingClientRect();

        if (rect.width === 0 || rect.height === 0) return;

        if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
            canvas.width = Math.floor(rect.width * dpr);
            canvas.height = Math.floor(rect.height * dpr);
        }

        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.scale(dpr, dpr);

        const width = rect.width;
        const height = rect.height;
        const padLeft = 34;
        const padRight = 16;
        const padTop = 18;
        const padBottom = 24;
        const plotW = width - padLeft - padRight;
        const plotH = height - padTop - padBottom;

        ctx.clearRect(0, 0, width, height);

        const client = clients[activeClientId];
        let maxReq = 8;
        for (const pt of telemetryHistory) {
            const totalSec = pt.accepted + pt.rejected;
            if (totalSec > maxReq) maxReq = totalSec;
        }
        const yMax = Math.max(maxReq, client.capacity);

        ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
        ctx.lineWidth = 1;
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'right';

        const gridSteps = 4;
        for (let i = 0; i <= gridSteps; i++) {
            const y = padTop + (plotH / gridSteps) * i;
            const val = Math.round(yMax - (yMax / gridSteps) * i);
            ctx.beginPath();
            ctx.moveTo(padLeft, y);
            ctx.lineTo(width - padRight, y);
            ctx.stroke();
            ctx.fillText(String(val), padLeft - 6, y + 3);
        }

        const count = telemetryHistory.length;
        const stepX = plotW / count;
        const barWidth = Math.max(4, stepX * 0.58);

        telemetryHistory.forEach((pt, idx) => {
            const x = padLeft + idx * stepX + (stepX - barWidth) / 2;
            const accH = (pt.accepted / yMax) * plotH;
            const rejH = (pt.rejected / yMax) * plotH;

            if (accH > 0) {
                ctx.fillStyle = 'rgba(16, 185, 129, 0.85)';
                ctx.fillRect(x, padTop + plotH - accH, barWidth, accH);
            }
            if (rejH > 0) {
                ctx.fillStyle = 'rgba(244, 63, 94, 0.88)';
                ctx.fillRect(x, padTop + plotH - accH - rejH, barWidth, rejH);
            }
        });

        ctx.beginPath();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        telemetryHistory.forEach((pt, idx) => {
            const x = padLeft + idx * stepX + stepX / 2;
            const clampedTokens = Math.min(yMax, pt.tokensSnapshot);
            const y = padTop + plotH - (clampedTokens / yMax) * plotH;
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'center';
        ctx.fillText('-30s', padLeft + 10, height - 6);
        ctx.fillText('-15s', padLeft + plotW / 2, height - 6);
        ctx.fillText('Ahora', width - padRight - 12, height - 6);

        ctx.restore();
    }

    function animationLoop() {
        const nowMs = performance.now();
        const client = clients[activeClientId];
        refillClientTokens(client, nowMs);

        const currentSec = Math.floor(Date.now() / 1000);
        syncTelemetryBucket(currentSec, client.tokens);

        renderUI();
        drawTelemetryChart();
        requestAnimationFrame(animationLoop);
    }

    function syncConfigControls() {
        const client = clients[activeClientId];
        el.capacityRange.value = client.capacity;
        el.capacityInput.value = client.capacity;
        el.refillRange.value = client.refillRate;
        el.refillInput.value = client.refillRate;
        lastRenderedIntTokens = -1;
    }

    function updateCapacity(val) {
        const parsed = Math.max(1, Math.min(50, Math.round(Number(val) || 1)));
        const client = clients[activeClientId];
        client.capacity = parsed;
        if (client.tokens > parsed) {
            client.tokens = parsed;
        }
        el.capacityRange.value = parsed;
        el.capacityInput.value = parsed;
        lastRenderedIntTokens = -1;
        renderUI();
    }

    function updateRefillRate(val) {
        const parsed = Math.max(0.5, Math.min(15, Number(val) || 0.5));
        const client = clients[activeClientId];
        client.refillRate = parsed;
        el.refillRange.value = parsed;
        el.refillInput.value = parsed;
        renderUI();
    }

    el.capacityRange.addEventListener('input', (e) => updateCapacity(e.target.value));
    el.capacityInput.addEventListener('change', (e) => updateCapacity(e.target.value));
    el.refillRange.addEventListener('input', (e) => updateRefillRate(e.target.value));
    el.refillInput.addEventListener('change', (e) => updateRefillRate(e.target.value));

    document.querySelectorAll('.client-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.client-btn').forEach((b) => {
                b.className = 'client-btn px-2.5 py-2 rounded-xl text-xs font-mono font-medium border border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200 transition text-center truncate';
            });
            btn.className = 'client-btn active px-2.5 py-2 rounded-xl text-xs font-mono font-semibold border border-cyan-500 bg-cyan-500/15 text-cyan-300 transition text-center truncate';

            activeClientId = btn.dataset.client;
            refillClientTokens(clients[activeClientId], performance.now());
            telemetryHistory = initTelemetryHistory();
            syncConfigControls();
            renderUI();
            showToast(`Cambiado a cliente: ${activeClientId}`);
        });
    });

    el.btnSingleReq.addEventListener('click', () => {
        processIncomingRequest(activeClientId);
    });

    el.btnBurstReq.addEventListener('click', () => {
        burstTimeoutIds.forEach((id) => clearTimeout(id));
        burstTimeoutIds = [];

        const burstCount = 15;
        const spacingMs = 40;
        const targetClient = activeClientId;

        for (let i = 0; i < burstCount; i++) {
            const tid = setTimeout(() => {
                processIncomingRequest(targetClient);
            }, i * spacingMs);
            burstTimeoutIds.push(tid);
        }
        showToast(`Ráfaga de ${burstCount} peticiones lanzada contra ${targetClient}`);
    });

    el.btnRefillBucket.addEventListener('click', () => {
        const client = clients[activeClientId];
        client.tokens = client.capacity;
        client.lastRefillMs = performance.now();
        lastRenderedIntTokens = -1;
        renderUI();
        showToast(`Cubeta de ${activeClientId} rellenada (${client.capacity} tokens)`);
    });

    function startAutoTraffic() {
        stopAutoTraffic();
        const intervalMs = Math.round(1000 / autoTrafficRps);
        autoTrafficInterval = setInterval(() => {
            processIncomingRequest(activeClientId);
        }, intervalMs);
    }

    function stopAutoTraffic() {
        if (autoTrafficInterval) {
            clearInterval(autoTrafficInterval);
            autoTrafficInterval = null;
        }
    }

    el.toggleAutoTraffic.addEventListener('click', () => {
        const isChecked = el.toggleAutoTraffic.getAttribute('aria-checked') === 'true';
        const nextState = !isChecked;
        el.toggleAutoTraffic.setAttribute('aria-checked', String(nextState));

        if (nextState) {
            el.toggleAutoTraffic.classList.remove('bg-slate-700');
            el.toggleAutoTraffic.classList.add('bg-cyan-500');
            el.toggleKnob.classList.remove('translate-x-0');
            el.toggleKnob.classList.add('translate-x-5');
            startAutoTraffic();
            showToast(`Tráfico constante activo (${autoTrafficRps} req/s)`);
        } else {
            el.toggleAutoTraffic.classList.add('bg-slate-700');
            el.toggleAutoTraffic.classList.remove('bg-cyan-500');
            el.toggleKnob.classList.add('translate-x-0');
            el.toggleKnob.classList.remove('translate-x-5');
            stopAutoTraffic();
            showToast('Tráfico constante detenido');
        }
    });

    document.querySelectorAll('.rps-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.rps-btn').forEach((b) => {
                b.className = 'rps-btn py-1.5 rounded-lg text-xs font-mono font-medium bg-slate-900 border border-slate-700 text-slate-400 hover:text-white transition';
            });
            btn.className = 'rps-btn active py-1.5 rounded-lg text-xs font-mono font-semibold bg-cyan-500/20 border border-cyan-500 text-cyan-300 transition';

            autoTrafficRps = Number(btn.dataset.rps);
            if (autoTrafficInterval) {
                startAutoTraffic();
                showToast(`Frecuencia actualizada a ${autoTrafficRps} req/s`);
            }
        });
    });

    el.btnClearLogs.addEventListener('click', () => {
        totalEventsLogged = 0;
        el.logCounter.textContent = '0 eventos';
        el.eventLogList.innerHTML = '<div class="text-slate-500 italic">-- Consola limpiada --</div>';
    });

    el.btnResetAll.addEventListener('click', () => {
        burstTimeoutIds.forEach((id) => clearTimeout(id));
        burstTimeoutIds = [];

        Object.keys(clients).forEach((key) => {
            clients[key] = createClientState(DEFAULT_CAPACITY, DEFAULT_REFILL_RATE);
        });

        telemetryHistory = initTelemetryHistory();
        totalEventsLogged = 0;
        el.logCounter.textContent = '0 eventos';
        el.eventLogList.innerHTML = '<div class="text-slate-500 italic">-- Simulador reiniciado --</div>';
        el.httpStatusPill.textContent = 'ESPERANDO TRÁFICO';
        el.httpStatusPill.className = 'px-2.5 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700';

        syncConfigControls();
        renderUI();
        showToast('Métricas y cubetas reiniciadas');
    });

    let toastTimer = null;
    function showToast(message) {
        el.toastMsg.textContent = message;
        el.toast.classList.remove('opacity-0', 'translate-y-2');
        el.toast.classList.add('opacity-100', 'translate-y-0');

        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            el.toast.classList.add('opacity-0', 'translate-y-2');
            el.toast.classList.remove('opacity-100', 'translate-y-0');
        }, 2400);
    }

    window.addEventListener('resize', drawTelemetryChart);
    window.onload = function () {
        syncConfigControls();
        renderUI();
        requestAnimationFrame(animationLoop);
    };
})();
