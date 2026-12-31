// Prueba de 7 días y activación con el código de Claudia.
// Al servidor viaja el código y, en la prueba, un aviso de uso con un número de equipo al azar
// (más los datos de contacto si la persona los deja). Ventas, stock y clientes no salen del equipo.
const Licencia = (() => {
    const SERVIDOR = 'https://www.miclaudia.com';
    const DIAS_PRUEBA = 7, DIAS_SIN_INTERNET = 7, DIA = 86400000, LLAVE = 'caja_licencia';
    const ejemplo = new URLSearchParams(location.search).has('demo');

    const AYUDA = 'https://wa.me/5491158558647?text=' + encodeURIComponent('Hola, estoy probando la caja y quiero ayuda para dejarla lista. Mi local se llama: ');

    const BOT = 'https://wa.me/5491178973975?text=Hola%20Claudia';
    const CONSULTA = 'https://wa.me/5491158558647?text=' + encodeURIComponent('Hola! Quiero probar el asistente Mi Claudia');

    let memoria = {};
    const leer = () => { try { return JSON.parse(localStorage.getItem(LLAVE)) || memoria; } catch (e) { return memoria; } };
    const guardar = d => { memoria = d; try { localStorage.setItem(LLAVE, JSON.stringify(d)); } catch (e) {} };

    function extraerCodigo(texto) {
        const limpio = (texto || '').replace(/`/g, '').trim();
        const junto = limpio.replace(/\s+/g, '').toUpperCase();
        if (/^[A-HJKMNP-Z2-9]{10}$/.test(junto) && /[2-9]/.test(junto)) return junto;
        return limpio.split(/[^A-Za-z0-9_-]+/).find(p => /^[A-HJKMNP-Z2-9]{10}$/.test(p) && /[2-9]/.test(p) && /[A-Z]/.test(p)) || limpio;
    }

    // Puestos del paquete: cada equipo que usa el código hace una cosa.
    const PUESTOS = { caja: 'Caja 1', online: 'Caja online', monitor: 'Monitoreo' };
    const enPantallaDePuesto = () => /equipo\.html$/.test(location.pathname);

    function equipoId() {
        let d = leer();
        if (!d.equipo) {
            d = { ...d, equipo: [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('') };
            guardar(d);
        }
        return d.equipo;
    }

    // Anota este equipo en el servidor. Si no se puede consultar, queda como estaba.
    async function anotar(puesto = '', forzar = false) {
        const codigo = leer().codigo;
        if (!codigo || ejemplo) return null;
        try {
            const r = await fetch(SERVIDOR + '/caja/equipo', { method: 'POST', body: new URLSearchParams({ codigo, equipo: equipoId(), puesto, ...(forzar ? { forzar: '1' } : {}) }) });
            const j = await r.json();
            if (typeof j.puesto !== 'string') return null;
            if (leer().codigo === codigo) guardar({ ...leer(), puesto: j.puesto, hayCaja: j.hayCaja, usados: j.usados, cupos: j.cupos, sinLugar: j.error === 'sin-lugar' });
            return j;
        } catch (e) { return null; }
    }

    // Cada puesto tiene su pantalla.
    function irAlPuesto() {
        const p = leer().puesto;
        if (ejemplo || !p) return;
        if (p === 'caja' && enPantallaDePuesto()) location.replace('./');
        if (p !== 'caja' && !enPantallaDePuesto()) location.replace('equipo.html');
    }

    // Saca el código de este equipo y libera su lugar. Productos y ventas quedan como estaban.
    async function desactivar() {
        if (!confirm('¿Desactivar este equipo? Se libera su lugar y vas a tener que pegar el código de nuevo. Tus productos y ventas no se borran.')) return;
        const codigo = leer().codigo;
        try {
            const r = await fetch(SERVIDOR + '/caja/equipo/salir', { method: 'POST', body: new URLSearchParams({ codigo, equipo: equipoId() }) });
            // 404 sin respuesta del servidor nuevo, o código revocado: no hay lugar que liberar.
            if (!r.ok && r.status !== 404) throw new Error();
        } catch (e) { alert('No pude liberarlo. Revisá tu internet y probá de nuevo.'); return; }
        const { activa, revisado, motivo, puesto, hayCaja, usados, cupos, sinLugar, codigo: _, ...resto } = leer();
        guardar(resto);
        location.replace('./');
    }

    async function cambiarPuesto(puesto) {
        let j = await anotar(puesto);
        if (j && j.error === 'hay-caja') {
            if (!confirm('Ya hay una Caja 1. ¿Pasar la Caja 1 a ESTE equipo? El otro queda como Caja online. Los productos y el stock no se pasan solos: usá la copia de seguridad.')) return;
            j = await anotar(puesto, true);
        }
        if (!j) { alert('No pude guardarlo. Revisá tu internet y probá de nuevo.'); return; }
        cerrar(); pintar(); irAlPuesto();
        if (estado().bloqueada) abrir();
    }

    function estado() {
        if (ejemplo) return { bloqueada: false, tipo: 'ejemplo' };
        const d = leer(), ahora = Date.now();
        if (d.codigo) {
            if (d.activa === false) return { bloqueada: true, tipo: 'pausada', motivo: d.motivo || 'Tu cuenta está pausada.' };
            if (ahora - (d.revisado || 0) > DIAS_SIN_INTERNET * DIA) return { bloqueada: true, tipo: 'sin-revisar', motivo: 'Conectate a internet para verificar tu cuenta.' };
            if (d.sinLugar) return { bloqueada: true, tipo: 'sin-lugar', motivo: `Tu paquete ya usa sus ${d.cupos} equipos. Liberá uno o pedí un lugar más.` };
            if (d.puesto === '' && d.hayCaja) return { bloqueada: true, tipo: 'elegir', motivo: 'Elegí qué va a hacer este equipo.' };
            return { bloqueada: false, tipo: 'activa' };
        }
        const quedan = DIAS_PRUEBA - Math.floor((ahora - d.inicio) / DIA);
        const fin = new Date(d.inicio + DIAS_PRUEBA * DIA), vence = fin.getDate() + '/' + (fin.getMonth() + 1);
        return quedan > 0 ? { bloqueada: false, tipo: 'prueba', quedan, vence }
            : { bloqueada: true, tipo: 'vencida', motivo: 'Terminaron los 7 días de prueba.' };
    }

    // null = no se pudo consultar (sin internet o servidor caído)
    async function consultar(codigo) {
        try {
            const r = await fetch(SERVIDOR + '/caja/estado', { method: 'POST', body: new URLSearchParams({ codigo }) });
            if (r.status === 404) return { activa: false, motivo: 'Ese código ya no sirve. Pedí el nuevo.', existe: false };
            if (!r.ok) return null;
            return { activa: (await r.json()).activa === true, motivo: 'Tu cuenta está pausada.', existe: true };
        } catch (e) { return null; }
    }

    async function revisar() {
        const codigo = leer().codigo;
        if (!codigo || ejemplo) return;
        const r = await consultar(codigo);
        const d = leer();
        if (r && d.codigo === codigo) guardar({ ...d, activa: r.activa, motivo: r.motivo, revisado: Date.now() });
        if (r && r.activa) await anotar();
        pintar();
        irAlPuesto();
    }

    async function activar(texto) {
        const codigo = extraerCodigo(texto);
        if (!codigo) return 'Pegá tu código.';
        const r = await consultar(codigo);
        if (!r) return 'No pude verificarlo. Revisá tu internet y probá de nuevo.';
        if (!r.existe) return 'Ese código no es válido.';
        if (!r.activa) return 'Tu cuenta está pausada. Escribinos para reactivarla.';
        guardar({ ...leer(), codigo, activa: true, revisado: Date.now(), puesto: undefined, sinLugar: false });
        await anotar();
        pintar();
        irAlPuesto();
        return '';
    }

    // Aviso de la prueba: una vez por día, para poder ayudar antes de que venza.
    async function avisar() {
        if (ejemplo) return;
        equipoId();
        const d = leer();
        const tipo = estado().tipo;
        const como = tipo === 'prueba' || tipo === 'vencida' ? tipo : 'activada';
        // Quien nunca estuvo en prueba avisada no hace falta que avise que activó.
        if (como === 'activada' && !d.aviso) return;
        if (como === 'prueba' && !d.contacto?.completo) return;
        const marca = new Date().toDateString() + como + (d.contacto ? d.contacto.whatsapp + d.contacto.nombre : '');
        if (d.aviso === marca) return;
        try {
            const r = await fetch(SERVIDOR + '/caja/prueba', { method: 'POST', body: new URLSearchParams({ equipo: d.equipo, estado: como, inicio: d.inicio, ...(d.contacto || {}) }) });
            if (r.ok) guardar({ ...leer(), aviso: marca });
        } catch (e) { /* sin internet: se intenta otro día */ }
    }

    // En la prueba hay que decir quién es: sin eso no se puede usar la caja. El código activa sin pasar por acá.
    let registro;
    const faltaRegistro = () => !ejemplo && estado().tipo === 'prueba' && !leer().contacto?.completo;

    function pedirContacto() {
        if (registro || !faltaRegistro()) return;
        registro = crear('div', 'position:fixed;inset:0;z-index:10001;background:#0f172a;display:flex;overflow-y:auto;padding:12px');
        registro.setAttribute('role', 'dialog');
        registro.setAttribute('aria-modal', 'true');
        const tarjeta = crear('form', 'margin:auto;width:100%;max-width:360px;box-sizing:border-box;background:#1e293b;color:#f8fafc;border:1px solid #10b981;border-radius:16px;padding:20px;font-family:sans-serif');
        tarjeta.append(crear('strong', 'font-size:19px', 'Empezá tus 7 días gratis'),
            crear('p', 'margin:6px 0 0;font-size:13px;line-height:1.4', 'Contanos quién sos. Te podemos escribir por WhatsApp para ayudarte.'));
        const estilo = 'display:block;width:100%;box-sizing:border-box;margin-top:8px;padding:11px;border-radius:10px;border:1px solid #64748b;background:#0f172a;color:#f8fafc;font-size:16px';
        const campo = (nombre, texto, largo) => {
            const i = crear('input', estilo);
            i.name = nombre; i.placeholder = texto; i.maxLength = largo; i.required = true; i.setAttribute('aria-label', texto);
            tarjeta.append(i);
            return i;
        };
        const persona = campo('persona', 'Tu nombre y apellido', 40);
        const comercio = campo('comercio', 'Nombre de tu comercio', 38);
        const rubro = campo('rubro', 'Rubro (kiosco, verdulería…)', 24);
        const cajas = crear('select', estilo);
        cajas.required = true;
        cajas.setAttribute('aria-label', 'Cuántas cajas tiene tu comercio');
        [['', '¿Cuántas cajas tenés?'], ['1 caja', '1 caja'], ['2 cajas', '2 cajas'], ['3 cajas', '3 cajas'], ['4 o más cajas', '4 o más']].forEach(([valor, texto]) => {
            const o = crear('option', '', texto); o.value = valor; cajas.append(o);
        });
        tarjeta.append(cajas);
        const whatsapp = campo('whatsapp', 'Tu WhatsApp con código de área', 20);
        whatsapp.inputMode = 'tel';
        const error = crear('p', 'color:#f87171;font-weight:700;font-size:13px;margin:8px 0 0');
        error.setAttribute('role', 'alert');
        const enlace = crear('a', 'display:inline-block;margin-top:8px;font-size:12px;color:#94a3b8', 'Qué hacemos con tus datos');
        enlace.href = 'privacy.html'; enlace.target = '_blank';
        const si = crear('button', VERDE, 'Empezar la prueba');
        const codigo = crear('button', BORDE, 'Ya tengo un código');
        codigo.type = 'button';
        const sacar = () => { registro.remove(); registro = null; };
        codigo.onclick = () => { sacar(); abrir(); };
        tarjeta.onsubmit = ev => {
            ev.preventDefault();
            const numero = whatsapp.value.replace(/\D/g, '');
            if ([persona, comercio, rubro].some(i => i.value.trim().length < 2)) { error.textContent = 'Completá todos los datos.'; return; }
            if (numero.length < 10 || numero.length > 13 || /^(\d)\1+$/.test(numero)) { error.textContent = 'Revisá el WhatsApp: poné el código de área y el número.'; return; }
            guardar({ ...leer(), contacto: { nombre: `${comercio.value.trim()} (${persona.value.trim()})`, rubro: `${rubro.value.trim()} · ${cajas.value}`, whatsapp: numero, completo: '1' } });
            sacar();
            avisar();
        };
        tarjeta.append(error, enlace, si, codigo);
        registro.append(tarjeta);
        document.body.append(registro);
    }

    // ── Pantalla ──
    let chip, ayuda, panel;
    const crear = (tag, estilo, texto) => { const e = document.createElement(tag); e.style.cssText = estilo; if (texto) e.textContent = texto; return e; };
    const BOTON = 'display:block;width:100%;box-sizing:border-box;text-align:center;margin-top:10px;padding:12px;border-radius:10px;font:800 15px sans-serif;cursor:pointer;text-decoration:none;';
    const VERDE = BOTON + 'background:#10b981;color:#052e22;border:0';
    const BORDE = BOTON + 'background:transparent;color:#f8fafc;border:1px solid #64748b';

    function pintar() {
        if (!chip) return;
        const s = estado();
        const d = leer(), puesto = d.usados > 1 && PUESTOS[d.puesto];
        chip.textContent = s.tipo === 'activa' ? '✓ Activada' + (puesto ? ' · ' + puesto : '') : s.tipo === 'prueba' ? `Prueba: vence el ${s.vence} · Activar` : '🔒 Activar la caja';
        chip.style.background = s.bloqueada ? '#b91c1c' : s.tipo === 'activa' ? '#065f46' : '#92400e';
        ayuda.style.display = s.tipo === 'activa' ? 'none' : 'block';
    }

    function quitarPanel() { if (panel) { panel.remove(); panel = null; } }
    function cerrar() { quitarPanel(); pedirContacto(); }

    function abrir() {
        quitarPanel();
        const s = estado(), d = leer();
        panel = crear('div', 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:12px');
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        const caja = crear('div', 'width:100%;max-width:360px;max-height:92vh;overflow-y:auto;background:#1e293b;color:#f8fafc;border-radius:16px;padding:20px;font-family:sans-serif');
        const titulo = s.tipo === 'elegir' ? 'Elegí el puesto' : s.tipo === 'sin-lugar' ? 'No quedan lugares' : s.bloqueada ? '🔒 Caja en pausa' : s.tipo === 'activa' ? 'Caja activada' : 'Activá tu caja';
        const texto = s.tipo === 'elegir' || s.tipo === 'sin-lugar' ? s.motivo : s.bloqueada ? `${s.motivo} Podés ver y descargar tus datos, pero no cargar ventas ni productos.`
            : s.tipo === 'activa' ? 'Tu cuenta está al día.'
            : `Tu prueba vence el ${s.vence}. Cuando actives, seguís con todo lo que cargaste.`;
        caja.append(crear('h3', 'margin:0;font-size:19px;font-weight:800', titulo), crear('p', 'margin:8px 0 0;font-size:14px;line-height:1.45', texto));

        if (s.tipo === 'activa') {
            const cal = crear('a', VERDE, '📅 Abrir mi calendario');
            cal.href = SERVIDOR + '/almanaque?token=' + encodeURIComponent(d.codigo);
            cal.target = '_blank';
            cal.rel = 'noopener noreferrer';
            caja.append(cal);
        }

        if (d.codigo && d.activa !== false && ['activa', 'elegir', 'sin-lugar'].includes(s.tipo) && d.hayCaja !== undefined) {
            caja.append(crear('p', 'margin:14px 0 0;font-size:14px;font-weight:800', d.puesto ? `Este equipo es: ${PUESTOS[d.puesto]}` : '¿Qué va a hacer este equipo?'),
                crear('p', 'margin:4px 0 0;font-size:12px;color:#94a3b8', `${d.usados || 0} de ${d.cupos} equipos usados`));
            const opciones = { caja: 'Caja 1: cobra y maneja el stock', online: 'Caja online: atiende los pedidos', monitor: 'Monitoreo: solo mira' };
            if (s.tipo !== 'sin-lugar') Object.entries(opciones).filter(([p]) => p !== d.puesto).forEach(([p, texto]) => {
                const b = crear('button', BORDE, texto);
                b.type = 'button';
                b.onclick = () => { b.disabled = true; cambiarPuesto(p); };
                caja.append(b);
            });
            if (s.tipo === 'sin-lugar') {
                const mas = crear('a', VERDE, 'Pedir un lugar más');
                mas.href = 'https://wa.me/5491158558647?text=' + encodeURIComponent('Hola! Quiero sumar un equipo a mi paquete de la caja.');
                mas.target = '_blank'; mas.rel = 'noopener noreferrer';
                caja.append(mas);
            }
        }

        const form = crear('form', 'margin-top:12px');
        const input = crear('input', 'display:block;width:100%;box-sizing:border-box;padding:11px;border-radius:10px;border:1px solid #64748b;background:#0f172a;color:#f8fafc;font-size:16px;-webkit-text-security:disc');
        input.placeholder = s.tipo === 'activa' ? 'Cambiar código: pegá el nuevo' : 'Pegá tu código';
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.setAttribute('autocapitalize', 'off');
        input.setAttribute('aria-label', 'Código de tu cuenta');
        const ver = crear('button', 'margin-top:8px;padding:7px 12px;border-radius:10px;border:1px solid #64748b;background:transparent;color:#f8fafc;font:700 13px sans-serif;cursor:pointer', '👁 Ver código');
        ver.type = 'button';
        ver.onclick = () => {
            const oculto = input.style.webkitTextSecurity !== 'disc';
            input.style.webkitTextSecurity = oculto ? 'disc' : 'none';
            ver.textContent = oculto ? '👁 Ver código' : '🙈 Ocultar código';
        };
        const error = crear('p', 'color:#f87171;font-weight:700;font-size:13px;margin:8px 0 0');
        error.setAttribute('role', 'alert');
        const enviar = crear('button', s.tipo === 'activa' ? BORDE : VERDE, s.tipo === 'activa' ? 'Cambiar código' : 'Activar');
        enviar.type = 'submit';
        form.onsubmit = async ev => {
            ev.preventDefault();
            enviar.disabled = true;
            error.textContent = '';
            const fallo = await activar(input.value);
            enviar.disabled = false;
            if (fallo) error.textContent = fallo; else abrir();
        };
        form.append(input, ver, error, enviar);
        caja.append(form);

        if (!['activa', 'elegir', 'sin-lugar'].includes(s.tipo)) {
            const wa = crear('a', BORDE + ';border-color:#25d366;color:#4ade80', '💬 Te ayudamos a dejarla lista');
            wa.href = AYUDA;
            wa.target = '_blank';
            wa.rel = 'noopener noreferrer';
            caja.append(wa);
            const sub = crear('a', BORDE, 'Suscribirme');
            sub.href = SERVIDOR + '/negocio';
            sub.target = '_blank';
            sub.rel = 'noopener';
            caja.append(sub);
        }
        if (s.tipo === 'sin-revisar' || s.tipo === 'pausada') {
            const otra = crear('button', BORDE, 'Volver a verificar');
            otra.type = 'button';
            otra.onclick = async () => { otra.disabled = true; await revisar(); abrir(); };
            caja.append(otra);
        }
        if (d.codigo) {
            const salir = crear('button', BORDE + ';color:#fca5a5', 'Desactivar este equipo');
            salir.type = 'button';
            salir.onclick = desactivar;
            caja.append(salir);
        }
        const fin = crear('button', BORDE, 'Cerrar');
        fin.type = 'button';
        fin.onclick = cerrar;
        caja.append(fin);
        panel.append(caja);
        panel.addEventListener('click', ev => { if (ev.target === panel) cerrar(); });
        document.body.append(panel);
    }

    // Devuelve false (y muestra el aviso) si la caja está en pausa.
    function permite() {
        if (!estado().bloqueada) return true;
        abrir();
        return false;
    }

    // Solo la caja activada va al bot; en ejemplo o prueba, a atención al cliente
    ['click', 'auxclick', 'contextmenu'].forEach(tipo => document.addEventListener(tipo, ev => {
        const a = ev.target.closest && ev.target.closest('a[data-asistente]');
        if (a) a.href = estado().tipo === 'activa' ? BOT : CONSULTA;
    }, true));

    if (!ejemplo) {
        const d = leer();
        if (!d.inicio) guardar({ ...d, inicio: Date.now() });
        window.addEventListener('DOMContentLoaded', () => {
            const barra = crear('div', 'position:fixed;left:8px;bottom:8px;z-index:70;display:flex;gap:6px;align-items:center');
            chip = crear('button', 'border:0;border-radius:999px;padding:6px 12px;color:#fff;font:700 12px sans-serif;cursor:pointer;opacity:.94');
            chip.type = 'button';
            chip.onclick = abrir;
            ayuda = crear('a', 'border-radius:999px;padding:6px 12px;background:#25d366;color:#052e16;font:800 12px sans-serif;text-decoration:none;opacity:.94', '💬 Ayuda');
            ayuda.href = AYUDA;
            ayuda.target = '_blank';
            ayuda.rel = 'noopener noreferrer';
            ayuda.title = 'Escribinos por WhatsApp';
            barra.append(chip, ayuda);
            document.body.append(barra);
            pintar();
            irAlPuesto();
            revisar().then(() => { if (['elegir', 'sin-lugar'].includes(estado().tipo)) abrir(); avisar(); });
            pedirContacto();
        });
        window.addEventListener('online', () => revisar().then(avisar));
        document.addEventListener('visibilitychange', () => { if (!document.hidden) revisar().then(avisar); });
        setInterval(revisar, 6 * 3600000);
    } else {
        window.addEventListener('DOMContentLoaded', () => {
            const a = crear('a', 'position:fixed;left:8px;bottom:8px;z-index:70;border-radius:999px;padding:8px 14px;background:#25d366;color:#052e16;font:800 12px sans-serif;text-decoration:none', '💬 ¿Te gustó? La dejamos con tu logo');
            a.href = 'https://wa.me/5491158558647?text=' + encodeURIComponent('Hola, probé la demo de la caja y la quiero para mi local. Se llama: ');
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            document.body.append(a);
        });
    }

    // El código solo se entrega con la cuenta activa (lo usa la tienda automática).
    const codigo = () => estado().tipo === 'activa' ? leer().codigo : '';

    const puesto = () => leer().puesto || '';
    const refrescar = async () => { await anotar(); pintar(); };
    const usados = () => leer().usados || 0;

    return { permite, estado, abrir, codigo, equipoId, puesto, usados, refrescar, PUESTOS, SERVIDOR };
})();
