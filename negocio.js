// Fiado, proveedores con remitos y turnos con cierre de caja.
// Todo se guarda en "settings", así entra en la copia y no cambia la estructura de la base.
const centavos = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sumar = (lista, f) => centavos(lista.reduce((t, x) => t + (Number(f(x)) || 0), 0));
const nuevoId = () => Date.now() + Math.floor(Math.random() * 1000);
const sinProxy = (v) => JSON.parse(JSON.stringify(v));

// Formas de cobro de la caja, en el orden en que se muestran.
const FORMAS_COBRO = [['Cash', '💵 Efectivo'], ['Mobile Pay', '📲 Transferencia / QR'], ['Card', '💳 Tarjeta'], ['Fiado', '🤝 Fiado']];

const Negocio = {
    data() {
        return {
            cobroFiado: null,   // { cliente, monto, metodo }
            proveedorForm: null,
            remito: null,
            pagoProv: null,
            turnoForm: { nombre: 'Mañana', inicial: '' },
            merma: null,          // { productId, tipo, cantidad, devuelto }
            ventasMarcadas: [],
            soloOnline: false,
            verVentasViejas: false,
            pedidoProv: null,     // { dias, proveedorId, cant: { productId: texto } }
            volverACobrar: false,
            cierreFecha: '',
            cierreNombre: '',
            cierreAbierto: null,
            cierre: { contado: '', retiros: '' }
        };
    },

    computed: {
        proveedores() { return this.settings.proveedores || []; },
        remitosRecientes() { return [...(this.settings.remitos || [])].reverse().slice(0, 20); },
        turnoAbierto() { return (this.settings.turnos || []).find(t => !t.fin) || null; },
        turnosCerrados() { return (this.settings.turnos || []).filter(t => t.fin).reverse().slice(0, 30); },
        cuentaTurno() { return this.turnoAbierto ? this.calcularTurno(this.turnoAbierto, this.cierre.retiros) : null; },
        // Ventas arranca en cero después de cada cierre; las anteriores quedan en Cierres.
        ultimoCierre() { return (this.settings.turnos || []).reduce((u, t) => t.fin && t.fin > u ? t.fin : u, ''); },
        ventasVisibles() {
            const lista = this.verVentasViejas ? this.sales : this.sales.filter(s => s.date > this.ultimoCierre);
            return this.soloOnline ? lista.filter(s => this.pedidoOnline(s)) : lista;
        },
        // Un grupo por día (el día en que se abrió el turno), con la suma de todos sus turnos.
        diasCerrados() {
            const dias = new Map();
            for (const t of (this.settings.turnos || []).filter(t => t.fin).sort((a, b) => b.inicio.localeCompare(a.inicio))) {
                const fecha = new Date(t.inicio).toLocaleDateString('sv');
                if (!dias.has(fecha)) dias.set(fecha, []);
                dias.get(fecha).push(t);
            }
            const todos = this.settings.turnos || [];
            const fuera = v => v.status === 'completed' && !todos.some(t => this.esDelTurno(v, t, t.fin || '9999'));
            return [...dias].filter(([fecha]) => !this.cierreFecha || fecha === this.cierreFecha).map(([fecha, turnos]) => {
                const suma = f => sumar(turnos, f), sueltas = this.sales.filter(v => fuera(v) && new Date(v.date).toLocaleDateString('sv') === fecha);
                return { fecha, turnos, texto: new Date(fecha + 'T12:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
                    lista: turnos.filter(t => !this.cierreNombre || t.nombre === this.cierreNombre),
                    total: suma(t => t.cuenta.total), online: suma(t => t.cuenta.online || 0), cantidad: suma(t => t.cuenta.cantidad), efectivo: suma(t => t.cuenta.efectivo), transferencia: suma(t => t.cuenta.transferencia),
                    tarjeta: suma(t => t.cuenta.tarjeta), fiado: suma(t => t.cuenta.fiado), diferencia: suma(t => t.diferencia),
                    productos: this.productosDe(turnos), fueraCantidad: sueltas.length, fueraTotal: sumar(sueltas, v => v.total) };
            }).filter(d => d.lista.length).slice(0, 31);
        },
        onlinePeriodo() {
            const lista = this.getFilteredSalesForReports().filter(s => s.status === 'completed' && this.pedidoOnline(s));
            return { cantidad: lista.length, total: sumar(lista, s => s.total) };
        },
        mermasRecientes() { return [...(this.settings.mermas || [])].reverse().slice(0, 30); },
        mermasPeriodo() {
            const lista = (this.settings.mermas || []).filter(m => this.getFilteredSalesForReports([m]).length);
            return { perdido: sumar(lista.filter(m => m.tipo !== 'Devolución de cliente'), m => m.costo), devuelto: sumar(lista, m => m.devuelto), cantidad: lista.length };
        },
        totalFiado() { return sumar(this.customers, c => Math.max(0, this.deudaCliente(c))); },
        // Cómo entró la plata hoy, separando mostrador y tienda online.
        diaDeHoy() {
            const hoy = new Date().toDateString(), esHoy = x => new Date(x.date).toDateString() === hoy;
            const cuenta = this.porFormaDeCobro(this.sales.filter(esHoy));
            return { ...cuenta, cobrosFiado: sumar((this.settings.pagosFiado || []).filter(esHoy), p => p.amount) };
        },
        // Lo que el dueño tiene que mirar hoy, arriba del Resumen.
        pendientes() {
            const deben = this.customers.filter(c => this.deudaCliente(c) > 0);
            const acreedores = this.proveedores.filter(p => this.deudaProveedor(p.id) > 0);
            const cuantos = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
            const hoy = new Date().toDateString();
            const ventasOnline = this.sales.filter(v => v.status === 'completed' && this.pedidoOnline(v) && new Date(v.date).toDateString() === hoy)
                .sort((x, y) => new Date(y.date) - new Date(x.date));
            return [
                { titulo: '💵 En la caja debería haber', valor: this.turnoAbierto ? this.formatCurrency(this.calcularTurno(this.turnoAbierto, 0).esperado) : '—',
                  detalle: this.turnoAbierto ? 'Turno ' + this.turnoAbierto.nombre + ' abierto' : 'No hay turno abierto', boton: this.turnoAbierto ? 'Cerrar turno' : 'Abrir turno', vista: 'shifts' },
                { titulo: '🤝 Te deben de fiado', valor: this.formatCurrency(this.totalFiado),
                  detalle: deben.length ? deben.slice(0, 3).map(c => c.name).join(', ') + (deben.length > 3 ? ' y ' + (deben.length - 3) + ' más' : '') : 'Nadie te debe', boton: 'Cobrar', vista: 'customers' },
                { titulo: '🚚 Debés a proveedores', valor: this.formatCurrency(acreedores.reduce((t, p) => t + this.deudaProveedor(p.id), 0)),
                  detalle: acreedores.length ? cuantos(acreedores.length, 'proveedor', 'proveedores') : 'Estás al día', boton: 'Ver y pagar', vista: 'suppliers' },
                { titulo: '🛒 Vendido online hoy', valor: this.formatCurrency(sumar(ventasOnline, v => v.total)),
                  detalle: ventasOnline.length ? cuantos(ventasOnline.length, 'pedido vendido', 'pedidos vendidos') : 'Todavía no se vendió nada por la tienda', boton: 'Ver ventas', vista: 'sales',
                  lineas: ventasOnline.slice(0, 3).map(v => `${this.cuandoEntro(v)} · ${this.pedidoOnline(v).cliente.replace(/\s+\+?[\d\s()-]{6,}$/, '')} · ${this.formatCurrency(v.total)}`) }
            ];
        },
        remitoTotal() { return this.remito ? sumar(this.remito.items, i => i.cantidad * i.costo) : 0; },
        remitoCoincidencias() {
            const t = this.remito?.buscar?.trim();
            return t ? ordenarPorParecido(this.products.filter(p => p.tipo !== 'servicio'), t).slice(0, 6) : [];
        }
    },

    methods: {
        porFormaDeCobro(ventas) {
            const cobradas = ventas.filter(s => s.status === 'completed');
            const online = cobradas.filter(s => this.pedidoOnline(s)), local = cobradas.filter(s => !this.pedidoOnline(s));
            const de = (lista, forma) => sumar(lista.filter(s => s.paymentMethod === forma), s => s.total);
            return { filas: FORMAS_COBRO.map(([forma, nombre]) => ({ forma, nombre, local: de(local, forma), online: de(online, forma), total: de(cobradas, forma) })),
                local: sumar(local, s => s.total), online: sumar(online, s => s.total), total: sumar(cobradas, s => s.total) };
        },
        // Hora en que el pedido llegó a esta caja (si fue otro día, también la fecha).
        cuandoEntro(p) {
            const d = new Date(p.recibido || p.date);
            const hora = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
            return d.toDateString() === new Date().toDateString() ? hora : `${d.getDate()}/${d.getMonth() + 1} ${hora}`;
        },
        async guardarAjuste(key, valor) {
            const limpio = sinProxy(valor);
            await db.settings.put({ key, value: limpio });
            this.settings[key] = limpio;
        },

        // ── FIADO ──
        deudaCliente(c) {
            const debe = sumar(this.sales.filter(s => s.customerId === c.id && s.status === 'completed' && s.paymentMethod === 'Fiado'), s => s.total);
            const pago = sumar((this.settings.pagosFiado || []).filter(p => p.customerId === c.id), p => p.amount);
            return centavos(debe - pago);
        },
        abrirCobroFiado(c) { this.cobroFiado = { cliente: c, monto: this.deudaCliente(c), metodo: 'Cash' }; },
        async guardarCobroFiado() {
            if (!Licencia.permite()) return;
            const f = this.cobroFiado, monto = centavos(f.monto), deuda = this.deudaCliente(f.cliente);
            if (!(monto > 0) || monto > deuda) { this.showNotification(`Poné un monto entre 1 y ${this.formatCurrency(deuda)}.`, 'warning'); return; }
            await this.guardarAjuste('pagosFiado', [...(this.settings.pagosFiado || []), { id: nuevoId(), customerId: f.cliente.id, amount: monto, method: f.metodo, date: new Date().toISOString() }]);
            this.cobroFiado = null;
            this.showNotification('Pago anotado.', 'success');
        },

        // ── PROVEEDORES Y REMITOS ──
        nombreProveedor(id) { return this.proveedores.find(p => p.id === id)?.nombre || 'Proveedor borrado'; },
        deudaProveedor(id) {
            const debe = sumar((this.settings.remitos || []).filter(r => r.proveedorId === id), r => r.total);
            const pago = sumar((this.settings.pagosProveedor || []).filter(p => p.proveedorId === id), p => p.amount);
            return centavos(debe - pago);
        },
        abrirProveedor(p) { this.proveedorForm = p ? { ...p } : { id: null, nombre: '', telefono: '' }; },
        async guardarProveedor() {
            if (!Licencia.permite()) return;
            const f = this.proveedorForm, nombre = f.nombre.trim();
            if (!nombre) { this.showNotification('Poné el nombre del proveedor.', 'warning'); return; }
            const fila = { id: f.id || nuevoId(), nombre, telefono: f.telefono.trim() };
            await this.guardarAjuste('proveedores', f.id ? this.proveedores.map(p => p.id === f.id ? fila : p) : [...this.proveedores, fila]);
            this.proveedorForm = null;
        },
        async borrarProveedor(p) {
            if (!Licencia.permite()) return;
            if (this.deudaProveedor(p.id) > 0) { this.showNotification('Le debés plata a ese proveedor: anotá el pago antes de borrarlo.', 'warning'); return; }
            if (!confirm(`¿Borrar a ${p.nombre}? Sus remitos quedan guardados.`)) return;
            await this.guardarAjuste('proveedores', this.proveedores.filter(x => x.id !== p.id));
        },
        abrirRemito(proveedor) { this.remito = { proveedorId: proveedor.id, numero: '', buscar: '', items: [], pagado: '', metodo: 'Cash' }; },
        sumarAlRemito(p) {
            if (!this.remito.items.some(i => i.productId === p.id)) this.remito.items.push({ productId: p.id, name: p.name, cantidad: '', costo: p.costPrice || '', kg: p.tipo === 'kg' });
            this.remito.buscar = '';
        },
        // Enter o pistola en el buscador del remito: por código o el primer parecido.
        buscarEnRemito() {
            const t = this.remito.buscar.trim();
            const p = this.buscarPorCodigo(t) || this.remitoCoincidencias[0];
            if (p && p.tipo !== 'servicio') this.sumarAlRemito(p);
            else if (t) this.nuevoEnRemito();
        },
        // Producto que todavía no está: se carga en el mismo remito.
        nuevoEnRemito() {
            const t = this.remito.buscar.trim(), esCodigo = /^\d{8,14}$/.test(t);
            this.remito.items.push({ productId: 'nuevo-' + nuevoId(), nuevo: true, name: esCodigo ? '' : t, barcode: esCodigo ? t : '', precio: '', cantidad: '', costo: '', kg: false });
            this.remito.buscar = '';
        },
        async guardarRemito() {
            if (!Licencia.permite()) return;
            const r = this.remito;
            const items = r.items.map(i => ({ productId: i.productId, nuevo: !!i.nuevo, name: i.name.trim(), barcode: i.barcode || '', precio: centavos(i.precio), cantidad: Number(i.cantidad), costo: centavos(i.costo), kg: i.kg }));
            if (items.some(i => i.nuevo && (!i.name || !(i.precio > 0)))) { this.showNotification('A los productos nuevos poneles nombre y precio de venta.', 'warning'); return; }
            if (!items.length) { this.showNotification('Sumá al menos un producto.', 'warning'); return; }
            if (items.some(i => !(i.cantidad > 0) || i.cantidad > 100000 || (!i.kg && !Number.isInteger(i.cantidad)) || !(i.costo >= 0))) { this.showNotification('Revisá las cantidades y los costos.', 'warning'); return; }
            const total = sumar(items, i => i.cantidad * i.costo), pagado = centavos(r.pagado);
            if (pagado < 0 || pagado > total) { this.showNotification('Lo pagado no puede ser más que el total.', 'warning'); return; }
            for (const [n, i] of items.entries()) {
                if (i.nuevo) {
                    i.productId = await db.products.add({ name: i.name, sku: `REM-${Date.now().toString().slice(-6)}-${n + 1}`, barcode: i.barcode, category: 'Varios', tipo: i.kg ? 'kg' : '', costPrice: i.costo, retailPrice: i.precio, stock: i.cantidad, reorderPoint: 5, image: '', status: 'active', description: '' });
                    continue;
                }
                const prod = this.products.find(p => p.id === i.productId);
                if (prod) await db.products.update(prod.id, { stock: Math.round((Number(prod.stock) + i.cantidad) * 1000) / 1000, costPrice: i.costo || prod.costPrice });
            }
            const fecha = new Date().toISOString();
            await this.guardarAjuste('remitos', [...(this.settings.remitos || []), { id: nuevoId(), proveedorId: r.proveedorId, numero: r.numero.trim(), date: fecha, items, total }]);
            if (pagado > 0) await this.guardarAjuste('pagosProveedor', [...(this.settings.pagosProveedor || []), { id: nuevoId(), proveedorId: r.proveedorId, amount: pagado, method: r.metodo, date: fecha }]);
            this.remito = null;
            await this.loadAllData();
            this.showNotification('Remito cargado: se sumó el stock.', 'success');
        },
        abrirPagoProveedor(p) { this.pagoProv = { proveedor: p, monto: this.deudaProveedor(p.id), metodo: 'Cash' }; },
        async guardarPagoProveedor() {
            if (!Licencia.permite()) return;
            const f = this.pagoProv, monto = centavos(f.monto), deuda = this.deudaProveedor(f.proveedor.id);
            if (!(monto > 0) || monto > deuda) { this.showNotification(`Poné un monto entre 1 y ${this.formatCurrency(deuda)}.`, 'warning'); return; }
            await this.guardarAjuste('pagosProveedor', [...(this.settings.pagosProveedor || []), { id: nuevoId(), proveedorId: f.proveedor.id, amount: monto, method: f.metodo, date: new Date().toISOString() }]);
            this.pagoProv = null;
            this.showNotification('Pago anotado.', 'success');
        },

        // ── TURNOS Y CIERRE DE CAJA ──
        // Lo online cobrado con la caja cerrada cuenta en el turno siguiente.
        esDelTurno(v, t, hasta = t.fin) {
            if (v.date >= t.inicio && v.date <= hasta) return true;
            return !!t.desdeOnline && v.date > t.desdeOnline && v.date < t.inicio && !!this.pedidoOnline(v);
        },
        calcularTurno(t, retiros) {
            const hasta = t.fin || new Date().toISOString();
            const enTurno = (x) => x.date >= t.inicio && x.date <= hasta;
            const ventas = this.sales.filter(s => s.status === 'completed' && this.esDelTurno(s, t, hasta));
            const por = (m) => sumar(ventas.filter(s => s.paymentMethod === m), s => s.total);
            const cobros = sumar((this.settings.pagosFiado || []).filter(p => enTurno(p) && p.method === 'Cash'), p => p.amount);
            const proveedores = sumar((this.settings.pagosProveedor || []).filter(p => enTurno(p) && p.method === 'Cash'), p => p.amount);
            const efectivo = por('Cash'), sacado = centavos(retiros);
            const devoluciones = sumar((this.settings.mermas || []).filter(enTurno), m => m.devuelto);
            return { cantidad: ventas.length, total: sumar(ventas, s => s.total), online: this.porFormaDeCobro(ventas).online, inicial: Number(t.inicial) || 0, efectivo, transferencia: por('Mobile Pay'), tarjeta: por('Card'), fiado: por('Fiado'), cobros, proveedores, devoluciones, retiros: sacado,
                     esperado: centavos(Number(t.inicial) + efectivo + cobros - proveedores - devoluciones - sacado) };
        },
        // El fondo es fijo: el turno nuevo viene con el mismo monto que el anterior y se puede cambiar.
        cargarFondo() {
            if (this.turnoAbierto || this.turnoForm.inicial !== '') return;
            const ultimo = (this.settings.turnos || []).filter(t => t.fin).at(-1);
            if (ultimo) this.turnoForm.inicial = ultimo.inicial || 0;
        },
        async abrirTurno() {
            if (!Licencia.permite() || this.turnoAbierto) return;
            const inicial = centavos(this.turnoForm.inicial);
            const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
            const desdeOnline = this.ultimoCierre || hoy.toISOString();
            await this.guardarAjuste('turnos', [...(this.settings.turnos || []), { id: nuevoId(), desdeOnline, nombre: this.turnoForm.nombre, cajero: this.activeCashier?.name || 'Encargado', inicio: new Date().toISOString(), fin: null, inicial }]);
            this.turnoForm.inicial = '';
            this.showNotification('Turno abierto.', 'success');
            if (this.volverACobrar) { this.volverACobrar = false; this.changeView('register'); if (this.cart.length) this.openCheckout(); }
        },
        async cerrarTurno() {
            if (!Licencia.permite() || !this.turnoAbierto) return;
            if (this.cierre.contado === '' || !(Number(this.cierre.contado) >= 0)) { this.showNotification('Contá la plata de la caja y escribí cuánto hay.', 'warning'); return; }
            const t = { ...this.turnoAbierto, fin: new Date().toISOString() };
            const cuenta = this.calcularTurno(t, this.cierre.retiros), contado = centavos(this.cierre.contado);
            if (cuenta.retiros > 0 && cuenta.esperado < 0) { this.showNotification('Sacaste más plata de la que había en la caja. Revisá el importe.', 'warning'); return; }
            await this.guardarAjuste('turnos', (this.settings.turnos || []).map(x => x.id === t.id ? { ...t, contado, cuenta, diferencia: centavos(contado - cuenta.esperado) } : x));
            this.cierre = { contado: '', retiros: '' };
            this.turnoForm.inicial = t.inicial;
            this.showNotification('Turno cerrado.', 'success');
            const cerrado = this.settings.turnos.find(x => x.id === t.id);
            if (!DEMO && this.settings.copiaAuto !== false) this.descargarResumen(cerrado);
            await this.copiaAutomatica(true);
        },
        // Las ventas de la tienda se reconocen por la nota que se les pone al entregar (sirve también para las ya hechas)
        pedidoOnline(sale) {
            const m = /^Pedido online (\S+) · (.*)$/.exec(sale.notes || '');
            return m ? { num: m[1], cliente: m[2] } : null;
        },

        // Borrar o reabrir un turno: solo con la clave del dueño
        async borrarTurno(t) {
            if (!this.desbloqueado) { this.pedirClave(() => this.borrarTurno(t)); return; }
            if (!confirm(`¿Borrar el turno ${t.nombre} del ${this.formatDateTime(t.inicio)}? No se puede deshacer.`)) return;
            await this.guardarAjuste('turnos', (this.settings.turnos || []).filter(x => x.id !== t.id));
            this.showNotification('Turno borrado.', 'success');
        },
        async reabrirTurno(t) {
            if (!this.desbloqueado) { this.pedirClave(() => this.reabrirTurno(t)); return; }
            if (this.turnoAbierto) { this.showNotification('Primero cerrá el turno que está abierto.', 'warning'); return; }
            if (!confirm(`¿Reabrir el turno ${t.nombre}? Vas a tener que cerrarlo y contar de nuevo.`)) return;
            const { cuenta, contado, diferencia, ...abierto } = t;
            await this.guardarAjuste('turnos', (this.settings.turnos || []).map(x => x.id === t.id ? { ...abierto, fin: null } : x));
        },

        async borrarVentas() {
            if (!this.ventasMarcadas.length) return;
            if (!this.desbloqueado) { this.pedirClave(() => this.borrarVentas()); return; }
            if (!confirm(`Vas a borrar ${this.ventasMarcadas.length} ventas. No vuelve el stock (para eso anulalas antes) y si eran fiadas se borra la deuda. No se puede deshacer. ¿Seguir?`)) return;
            await db.sales.bulkDelete([...this.ventasMarcadas]);
            this.ventasMarcadas = [];
            this.broadcastSync('DATA_CHANGED');
            await this.loadAllData();
            this.showNotification('Ventas borradas.', 'success');
        },

        // ── MERMA Y DEVOLUCIONES ──
        abrirMerma() { this.merma = { productId: '', tipo: 'Vencido', cantidad: '', devuelto: '' }; },
        async guardarMerma() {
            if (!Licencia.permite()) return;
            const f = this.merma, prod = this.products.find(p => p.id === f.productId), cantidad = Number(f.cantidad);
            const delCliente = f.tipo === 'Devolución de cliente';
            if (!prod) { this.showNotification('Elegí el producto.', 'warning'); return; }
            if (!(cantidad > 0) || (prod.tipo !== 'kg' && !Number.isInteger(cantidad))) { this.showNotification('Revisá la cantidad.', 'warning'); return; }
            if (!delCliente && cantidad > Number(prod.stock)) { this.showNotification(`Solo tenés ${prod.stock} en stock.`, 'warning'); return; }
            const devuelto = delCliente ? centavos(f.devuelto) : 0;
            if (devuelto < 0) { this.showNotification('La plata devuelta no puede ser negativa.', 'warning'); return; }
            await db.products.update(prod.id, { stock: Math.round((Number(prod.stock) + (delCliente ? cantidad : -cantidad)) * 1000) / 1000 });
            await this.guardarAjuste('mermas', [...(this.settings.mermas || []), { id: nuevoId(), date: new Date().toISOString(), productId: prod.id, name: prod.name, tipo: f.tipo, cantidad, costo: centavos(cantidad * (Number(prod.costPrice) || 0)), devuelto, cajero: this.activeCashier?.name || 'Encargado' }]);
            this.merma = null;
            this.broadcastSync('DATA_CHANGED');
            await this.loadAllData();
            this.showNotification('Anotado: se ajustó el stock.', 'success');
        },

        // Qué pedir: lo que se vendió en esos días y no alcanza con el stock, más lo que está por acabarse.
        listaPedido() {
            const f = this.pedidoProv;
            if (!f) return [];
            const desde = new Date(Date.now() - f.dias * 864e5).toISOString(), vendido = new Map(), alguna = new Set();
            for (const v of this.sales) if (v.status === 'completed') for (const i of v.items || []) {
                alguna.add(i.productId);
                if (v.date >= desde) vendido.set(i.productId, (vendido.get(i.productId) || 0) + Number(i.qty));
            }
            const suyos = f.proveedorId && new Set((this.settings.remitos || []).filter(r => r.proveedorId === f.proveedorId).flatMap(r => r.items.map(i => i.productId)));
            return this.products.filter(p => p.tipo !== 'servicio' && (!suyos || suyos.has(p.id))).map(p => {
                const kg = p.tipo === 'kg', stock = Number(p.stock) || 0, salio = Math.round((vendido.get(p.id) || 0) * 1000) / 1000;
                const poco = alguna.has(p.id) && stock <= (Number(p.reorderPoint) || 0);
                let falta = Math.max(salio - stock, poco ? Math.max((Number(p.reorderPoint) || 0) - stock, 1) : 0, 0);
                falta = kg ? Math.ceil(falta * 10 - 1e-6) / 10 : Math.ceil(falta - 1e-6);
                return { id: p.id, name: p.name, kg, stock, salio, pedir: f.cant[p.id] ?? falta, sugerido: falta };
            }).filter(x => x.sugerido > 0).sort((a, b) => b.salio - a.salio);
        },
        abrirListaPedido() { this.pedidoProv = this.pedidoProv ? null : { dias: 7, proveedorId: '', cant: {} }; },
        aPedir() { return this.listaPedido().filter(x => Number(x.pedir) > 0); },
        mandarPedido() {
            const lista = this.aPedir(), prov = this.proveedores.find(p => p.id === this.pedidoProv.proveedorId);
            if (!lista.length) { this.showNotification('No hay nada para pedir.', 'warning'); return; }
            const texto = `¡Hola! Pedido de ${this.settings.storeName}:\n` + lista.map(x => `- ${String(x.pedir).replace('.', ',')} ${x.kg ? 'kg' : 'x'} ${x.name}`).join('\n');
            window.open(`https://wa.me/${prov?.telefono ? numeroWa(prov.telefono) : ''}?text=` + encodeURIComponent(texto), '_blank');
        },
        bajarPedido() {
            const lista = this.aPedir();
            if (!lista.length) { this.showNotification('No hay nada para pedir.', 'warning'); return; }
            const txt = t => { let s = String(t ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }, num = n => String(Number(n) || 0).replace('.', ',');
            const filas = [['Producto', 'Pedir', 'Unidad', 'Vendido', 'Stock actual'].map(txt), ...lista.map(x => [txt(x.name), num(x.pedir), txt(x.kg ? 'kg' : 'unidades'), num(x.salio), num(x.stock)])];
            const url = URL.createObjectURL(new Blob(['\ufeff' + filas.map(f => f.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
            const a = document.createElement('a');
            a.href = url; a.download = `pedido_proveedor_${new Date().toLocaleDateString('sv')}.csv`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        ventasDe(turnos) { return this.sales.filter(v => v.status === 'completed' && turnos.some(t => this.esDelTurno(v, t))); },
        productosDe(turnos) {
            const m = new Map();
            for (const v of this.ventasDe(turnos)) for (const i of v.items || []) {
                const p = m.get(i.productId ?? i.name) || { name: i.name, kg: i.tipo === 'kg', cant: 0, total: 0 };
                p.cant = Math.round((p.cant + Number(i.qty)) * 1000) / 1000; p.total = centavos(p.total + (Number(i.total) || 0));
                m.set(i.productId ?? i.name, p);
            }
            return [...m.values()].sort((a, b) => b.total - a.total);
        },
        verCierre(id) { this.cierreAbierto = this.cierreAbierto === id ? null : id; },
        textoDiferencia(d) { return d === 0 ? 'Caja justa' : d > 0 ? 'Sobran ' + this.formatCurrency(d) : 'Faltan ' + this.formatCurrency(-d); }
    }
};
