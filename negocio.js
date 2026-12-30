// Fiado, proveedores con remitos y turnos con cierre de caja.
// Todo se guarda en "settings", así entra en la copia y no cambia la estructura de la base.
const centavos = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sumar = (lista, f) => centavos(lista.reduce((t, x) => t + (Number(f(x)) || 0), 0));
const nuevoId = () => Date.now() + Math.floor(Math.random() * 1000);
const sinProxy = (v) => JSON.parse(JSON.stringify(v));

const Negocio = {
    data() {
        return {
            cobroFiado: null,   // { cliente, monto, metodo }
            proveedorForm: null,
            remito: null,
            pagoProv: null,
            turnoForm: { nombre: 'Mañana', inicial: '' },
            cierre: { contado: '', retiros: '' }
        };
    },

    computed: {
        proveedores() { return this.settings.proveedores || []; },
        remitosRecientes() { return [...(this.settings.remitos || [])].reverse().slice(0, 20); },
        turnoAbierto() { return (this.settings.turnos || []).find(t => !t.fin) || null; },
        turnosCerrados() { return (this.settings.turnos || []).filter(t => t.fin).reverse().slice(0, 30); },
        cuentaTurno() { return this.turnoAbierto ? this.calcularTurno(this.turnoAbierto, this.cierre.retiros) : null; },
        totalFiado() { return sumar(this.customers, c => Math.max(0, this.deudaCliente(c))); },
        remitoTotal() { return this.remito ? sumar(this.remito.items, i => i.cantidad * i.costo) : 0; },
        remitoCoincidencias() {
            const t = this.remito?.buscar?.trim();
            return t ? ordenarPorParecido(this.products.filter(p => p.tipo !== 'servicio'), t).slice(0, 6) : [];
        }
    },

    methods: {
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
        calcularTurno(t, retiros) {
            const hasta = t.fin || new Date().toISOString();
            const enTurno = (x) => x.date >= t.inicio && x.date <= hasta;
            const ventas = this.sales.filter(s => s.status === 'completed' && enTurno(s));
            const por = (m) => sumar(ventas.filter(s => s.paymentMethod === m), s => s.total);
            const cobros = sumar((this.settings.pagosFiado || []).filter(p => enTurno(p) && p.method === 'Cash'), p => p.amount);
            const proveedores = sumar((this.settings.pagosProveedor || []).filter(p => enTurno(p) && p.method === 'Cash'), p => p.amount);
            const efectivo = por('Cash'), sacado = centavos(retiros);
            return { cantidad: ventas.length, total: sumar(ventas, s => s.total), efectivo, transferencia: por('Mobile Pay'), tarjeta: por('Card'), fiado: por('Fiado'), cobros, proveedores, retiros: sacado,
                     esperado: centavos(Number(t.inicial) + efectivo + cobros - proveedores - sacado) };
        },
        async abrirTurno() {
            if (!Licencia.permite() || this.turnoAbierto) return;
            const inicial = centavos(this.turnoForm.inicial);
            await this.guardarAjuste('turnos', [...(this.settings.turnos || []), { id: nuevoId(), nombre: this.turnoForm.nombre, cajero: this.activeCashier?.name || 'Encargado', inicio: new Date().toISOString(), fin: null, inicial }]);
            this.turnoForm.inicial = '';
            this.showNotification('Turno abierto.', 'success');
        },
        async cerrarTurno() {
            if (!Licencia.permite() || !this.turnoAbierto) return;
            if (this.cierre.contado === '' || !(Number(this.cierre.contado) >= 0)) { this.showNotification('Contá la plata de la caja y escribí cuánto hay.', 'warning'); return; }
            const t = { ...this.turnoAbierto, fin: new Date().toISOString() };
            const cuenta = this.calcularTurno(t, this.cierre.retiros), contado = centavos(this.cierre.contado);
            if (cuenta.retiros > 0 && cuenta.esperado < 0) { this.showNotification('Sacaste más plata de la que había en la caja. Revisá el importe.', 'warning'); return; }
            await this.guardarAjuste('turnos', (this.settings.turnos || []).map(x => x.id === t.id ? { ...t, contado, cuenta, diferencia: centavos(contado - cuenta.esperado) } : x));
            this.cierre = { contado: '', retiros: '' };
            this.showNotification('Turno cerrado.', 'success');
        },
        textoDiferencia(d) { return d === 0 ? 'Caja justa' : d > 0 ? 'Sobran ' + this.formatCurrency(d) : 'Faltan ' + this.formatCurrency(-d); }
    }
};
