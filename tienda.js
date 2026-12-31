// Pedidos online y cobro de fiado por WhatsApp.
// Dos formas: por enlace (sin servidor) y tienda automática (solo cajas activadas).
const NO_ONLINE = /cigarr|tabaco|cerveza|\bvino|fernet|vodka|whisky|aperitivo|sidra/i;

// Sonidos del aviso de pedido: [frecuencia, cuándo empieza, cuánto dura], en segundos.
const TONOS = [
    { id: 'bip', nombre: 'Doble bip', onda: 'sine', notas: [[880, 0, 0.18], [880, 0.25, 0.18]] },
    { id: 'campanita', nombre: 'Campanita', onda: 'sine', notas: [[1319, 0, 0.5], [1047, 0.3, 0.8]] },
    { id: 'timbre', nombre: 'Timbre', onda: 'triangle', notas: [[659, 0, 0.6], [523, 0.55, 1]] },
    { id: 'registradora', nombre: 'Caja registradora', onda: 'square', notas: [[1568, 0, 0.08], [2093, 0.1, 0.08], [2637, 0.2, 0.5]] },
    { id: 'alarma', nombre: 'Alarma fuerte', onda: 'square', notas: [0, 1, 2, 3, 4, 5].map(i => [i % 2 ? 660 : 990, i * 0.3, 0.28]) }
];

const Tienda = {
    data() {
        return { tiendaForm: { whatsapp: '', alias: '', horario: '', ocultas: [] }, tiendaLink: '', pegado: '', puedeWeb: false, errorWeb: '', TONOS };
    },
    computed: {
        productosOnline() { return this.productosPublicables(this.tiendaForm.ocultas); },
        tiendaWeb() { return this.settings.tiendaWeb || {}; },
        // Lo que se publica solo cada vez que cambian productos, precios, stock o datos del local.
        catalogoWeb() {
            const f = this.settings.tienda;
            return this.tiendaWeb.online && f && this.products.length ? JSON.stringify(this.armarCatalogo(f)) : '';
        },
        categoriasOnline() { return [...new Set(this.products.map(p => p.category))].filter(c => c && !NO_ONLINE.test(c)); },
        pedidosActivos() { return (this.settings.pedidos || []).filter(p => !['entregado', 'cancelado'].includes(p.estado)); },
        pedidosCerrados() { return (this.settings.pedidos || []).filter(p => ['entregado', 'cancelado'].includes(p.estado)).reverse().slice(0, 20); }
    },
    mounted() {
        setInterval(() => this.traerPedidos(), 45000);
        setTimeout(() => this.traerPedidos(), 8000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) this.traerPedidos(); });
    },
    watch: {
        catalogoWeb(datos) {
            clearTimeout(this._publicarLuego);
            if (datos) this._publicarLuego = setTimeout(() => this.publicarTienda(datos), 4000);
        },
        currentView(v) {
            if (v !== 'store') return;
            this.puedeWeb = !!Licencia.codigo();
            this.traerPedidos();
            this.tiendaForm = { whatsapp: '', alias: '', horario: '', ocultas: [], ...(this.settings.tienda || {}) };
            this.tiendaLink = '';
        }
    },
    methods: {
        async crearTienda() {
            if (!Licencia.permite()) return;
            const f = this.tiendaForm;
            if (numeroWa(f.whatsapp).length < 12 || !f.alias.trim()) { this.showNotification('Poné el WhatsApp del local (con código de área) y el alias.', 'warning'); return; }
            await this.guardarAjuste('tienda', f);
            if (this.tiendaWeb.online) { this.showNotification('Cambios guardados. La tienda se actualiza sola.', 'success'); return; }
            const lista = this.productosOnline;
            if (!lista.length) { this.showNotification('No hay productos con precio y stock para publicar.', 'warning'); return; }
            const datos = this.armarCatalogo(f);
            this.tiendaLink = new URL('tienda.html', location.href).href.split('#')[0] + '#d=' + await empaquetar(datos);
            this.showNotification(`Tienda lista con ${lista.length} productos.`, 'success');
        },
        productosPublicables(ocultas) {
            const no = new Set(ocultas || []);
            return this.products.filter(p => p.status !== 'inactive' && Number(p.retailPrice) > 0 && (p.tipo === 'servicio' || Number(p.stock) > 0)
                && !no.has(p.category) && !NO_ONLINE.test(p.name + ' ' + p.category));
        },
        armarCatalogo(f) {
            const lista = this.productosPublicables(f.ocultas);
            // Lo más pedido va arriba de todo; el resto, ordenado por lo que más sale.
            const v = this.ventasPorProducto, cant = p => v.get(p.id)?.cant || 0;
            const orden = [...lista].sort((a, b) => cant(b) - cant(a));
            const top = new Set(orden.filter(p => cant(p) > 0).slice(0, 6).map(p => p.id));
            const rubro = p => top.has(p.id) ? '⭐ Lo más pedido' : p.category;
            const cats = [...new Set(orden.map(rubro))];
            return { n: this.settings.storeName, w: numeroWa(f.whatsapp), a: f.alias.trim(), h: (f.horario || '').trim(), c: cats,
                p: orden.map(p => [p.id, p.name, Number(p.retailPrice), cats.indexOf(rubro(p)), p.tipo === 'kg' ? 1 : 0]) };
        },

        // ── Tienda automática ──
        async servidorTienda(ruta, datos) {
            const codigo = Licencia.codigo();
            if (!codigo) return null;
            try {
                const r = await fetch(`${Licencia.SERVIDOR}/tienda/${ruta}`, { method: 'POST', body: new URLSearchParams({ codigo, equipo: Licencia.equipoId(), ...datos }) });
                return r.ok ? await r.json() : null;
            } catch (e) { return null; }
        },
        async activarTienda() {
            const f = this.tiendaForm;
            if (numeroWa(f.whatsapp).length < 12 || !f.alias.trim()) { this.showNotification('Poné el WhatsApp del local (con código de área) y el alias.', 'warning'); return; }
            await this.guardarAjuste('tienda', f);
            if (!this.productosOnline.length) { this.showNotification('No hay productos con precio y stock para publicar.', 'warning'); return; }
            if (await this.publicarTienda(JSON.stringify(this.armarCatalogo(f)), true)) this.showNotification('¡Tu tienda ya está en internet!', 'success');
            else this.showNotification('No se pudo publicar. Revisá tu internet y probá de nuevo.', 'warning');
        },
        async publicarTienda(datos, abrir) {
            const r = await this.servidorTienda('publicar', abrir ? { datos, abrir: '1' } : { datos });
            this.errorWeb = r ? '' : 'No se pudieron subir los últimos cambios. Se reintenta solo.';
            if (!r) { this._pendiente = datos; return false; }
            this._pendiente = '';
            await this.guardarAjuste('tiendaWeb', { ...this.tiendaWeb, online: r.abierta !== false, url: r.url });
            return true;
        },
        async pausarTienda() {
            if (!await this.servidorTienda('pausar', {})) { this.showNotification('No se pudo pausar. Revisá tu internet.', 'warning'); return; }
            clearTimeout(this._publicarLuego); this._pendiente = ''; this.errorWeb = '';
            await this.guardarAjuste('tiendaWeb', { ...this.tiendaWeb, online: false });
            this.showNotification('Tienda pausada: los clientes ya no pueden pedir.', 'success');
        },
        async traerPedidos() {
            // Solo la Caja 1 recibe pedidos y anota ventas.
            if (!['', 'caja'].includes(Licencia.puesto())) return;
            this.subirResumen();
            const abiertos = (this.settings.pedidos || []).some(p => p.web && !['entregado', 'cancelado'].includes(p.estado));
            // Con la tienda pausada se sigue preguntando: la pueden reabrir desde la Caja online.
            if (!(this.tiendaWeb.online || this.tiendaWeb.url || abiertos) || this._consultando) return;
            this._consultando = true;
            try {
                if (this._pendiente) await this.publicarTienda(this._pendiente);
                const r = await this.servidorTienda('pedidos', { desde: this.tiendaWeb.ultimo || 0 });
                if (!r) return;
                if (typeof r.abierta === 'boolean' && r.abierta !== !!this.tiendaWeb.online) {
                    if (!r.abierta) { clearTimeout(this._publicarLuego); this._pendiente = ''; this.errorWeb = ''; }
                    await this.guardarAjuste('tiendaWeb', { ...this.tiendaWeb, online: r.abierta });
                    this.showNotification(r.abierta ? 'La tienda se volvió a abrir desde la Caja online.' : 'La tienda se pausó desde la Caja online.', 'warning');
                }
                const ya = new Set((this.settings.pedidos || []).map(p => p.web));
                const nuevos = r.pedidos.filter(p => !ya.has(p.id)).map(p => ({ id: 'web' + p.id, web: p.id, num: p.num, nombre: p.nombre, telefono: p.telefono, hora: p.hora,
                    items: p.items, total: p.total, totalCliente: p.total, estado: 'nuevo', date: p.fecha, recibido: new Date().toISOString() }));
                // Primero se guardan los pedidos y recién después se avanza la marca, para no perder ninguno.
                if (r.pedidos.length) {
                    await this.guardarAjuste('pedidos', [...(this.settings.pedidos || []), ...nuevos]);
                    await this.guardarAjuste('tiendaWeb', { ...this.tiendaWeb, ultimo: r.pedidos[r.pedidos.length - 1].id });
                }
                if (nuevos.length && !(r.estados || {})[nuevos[nuevos.length - 1].web]) { this.sonarPedido(); this.showNotification(`🛒 Entró un pedido online de ${nuevos[nuevos.length - 1].nombre}.`, 'success'); }
                if (r.estados) await this.sincronizarPedidos(r.estados, r.por);
            } finally { this._consultando = false; }
        },
        // Pone la caja al día con lo que se confirmó, canceló o entregó desde otro puesto.
        async sincronizarPedidos(estados, por = {}) {
            const desde = Date.now() - 29 * 86400000;
            for (const id of (this.settings.pedidos || []).filter(p => p.web && new Date(p.date).getTime() > desde).map(p => p.id)) {
                // No se mete en el medio de un cobro del mostrador.
                if (this._registrando || this.isCheckoutModalOpen || Licencia.estado().bloqueada) return;
                let p = this.settings.pedidos.find(x => x.id === id);
                if (por[p.web] && p.por !== por[p.web]) {
                    await this.estadoPedido(p, p.estado, { por: por[p.web] });
                    p = this.settings.pedidos.find(x => x.id === id);
                }
                const [enServidor, anotada] = estados[p.web] || ['nuevo', false];
                const pagado = ['confirmado', 'entregado'].includes(enServidor);
                if (p.cobrado) {
                    if (enServidor === 'nuevo') await this.avisarEstado(p, 'confirmado');
                    if (!anotada) await this.servidorTienda('registrado', { id: p.web });
                    if (p.estado === 'entregado' && enServidor !== 'entregado') await this.avisarEstado(p, 'entregado');
                    else if (enServidor === 'entregado' && p.estado !== 'entregado') await this.estadoPedido(p, 'entregado');
                } else if (enServidor === 'cancelado') {
                    if (p.estado !== 'cancelado') await this.estadoPedido(p, 'cancelado');
                } else if (pagado && anotada) {
                    // La venta ya la anotó otra Caja 1 (se mudó de equipo): no se anota de nuevo.
                    await this.estadoPedido(p, enServidor, { cobrado: true });
                } else if (pagado) {
                    this._registrando = true;
                    try {
                        if (this.hayStock(p) && await this.registrarVentaOnline(p)) {
                            // Fue automático: que no le tape la pantalla al que está cobrando.
                            this.isReceiptModalOpen = false;
                            await this.estadoPedido(p, enServidor, { cobrado: true });
                            await this.servidorTienda('registrado', { id: p.web });
                            this.showNotification(`Pedido ${p.num} confirmado desde otro equipo: venta anotada.`, 'success');
                        }
                    } finally { this._registrando = false; }
                } else if (p.estado === 'cancelado') await this.avisarEstado(p, 'cancelado');
            }
        },
        async avisarEstado(pedido, estado) {
            return pedido.web ? this.servidorTienda('estado', { id: pedido.web, estado }) : null;
        },
        onlinePorTurno() {
            const hoy = new Date().toDateString();
            return (this.settings.turnos || []).filter(t => new Date(t.inicio).toDateString() === hoy).slice(-8).map(t => {
                const ventas = this.sales.filter(v => v.status === 'completed' && this.pedidoOnline(v) && this.esDelTurno(v, t, t.fin || new Date().toISOString()));
                return { nombre: t.nombre, abierto: !t.fin, cantidad: ventas.length, total: Math.round(ventas.reduce((s, v) => s + (Number(v.total) || 0), 0) * 100) / 100 };
            });
        },
        // En qué turno quedó anotada la venta de cada pedido online: { número: 'Noche' }.
        turnosDePedidos() {
            const turnos = this.settings.turnos || [], ahora = new Date().toISOString(), mapa = {};
            for (const v of this.sales) {
                const m = v.status === 'completed' && /^Pedido online (\S+) ·/.exec(v.notes || '');
                const t = m && turnos.find(t => this.esDelTurno(v, t, t.fin || ahora));
                if (t) mapa[m[1]] = t.nombre;
            }
            return Object.fromEntries(Object.entries(mapa).slice(-100));
        },
        // Los totales del día, para ver desde Caja online o Monitoreo.
        async subirResumen() {
            if (Licencia.puesto() !== 'caja' || !Licencia.codigo()) return;
            // Los otros equipos se pueden sumar con la caja ya abierta: se vuelve a preguntar.
            if (Licencia.usados() < 2) await Licencia.refrescar();
            if (Licencia.usados() < 2) return;
            const d = this.diaDeHoy, t = this.turnoAbierto;
            await fetch(Licencia.SERVIDOR + '/caja/resumen', { method: 'POST', body: new URLSearchParams({ codigo: Licencia.codigo(), equipo: Licencia.equipoId(), datos: JSON.stringify({
                local: this.settings.storeName, dia: new Date().toDateString(), alias: this.settings.tienda?.alias || '',
                filas: d.filas.map(f => ({ nombre: f.nombre, local: f.local, online: f.online, total: f.total })),
                totalLocal: d.local, totalOnline: d.online, total: d.total, cobrosFiado: d.cobrosFiado,
                turnosOnline: this.onlinePorTurno(),
                turnoDePedido: this.turnosDePedidos(),
                turno: t ? { nombre: t.nombre, esperado: this.calcularTurno(t, 0).esperado } : null,
                reponer: this.stockBajo.slice(0, 40).map(p => ({ nombre: p.name, stock: p.stock }))
            }) }) }).catch(() => {});
        },
        sonarPedido() {
            const tono = TONOS.find(t => t.id === this.settings.tonoPedido) || TONOS[0];
            try {
                const audio = new (window.AudioContext || window.webkitAudioContext)();
                tono.notas.forEach(([hz, inicio, dura]) => {
                    const osc = audio.createOscillator(), volumen = audio.createGain(), t = audio.currentTime + inicio;
                    osc.type = tono.onda; osc.frequency.value = hz;
                    volumen.gain.setValueAtTime(0.3, t); volumen.gain.exponentialRampToValueAtTime(0.01, t + dura);
                    osc.connect(volumen).connect(audio.destination);
                    osc.start(t); osc.stop(t + dura);
                });
                setTimeout(() => audio.close(), Math.max(...tono.notas.map(([, i, d]) => i + d)) * 1000 + 300);
            } catch (e) { /* sin sonido */ }
        },
        async cambiarTono(id) {
            await this.guardarAjuste('tonoPedido', id);
            this.sonarPedido();
        },
        async copiarEnlace(enlace) {
            try { await navigator.clipboard.writeText(enlace); this.showNotification('Enlace copiado.', 'success'); }
            catch (e) { this.showNotification('No se pudo copiar: mantené apretado el enlace.', 'warning'); }
        },
        compartirEnlace(enlace) { window.open('https://wa.me/?text=' + encodeURIComponent(`Hacé tu pedido en ${this.settings.storeName}: ${enlace}`), '_blank'); },
        verCartel() {
            const f = this.settings.tienda || {};
            mostrarCartel({ nombre: this.settings.storeName, direccion: this.settings.storeAddress || '', horario: f.horario || '', whatsapp: f.whatsapp || '', url: this.tiendaWeb.url });
        },
        async copiarTienda() {
            try { await navigator.clipboard.writeText(this.tiendaLink); this.showNotification('Enlace copiado.', 'success'); }
            catch (e) { this.showNotification('No se pudo copiar: mantené apretado el enlace.', 'warning'); }
        },
        compartirTienda() { window.open('https://wa.me/?text=' + encodeURIComponent(`Hacé tu pedido en ${this.settings.storeName} y pasá a buscarlo: ${this.tiendaLink}`), '_blank'); },

        async cargarPedido() {
            if (!Licencia.permite()) return;
            const p = leerCodigoPedido(this.pegado);
            if (!p) { this.showNotification('Pegá el mensaje completo que te mandó el cliente.', 'warning'); return; }
            const pedidos = this.settings.pedidos || [];
            const codigo = codigoPedido(p);
            if (pedidos.some(x => x.codigo === codigo)) { this.showNotification('Ese pedido ya está cargado.', 'warning'); return; }
            const items = [];
            for (const [id, qty] of p.it) {
                const prod = this.products.find(x => x.id === id);
                if (!prod || !(Number(qty) > 0) || Number(qty) > 1000) { this.showNotification('El pedido tiene un producto que ya no está. Armalo a mano en la caja.', 'warning'); return; }
                items.push({ productId: id, name: prod.name, qty: Number(qty), price: Number(prod.retailPrice), kg: prod.tipo === 'kg' });
            }
            const total = Math.round(items.reduce((t, i) => t + i.price * i.qty, 0) * 100) / 100;
            await this.guardarAjuste('pedidos', [...pedidos, { id: Date.now(), num: String(p.o || '').slice(0, 6), nombre: String(p.n || 'Cliente').slice(0, 60), telefono: String(p.t || '').slice(0, 30), hora: String(p.h || '').slice(0, 20),
                items, total, totalCliente: Number(p.x) || 0, codigo, estado: 'nuevo', date: new Date().toISOString() }]);
            this.pegado = '';
        },
        async estadoPedido(pedido, estado, mas) {
            await this.guardarAjuste('pedidos', (this.settings.pedidos || []).map(p => p.id === pedido.id ? { ...p, ...mas, estado } : p));
        },
        nombrePuesto(p) { return Licencia.PUESTOS[p] || p; },
        verPago() { window.open('https://www.mercadopago.com.ar/activities', '_blank'); },
        // Los pedidos online se pagan antes: al confirmar el pago se registra la venta y se reserva la mercadería.
        async confirmarPedido(pedido) {
            // Un doble toque no puede registrar la venta dos veces.
            if (!Licencia.permite() || this._registrando || !this.hayStock(pedido)) return;
            this._registrando = true;
            try {
                // WhatsApp se abre antes de esperar: si no, el navegador lo bloquea.
                const n = numeroWa(pedido.telefono), ventana = n ? window.open('', '_blank') : null;
                const enlace = `https://wa.me/${n}?text=` + encodeURIComponent(`¡Hola ${pedido.nombre}! Recibimos tu pago. Tu pedido ${pedido.num} de ${this.settings.storeName} está confirmado. Te esperamos.`);
                const r = await this.avisarEstado(pedido, 'confirmado');
                // El mensaje sale solo si nadie lo resolvió antes (sin conexión, sale igual).
                const yaEstaba = !!r && !r.aplicado;
                if (ventana) { if (yaEstaba) ventana.close(); else ventana.location = enlace; }
                if (r && r.estado === 'cancelado') { await this.estadoPedido(pedido, 'cancelado'); this.showNotification('Ese pedido ya se canceló desde otro equipo.', 'warning'); return; }
                if (yaEstaba) this.showNotification(`Ese pedido ya lo confirmó ${Licencia.PUESTOS[r.por] || 'otro equipo'}: no se mandó otro mensaje.`, 'warning');
                if (r && r.por) await this.estadoPedido(pedido, pedido.estado, { por: r.por });
                if (await this.registrarVentaOnline(pedido)) {
                    await this.estadoPedido(pedido, 'confirmado', { cobrado: true });
                    if (pedido.web) await this.servidorTienda('registrado', { id: pedido.web });
                }
            } finally { this._registrando = false; }
        },
        async cancelarPedido(pedido) {
            if (!confirm(`¿Cancelar el pedido ${pedido.num} de ${pedido.nombre}?`)) return;
            const r = await this.avisarEstado(pedido, 'cancelado');
            if (r && !r.aplicado && r.estado !== 'cancelado') { this.showNotification('Ese pedido ya se confirmó desde otro equipo.', 'warning'); return; }
            await this.estadoPedido(pedido, 'cancelado', r && r.por ? { por: r.por } : undefined);
        },
        async entregarPedido(pedido) {
            if (!Licencia.permite() || this._registrando) return;
            this._registrando = true;
            try {
                // Pedidos confirmados antes de este cambio: todavía no tienen la venta registrada.
                if (!pedido.cobrado && !(this.hayStock(pedido) && await this.registrarVentaOnline(pedido))) return;
                await this.estadoPedido(pedido, 'entregado', { cobrado: true });
                await this.avisarEstado(pedido, 'entregado');
            } finally { this._registrando = false; }
        },
        // El número interno de un producto puede cambiar (copia restaurada, productos vueltos a cargar):
        // si no coincide con el nombre, manda el nombre.
        productoDelPedido(item) {
            const nombre = x => String(x || '').trim().split(/\s+/).join(' ').slice(0, 80);
            const porNumero = this.products.find(p => p.id === item.productId);
            if (porNumero && nombre(porNumero.name) === nombre(item.name)) return porNumero;
            return this.products.find(p => nombre(p.name) === nombre(item.name)) || porNumero;
        },
        hayStock(pedido) {
            for (const i of pedido.items) {
                const prod = this.productoDelPedido(i);
                if (!prod) { this.showNotification(`No encuentro "${i.name}" en tus productos.`, 'warning'); return false; }
                if (prod.tipo !== 'servicio' && Number(prod.stock) < i.qty) { this.showNotification(`No alcanza el stock de ${i.name}.`, 'warning'); return false; }
            }
            return true;
        },
        // No se toca el carrito que haya abierto en la caja.
        async registrarVentaOnline(pedido) {
            const lineas = pedido.items.map(i => ({ ...this.lineaDeVenta(this.productoDelPedido(i), i.qty), retailPrice: i.price }));
            const antes = { cart: this.cart, desc: this.cartDiscount, tipo: this.cartDiscountType, cliente: this.selectedCustomer, metodo: this.paymentMethod, pago: this.paidAmount, notas: this.checkoutNotes };
            const ventas = this.sales.length;
            this.cart = lineas; this.cartDiscount = 0; this.selectedCustomer = this.customers.find(c => c.name === 'Consumidor final') || null; this.paymentMethod = 'Mobile Pay'; this.paidAmount = this.cartTotal;
            this.checkoutNotes = `Pedido online ${pedido.num} · ${pedido.nombre} ${pedido.telefono}`.trim();
            await this.submitCheckout();
            const ok = this.sales.length > ventas;
            this.cart = antes.cart; this.cartDiscount = antes.desc; this.cartDiscountType = antes.tipo; this.selectedCustomer = antes.cliente;
            this.paymentMethod = antes.metodo; this.paidAmount = antes.pago; this.checkoutNotes = antes.notas;
            this.saveCartToStorage();
            return ok;
        },

        cobrarPorWhatsApp(c) {
            const alias = this.settings.tienda?.alias;
            if (!alias) { this.showNotification('Primero poné tu alias en "Pedidos online" → Mi tienda.', 'warning'); this.changeView('store'); return; }
            const texto = `¡Hola ${c.name}! Tu cuenta en ${this.settings.storeName} es de ${this.formatCurrency(this.deudaCliente(c))}. Podés transferir al alias ${alias} y mandarnos el comprobante. ¡Gracias!`;
            window.open(`https://wa.me/${numeroWa(c.phone === '-' ? '' : c.phone)}?text=` + encodeURIComponent(texto), '_blank');
        }
    }
};
