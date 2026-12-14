// ─────────────────────────────────────────────────────────────────────────────
// Transporte · torre de control y plan contra real (OPP 360, fase C del plan 09).
//
// torre(idDiv, unidades, recorridos, rastro): las unidades con su última posición de Ruta Segura,
//   coloreadas por su estado, con la cola de los últimos 30 minutos y los puntos de inicio/fin
//   de los recorridos del día. Al refrescar NO se mueve el encuadre que dejó el usuario.
// planReal(idDiv, rec, gps, paradas, marcas): los puntos plan con su radio (geocerca), la línea
//   plan inicio → fin y el rastro GPS partido en antes (vacío), durante (productivo) y después.
// Capas: calles (OpenStreetMap) y satélite (Esri), como en Ruta Segura y Lotes.
// Los colores se leen del tema al dibujar (marca blanca).
// ─────────────────────────────────────────────────────────────────────────────
window.trnTorre = (function () {
    const mapas = {};
    const color = (token, respaldo) => (window.tema && tema.color) ? tema.color(token, respaldo) : respaldo;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const hora = f => { if (!f) return ''; const d = new Date(f); return isNaN(d) ? '' : d.toTimeString().substring(0, 5); };

    function colorEstado(e) {
        switch (e) {
            case 'EN_RUTA': return color('ok-600', '#16a34a');
            case 'EN_VACIO': return color('warn-500', '#f59e0b');
            case 'EN_PARADA': return color('primary-500', '#3b82f6');
            case 'DETENIDA': return color('warn-700', '#b45309');
            case 'SIN_SENAL':
            case 'SIN_ASIGNACION':
            case 'RETRASADA': return color('crit-600', '#dc2626');
            default: return color('gray-500', '#6b7280');
        }
    }
    const textoEstado = e => ({
        EN_RUTA: 'En ruta', EN_VACIO: 'En vacío', EN_PARADA: 'En parada', DETENIDA: 'Detenida', SIN_SENAL: 'Sin señal',
        SIN_ASIGNACION: 'Sin asignación', RETRASADA: 'Retrasada', EN_ESPERA: 'En espera', TERMINO: 'Terminó', SIN_DATOS: 'Sin datos'
    }[e] || e || '');

    function capas() {
        return {
            'Calles': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }),
            'Satélite': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles &copy; Esri' })
        };
    }

    function crear(idDiv) {
        const div = document.getElementById(idDiv);
        if (!div || typeof L === 'undefined') return null;
        let m = mapas[idDiv];
        if (m && m.mapa.getContainer() !== div) { destruir(idDiv); m = null; }
        if (!m) {
            const c = capas();
            const mapa = L.map(div, { layers: [c['Calles']], zoomControl: true });
            L.control.layers(c, null, { position: 'topright' }).addTo(mapa);
            m = mapas[idDiv] = { mapa, capa: L.layerGroup().addTo(mapa), encuadrado: false };
        }
        return m;
    }

    function encuadrar(m, limites, forzar) {
        if (m.encuadrado && !forzar) return;
        if (limites.length) m.mapa.fitBounds(limites, { padding: [30, 30], maxZoom: 15 });
        else m.mapa.setView([10.15, -68.9], 8);    // sin posiciones todavía: región central
        m.encuadrado = limites.length > 0;
    }

    /** @returns número de unidades con posición */
    function torre(idDiv, unidades, recorridos, rastro) {
        const m = crear(idDiv);
        if (!m) return 0;
        m.capa.clearLayers();
        const limites = [];

        // puntos de inicio y fin de los recorridos del día (los que tienen coordenada)
        const vistos = {};
        (recorridos || []).forEach(r => {
            [[r.latInicio, r.lonInicio, r.puntoInicio], [r.latFin, r.lonFin, r.puntoFin]].forEach(([la, lo, nom]) => {
                if (la == null || lo == null) return;
                const k = la + ',' + lo;
                if (vistos[k]) return;
                vistos[k] = 1;
                L.circleMarker([la, lo], { radius: 5, color: color('primary-600', '#2563eb'), weight: 2, fillColor: '#ffffff', fillOpacity: 0.9 })
                    .bindTooltip(esc(nom)).addTo(m.capa);
                limites.push([la, lo]);
            });
        });

        // cola de los últimos 30 minutos
        const colas = {};
        (rastro || []).forEach(p => { (colas[p.idVehiculo] = colas[p.idVehiculo] || []).push([p.lat, p.lon]); });

        let conPos = 0;
        (unidades || []).forEach(u => {
            if (u.lat == null || u.lon == null) return;
            conPos++;
            const c = colorEstado(u.estado);
            if (colas[u.idVehiculo] && colas[u.idVehiculo].length > 1)
                L.polyline(colas[u.idVehiculo], { color: c, weight: 3, opacity: 0.6 }).addTo(m.capa);
            const icono = L.divIcon({
                className: '',
                html: `<div style="background:${c};color:#fff;border:2px solid #fff;border-radius:9999px;padding:1px 7px;font:600 11px/16px system-ui;box-shadow:0 1px 3px rgba(0,0,0,.4);white-space:nowrap">${esc(u.codUnidad || u.idVehiculo)}</div>`,
                iconSize: null, iconAnchor: [14, 9]
            });
            L.marker([u.lat, u.lon], { icon: icono, title: textoEstado(u.estado) })
                .bindPopup(`<b>Unidad ${esc(u.codUnidad || u.idVehiculo)}</b> · ${esc(u.placa || '')}<br>${esc(textoEstado(u.estado))}`
                    + (u.rutaActual ? `<br>Recorrido: ${esc(u.rutaActual)}` : '')
                    + (u.chofer ? `<br>${esc(u.chofer)}` : '')
                    + `<br>Última señal ${hora(u.ultimaSenal)}` + (u.velocidadKmh != null ? ` · ${u.velocidadKmh} km/h` : '')
                    + (u.parada ? `<br>Parada: ${esc(u.parada)}` : ''))
                .addTo(m.capa);
            limites.push([u.lat, u.lon]);
        });

        encuadrar(m, limites, false);
        setTimeout(() => m.mapa.invalidateSize(), 150);
        return conPos;
    }

    function enfocar(idDiv, lat, lon) {
        const m = mapas[idDiv];
        if (m && lat != null && lon != null) m.mapa.setView([lat, lon], 15);
    }

    /** @returns true si hay algo que mostrar */
    function planReal(idDiv, rec, gps, paradas, marcas) {
        destruir(idDiv);
        const m = crear(idDiv);
        if (!m || !rec) return false;
        const limites = [];
        const cPlan = color('primary-600', '#2563eb'), cIni = color('ok-600', '#16a34a'), cFin = color('crit-600', '#dc2626');

        // puntos plan con su radio (la geocerca) y la línea plan inicio → fin
        const pi = rec.latPuntoInicio != null ? [rec.latPuntoInicio, rec.lonPuntoInicio] : null;
        const pf = rec.latPuntoFin != null ? [rec.latPuntoFin, rec.lonPuntoFin] : null;
        if (pi) {
            L.circle(pi, { radius: rec.radioInicioM || 300, color: cIni, weight: 1, fillOpacity: 0.08 }).addTo(m.capa);
            L.circleMarker(pi, { radius: 7, color: cIni, weight: 3, fillColor: '#ffffff', fillOpacity: 1 }).bindTooltip('<b>Inicio plan</b><br>' + esc(rec.puntoInicio)).addTo(m.capa);
            limites.push(pi);
        }
        if (pf) {
            L.circle(pf, { radius: rec.radioFinM || 300, color: cFin, weight: 1, fillOpacity: 0.08 }).addTo(m.capa);
            L.circleMarker(pf, { radius: 7, color: cFin, weight: 3, fillColor: '#ffffff', fillOpacity: 1 }).bindTooltip('<b>Fin plan</b><br>' + esc(rec.puntoFin)).addTo(m.capa);
            limites.push(pf);
        }
        if (pi && pf) L.polyline([pi, pf], { color: cPlan, weight: 2, opacity: 0.7, dashArray: '6 6' }).bindTooltip('Plan (línea recta)').addTo(m.capa);

        // rastro GPS por fase: antes (vacío de posicionamiento), durante (productivo), después (regreso)
        const fases = { ANTES: [], DURANTE: [], DESPUES: [] };
        let ant = null;
        (gps || []).forEach(p => {
            const f = fases[p.fase] ? p.fase : 'DURANTE';
            // cada fase arranca donde terminó la anterior, para que la línea no tenga huecos
            if (ant && ant.fase !== f) fases[f].push([ant.lat, ant.lon]);
            fases[f].push([p.lat, p.lon]);
            limites.push([p.lat, p.lon]);
            ant = { fase: f, lat: p.lat, lon: p.lon };
        });
        const estilo = {
            ANTES: { color: color('warn-500', '#f59e0b'), weight: 4, opacity: 0.85, dashArray: '2 6' },
            DURANTE: { color: color('ok-600', '#16a34a'), weight: 5, opacity: 0.9 },
            DESPUES: { color: color('gray-500', '#6b7280'), weight: 4, opacity: 0.85, dashArray: '2 6' }
        };
        const nombre = { ANTES: 'Antes del inicio (vacío)', DURANTE: 'Recorrido (productivo)', DESPUES: 'Después del fin (vacío)' };
        Object.keys(fases).forEach(f => { if (fases[f].length > 1) L.polyline(fases[f], estilo[f]).bindTooltip(nombre[f]).addTo(m.capa); });

        // dónde marcó el inicio y el fin reales
        if (rec.latIni != null) L.circleMarker([rec.latIni, rec.lonIni], { radius: 6, color: '#ffffff', weight: 2, fillColor: cIni, fillOpacity: 1 }).bindTooltip('Inicio real ' + hora(rec.inicioReal)).addTo(m.capa);
        if (rec.latFin != null) L.circleMarker([rec.latFin, rec.lonFin], { radius: 6, color: '#ffffff', weight: 2, fillColor: cFin, fillOpacity: 1 }).bindTooltip('Fin real ' + hora(rec.finReal)).addTo(m.capa);

        (paradas || []).forEach(e => {
            if (e.lat == null || e.lon == null || (e.tipo !== 4 && e.tipo !== 8 && e.tipo !== 12)) return;
            const c = e.tipo === 4 ? color('primary-500', '#3b82f6') : color('crit-600', '#dc2626');
            L.circleMarker([e.lat, e.lon], { radius: 6, color: '#ffffff', weight: 2, fillColor: c, fillOpacity: 1 })
                .bindTooltip(`<b>${esc(e.nombre)}</b>${e.motivo ? ' · ' + esc(e.motivo) : ''}<br>${hora(e.fecha)}${e.creadaPorGps ? ' · la detectó el GPS' : ''}`).addTo(m.capa);
            limites.push([e.lat, e.lon]);
        });
        (marcas || []).forEach(e => {
            if (e.lat == null || e.lon == null) return;
            L.circleMarker([e.lat, e.lon], { radius: 4, color: color('gray-800', '#1f2937'), weight: 1, fillColor: '#ffffff', fillOpacity: 1 })
                .bindTooltip(`App: ${esc(e.evento)} (${esc(e.fuente)}) ${hora(e.fecha)}`).addTo(m.capa);
        });

        encuadrar(m, limites, true);
        setTimeout(() => { m.mapa.invalidateSize(); encuadrar(m, limites, true); }, 200);
        return limites.length > 0;
    }

    function destruir(idDiv) {
        if (idDiv) { if (mapas[idDiv]) { mapas[idDiv].mapa.remove(); delete mapas[idDiv]; } return; }
        Object.keys(mapas).forEach(k => { mapas[k].mapa.remove(); delete mapas[k]; });
    }

    return { torre, enfocar, planReal, destruir };
})();
