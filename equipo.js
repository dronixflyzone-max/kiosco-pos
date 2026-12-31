// Pantalla de los puestos "Caja online" (atiende pedidos) y "Monitoreo" (solo mira).
// No guarda productos ni ventas: todo lo que muestra lo sube la Caja 1 o entra por la tienda.
(() => {
    const $ = id => document.getElementById(id);
    const el = (tag, clase, ...hijos) => { const e = document.createElement(tag); if (clase) e.className = clase; e.append(...hijos.flat().filter(h => h !== null && h !== undefined && h !== false)); return e; };
    const boton = (texto, alTocar, clase = '') => { const b = el('button', clase, texto); b.type = 'button'; b.onclick = alTocar; return b; };
    const plata = n => '$ ' + (Number(n) || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
    const hora = f => { const d = new Date(f), h = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }); return d.toDateString() === new Date().toDateString() ? h : `${d.getDate()}/${d.getMonth() + 1} ${h}`; };

    let datos = null, vistos = null, audio = null, ocupado = false, consultando = false;
    let tono = TONOS[0];
    try { tono = TONOS.find(t => t.id === localStorage.getItem('equipo_tono')) || TONOS[0]; } catch (e) { /* sin memoria */ }

    async function pedir(ruta, extra) {
        const codigo = Licencia.codigo();
        if (!codigo) return null;
        try {
            const r = await fetch(Licencia.SERVIDOR + ruta, { method: 'POST', body: new URLSearchParams({ codigo, equipo: Licencia.equipoId(), ...extra }) });
            return r.ok ? await r.json() : null;
        } catch (e) { return null; }
    }

    function sonar() {
        if (!quiereSonido || !suena()) return;
        tono.notas.forEach(([hz, inicio, dura]) => {
            const osc = audio.createOscillator(), volumen = audio.createGain(), t = audio.currentTime + inicio;
            osc.type = tono.onda; osc.frequency.value = hz;
            volumen.gain.setValueAtTime(0.3, t); volumen.gain.exponentialRampToValueAtTime(0.01, t + dura);
            osc.connect(volumen).connect(audio.destination);
            osc.start(t); osc.stop(t + dura);
        });
    }

    // La elección queda guardada en el equipo hasta que se cambie a mano.
    let quiereSonido = false;
    try { quiereSonido = localStorage.getItem('equipo_sonido') === '1'; } catch (e) { /* sin memoria */ }
    const suena = () => !!audio && audio.state === 'running';

    // Abierta como app instalada suele arrancar sola; en el navegador hace falta un toque.
    async function prepararSonido() {
        try {
            if (!audio) {
                audio = new (window.AudioContext || window.webkitAudioContext)();
                audio.onstatechange = () => pintar();
            }
            await audio.resume();
        } catch (e) { /* el equipo no lo permite todavía */ }
        try { await navigator.wakeLock?.request('screen'); } catch (e) { /* el equipo no lo permite */ }
        pintar();
    }

    async function cambiarSonido(quiere) {
        quiereSonido = quiere;
        try { localStorage.setItem('equipo_sonido', quiere ? '1' : '0'); } catch (e) { /* sin memoria */ }
        if (!quiere) { pintar(); return; }
        await prepararSonido();
        sonar();
    }

    // Si ya estaba activado, cualquier toque en la pantalla lo vuelve a encender.
    document.addEventListener('click', () => { if (quiereSonido && !suena()) prepararSonido(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && quiereSonido) prepararSonido(); });
    if (quiereSonido) prepararSonido();

    async function consultar() {
        if (consultando) return;
        consultando = true;
        try {
            const r = await pedir('/caja/monitor');
            if (!r) { $('estado').textContent = Licencia.codigo() ? 'Sin conexión: se muestra lo último que llegó.' : 'Tocá el botón de abajo para activar este equipo.'; return; }
            datos = r;
            const nuevos = r.pedidos.filter(p => p.estado === 'nuevo').map(p => p.id);
            if (vistos && nuevos.some(id => !vistos.has(id))) sonar();
            vistos = new Set([...(vistos || []), ...nuevos]);
            pintar();
        } finally { consultando = false; }
    }

    async function cambiar(pedido, estado) {
        if (ocupado) return;
        if (estado === 'cancelado' && !confirm(`¿Cancelar el pedido ${pedido.num} de ${pedido.nombre}?`)) return;
        ocupado = true; pintar();
        // WhatsApp se abre antes de esperar: si no, el navegador lo bloquea.
        const ventana = estado === 'confirmado' && numeroWa(pedido.telefono) ? window.open('', '_blank') : null;
        try {
            const r = await pedir('/tienda/estado', { id: pedido.id, estado });
            const avisar = r && r.aplicado && ventana;
            if (avisar) ventana.location = `https://wa.me/${numeroWa(pedido.telefono)}?text=` + encodeURIComponent(`¡Hola ${pedido.nombre}! Recibimos tu pago. Tu pedido ${pedido.num} de ${datos.local} está confirmado. Te esperamos.`);
            else if (ventana) ventana.close();
            if (!r) alert('No se pudo guardar. Revisá tu internet y probá de nuevo.');
            else if (!r.aplicado) alert(`Ese pedido ya estaba ${r.estado} desde otro equipo.`);
        } finally { ocupado = false; await consultar(); pintar(); }
    }

    async function abrirOPausar(abrir) {
        if (ocupado) return;
        if (!abrir && !confirm('¿Pausar la tienda? Los clientes no van a poder hacer pedidos hasta que la vuelvas a abrir.')) return;
        ocupado = true; pintar();
        try {
            if (!await pedir(abrir ? '/tienda/abrir' : '/tienda/pausar')) alert('No se pudo guardar. Revisá tu internet y probá de nuevo.');
        } finally { ocupado = false; await consultar(); pintar(); }
    }

    // null o sin dato = todavía no hay tienda publicada.
    function tarjetaTienda(puedeTocar) {
        if (typeof datos.abierta !== 'boolean') return '';
        const b = puedeTocar ? boton(datos.abierta ? '⏸ Pausar tienda' : '▶ Volver a abrir', () => abrirOPausar(!datos.abierta), datos.abierta ? '' : 'si') : null;
        if (b) b.disabled = ocupado;
        return el('div', 'tarjeta',
            el('strong', datos.abierta ? '' : 'alerta', datos.abierta ? '🟢 Tienda abierta' : '⏸ Tienda pausada: no entran pedidos'),
            b ? el('div', 'acciones', b) : null);
    }

    function tarjetaPedido(p, puedeTocar) {
        const acciones = !puedeTocar ? [] : p.estado === 'nuevo'
            ? [boton('✅ Entró la plata: confirmar y avisar', () => cambiar(p, 'confirmado'), 'si'),
               Object.assign(el('a', 'boton', 'Ver mi cuenta'), { href: 'https://www.mercadopago.com.ar/activities', target: '_blank', rel: 'noopener noreferrer' }),
               boton('No pagó: cancelar', () => cambiar(p, 'cancelado'))]
            : p.estado === 'confirmado' ? [boton('📦 Entregado', () => cambiar(p, 'entregado'), 'si')] : [];
        acciones.forEach(a => { a.disabled = ocupado; });
        const etiqueta = { nuevo: 'ESPERANDO PAGO', confirmado: 'PAGADO', entregado: 'ENTREGADO', cancelado: 'CANCELADO' }[p.estado];
        return el('div', `tarjeta pedido-${p.estado}`,
            el('div', 'fila', el('strong', '', `${p.num} · ${p.nombre}`), el('strong', '', plata(p.total))),
            el('div', 'suave', `Entró ${hora(p.fecha)}${p.hora ? ' · retira ' + p.hora : ''} · ${etiqueta}${p.por ? ` · ${p.estado === 'cancelado' ? 'canceló' : 'confirmó'} ${Licencia.PUESTOS[p.por] || p.por}` : ''}`),
            datos.resumen?.turnoDePedido?.[p.num] ? el('div', '', `🕒 Turno ${datos.resumen.turnoDePedido[p.num]}`) : null,
            p.items.map(i => el('div', '', `${i.qty}${i.kg ? ' kg' : ' ×'} ${i.name}`)),
            acciones.length ? el('div', 'acciones', acciones) : null);
    }

    // El turno se abre y se cierra en la Caja 1; acá solo se muestra.
    function tarjetaTurno() {
        const r = datos.resumen;
        if (!r) return '';
        return el('div', 'tarjeta',
            el('strong', r.turno ? '' : 'alerta', r.turno ? `🕒 Turno ${r.turno.nombre} abierto` : '🔒 Caja cerrada: lo online va al turno siguiente'),
            el('div', 'suave', `Según la Caja 1 a las ${hora(datos.actualizado)}`));
    }

    // Lo online anotado por la Caja 1, separado por turno.
    function ventasPorTurno() {
        const r = datos.resumen;
        if (!r || r.dia !== new Date().toDateString()) return [];
        return (r.turnosOnline || []).map(t => el('div', 'fila',
            el('span', '', `🕒 Turno ${t.nombre}${t.abierto ? ' (abierto)' : ''}`),
            el('strong', '', `${plata(t.total)} · ${t.cantidad}`)));
    }

    function pintarPedidos() {
        const puedeTocar = datos.puesto === 'online';
        const abiertos = datos.pedidos.filter(p => ['nuevo', 'confirmado'].includes(p.estado)).reverse();
        const cerrados = datos.pedidos.filter(p => !['nuevo', 'confirmado'].includes(p.estado)).slice(0, 15);
        const lista = el('select', '', TONOS.map(t => Object.assign(el('option', '', t.nombre), { value: t.id, selected: t.id === tono.id })));
        lista.setAttribute('aria-label', 'Sonido del aviso');
        lista.onchange = () => { tono = TONOS.find(t => t.id === lista.value); try { localStorage.setItem('equipo_tono', tono.id); } catch (e) { /* sin memoria */ } sonar(); };
        const hoy = new Date().toDateString();
        const pagados = datos.pedidos.filter(p => ['confirmado', 'entregado'].includes(p.estado) && new Date(p.fecha).toDateString() === hoy);
        $('pedidos').replaceChildren(
            tarjetaTurno(),
            tarjetaTienda(puedeTocar),
            el('div', 'tarjeta', el('div', 'suave', '💰 Ventas online de hoy'), el('div', 'grande', plata(pagados.reduce((t, p) => t + p.total, 0))),
                el('div', 'suave', pagados.length === 1 ? '1 pedido pagado' : `${pagados.length} pedidos pagados`),
                ventasPorTurno()),
            el('div', 'acciones', quiereSonido ? boton('🔕 Desactivar el sonido', () => cambiarSonido(false)) : boton('🔔 Activar el sonido', () => cambiarSonido(true), 'si'), lista),
            el('p', quiereSonido && !suena() ? 'alerta' : 'suave', !quiereSonido ? 'El sonido está apagado.'
                : suena() ? '🔔 Sonido activado. Dejá esta pantalla abierta.' : '👆 Tocá la pantalla una vez para que vuelva a sonar.'),
            ...(abiertos.length ? [['nuevo', '🟠 Nuevos: esperando pago'], ['confirmado', '🟣 Falta entregar']].flatMap(([estado, titulo]) => {
                const grupo = abiertos.filter(p => p.estado === estado);
                return grupo.length ? [el('h2', '', `${titulo} (${grupo.length})`), ...grupo.map(p => tarjetaPedido(p, puedeTocar))] : [];
            }) : [el('h2', '', 'Pendientes (0)'), el('p', 'suave', 'No hay pedidos pendientes.')]),
            cerrados.length ? el('h2', '', '✔ Ya hechos') : '',
            ...cerrados.map(p => tarjetaPedido(p, false)));
    }

    // Los pedidos online vienen del servidor: se ven aunque la Caja 1 esté cerrada.
    function onlineDeHoy() {
        const hoy = new Date().toDateString();
        const pagados = datos.pedidos.filter(p => ['confirmado', 'entregado'].includes(p.estado) && new Date(p.fecha).toDateString() === hoy);
        return { total: pagados.reduce((t, p) => t + p.total, 0), pagados: pagados.length, pendientes: datos.pedidos.filter(p => p.estado === 'nuevo').length };
    }
    function tarjetaOnline() {
        const o = onlineDeHoy();
        return el('div', 'tarjeta', el('div', 'suave', '🌐 Caja online: vendido hoy'), el('div', 'grande', plata(o.total)),
            el('div', 'suave', `Pedidos pagados: ${o.pagados} · Esperando pago: ${o.pendientes}`));
    }

    function pintarMonitor() {
        const r = datos.resumen;
        if (!r) { $('monitor').replaceChildren(tarjetaOnline(), el('p', 'suave', 'La Caja 1 todavía no mandó datos. Abrila con internet y esperá un minuto.')); return; }
        const minutos = Math.round((Date.now() - new Date(datos.actualizado)) / 60000);
        const esHoy = r.dia === new Date().toDateString();
        const fila = (nombre, a, b, c, tag = 'td') => el('tr', '', [nombre, a, b, c].map(x => el(tag, '', x)));
        $('monitor').replaceChildren(
            tarjetaOnline(),
            el('div', minutos > 5 ? 'alerta' : 'suave', minutos > 5 ? `⚠️ Datos de ${hora(datos.actualizado)}: la Caja 1 está apagada, cerrada o sin internet.` : `Caja 1 actualizada a las ${hora(datos.actualizado)}.`),
            el('div', 'tarjeta', el('div', 'suave', esHoy ? 'Vendido hoy' : 'Vendido el último día que abrió'), el('div', 'grande', plata(r.total)),
                el('table', '', fila('', 'Local', 'Online', 'Total', 'th'), (r.filas || []).map(f => fila(f.nombre, plata(f.local), plata(f.online), plata(f.total))),
                    fila('Total', plata(r.totalLocal), plata(r.totalOnline), plata(r.total), 'th')),
                r.cobrosFiado ? el('div', 'suave', `Fiado cobrado hoy: ${plata(r.cobrosFiado)}`) : null),
            el('div', 'tarjeta', el('div', 'suave', '💵 En la caja debería haber'), el('div', 'grande', r.turno ? plata(r.turno.esperado) : '—'),
                el('div', 'suave', r.turno ? `Turno ${r.turno.nombre} abierto` : 'No hay turno abierto')),
            el('div', 'tarjeta', el('strong', '', `Por reponer (${(r.reponer || []).length})`),
                (r.reponer || []).map(p => el('div', 'fila', el('span', '', p.nombre), el('span', '', String(p.stock))))));
    }

    function pintar() {
        if (!datos) return;
        $('titulo').textContent = `${datos.local || 'Mi Kiosco'} · ${Licencia.PUESTOS[datos.puesto]}`;
        $('estado').textContent = 'Se actualiza solo cada 20 segundos.';
        pintarPedidos(); pintarMonitor();
    }

    function ver(monitor) {
        $('monitor').hidden = !monitor; $('pedidos').hidden = monitor;
        $('verMonitor').classList.toggle('activo', monitor); $('verPedidos').classList.toggle('activo', !monitor);
    }
    $('verPedidos').onclick = () => ver(false);
    $('verMonitor').onclick = () => ver(true);
    // El puesto de Monitoreo arranca en su pantalla.
    if (Licencia.puesto() === 'monitor') ver(true);

    setInterval(consultar, 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) consultar(); });
    window.addEventListener('load', consultar);
    setTimeout(consultar, 3000);
})();
