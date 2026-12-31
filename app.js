// Puntaje de parecido entre lo escrito y un producto (0 = no coincide)
const sinAcentos = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function casiIgual(a, b) { // admite una letra mal, de más, de menos o dos cambiadas
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) ||
        (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
function puntajeBusqueda(p, texto) {
    const q = sinAcentos(texto).trim();
    if (!q) return 1;
    const nombre = sinAcentos(p.name), codigo = sinAcentos(p.sku);
    if (codigo === q || p.barcode === q) return 100;
    if (nombre.startsWith(q)) return 90;
    const palabras = nombre.split(/[^a-z0-9]+/).filter(Boolean);
    if (palabras.some(w => w.startsWith(q))) return 80;
    if (nombre.includes(q)) return 70;
    if (codigo.includes(q) || (p.barcode && p.barcode.includes(q))) return 60;
    const partes = q.split(/\s+/);
    if (partes.every(t => palabras.some(w => w.startsWith(t)))) return 50;
    if (partes.every(t => t.length > 2 && palabras.some(w => casiIgual(t, w) || casiIgual(t, w.slice(0, t.length))))) return 30;
    if (sinAcentos(p.category).startsWith(q)) return 20;
    return 0;
}
// Venta por unidad (lo de siempre), por kilo (acepta 0,750) o servicio (sin stock)
const porKilo = (p) => !!p && p.tipo === 'kg';
const esServicio = (p) => !!p && p.tipo === 'servicio';
const redondear = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
const enKilos = (n) => redondear(Number(n) || 0).toLocaleString('es-AR');
// Listas para arrancar según el rubro. Van sin precio: lo pone el comerciante.
const LISTAS_RUBRO = [
    { id: 'verduleria', nombre: 'Verdulería', categoria: 'Verdulería', tipo: 'kg', items: ['Papa', 'Batata', 'Cebolla', 'Tomate', 'Lechuga', 'Zanahoria', 'Zapallo', 'Zapallito', 'Morrón', 'Berenjena', 'Acelga', 'Manzana', 'Banana', 'Naranja', 'Mandarina', 'Limón', 'Pera', 'Uva'] },
    { id: 'carniceria', nombre: 'Carnicería', categoria: 'Carnicería', tipo: 'kg', items: ['Asado', 'Asado del centro', 'Falda', 'Vacío', 'Matambre', 'Entraña', 'Bife de chorizo', 'Bife angosto', 'Bife ancho', 'Ojo de bife', 'Costeleta', 'T-bone', 'Lomo', 'Cuadril', 'Colita de cuadril', 'Tapa de cuadril', 'Picaña', 'Nalga', 'Tapa de nalga', 'Bola de lomo', 'Cuadrada', 'Peceto', 'Tapa de asado', 'Paleta', 'Marucha', 'Aguja', 'Roast beef', 'Azotillo', 'Cogote', 'Pecho', 'Tortuguita', 'Garrón', 'Osobuco', 'Carnaza', 'Rabo', 'Carne picada', 'Carne picada especial', 'Milanesa de nalga', 'Milanesa de bola de lomo', 'Milanesa preparada', 'Milanesa de pollo', 'Hamburguesas', 'Albóndigas', 'Matambre arrollado', 'Arrollado de carne', 'Chorizo', 'Salchicha parrillera', 'Morcilla', 'Mollejas', 'Chinchulines', 'Riñón', 'Hígado', 'Corazón', 'Lengua', 'Mondongo', 'Seso', 'Bondiola de cerdo', 'Pechito de cerdo', 'Carré de cerdo', 'Matambre de cerdo', 'Solomillo de cerdo', 'Costeleta de cerdo', 'Pernil de cerdo', 'Pollo entero', 'Pata muslo', 'Suprema', 'Alitas'] },
    { id: 'polleria', nombre: 'Pollería', categoria: 'Pollería', tipo: 'kg', items: ['Pollo entero', 'Pollo trozado', 'Pata muslo', 'Pata', 'Muslo', 'Pechuga con hueso', 'Suprema', 'Alitas', 'Carcaza', 'Menudos', 'Hígado de pollo', 'Milanesa de pollo', 'Milanesa de suprema rellena', 'Hamburguesas de pollo', 'Medallones de pollo', 'Nuggets', 'Arrollado de pollo', 'Chorizo de pollo', 'u:Maple de huevos'] },
    { id: 'gomeria', nombre: 'Gomería', categoria: 'Gomería', tipo: 'servicio', items: ['Parche', 'Emparchado sin cámara', 'Balanceo', 'Alineación', 'Cambio de cubierta', 'Rotación de cubiertas', 'Colocación de válvula', 'Reparación de llanta'] },
    { id: 'kiosco', nombre: 'Kiosco', categoria: 'Golosinas', tipo: '', items: ['Alfajor simple', 'Alfajor triple', 'Chocolate', 'Caramelos', 'Chicles', 'Chupetín', 'Turrón', 'Gomitas'] },
    { id: 'almacen', nombre: 'Almacén / despensa', categoria: 'Almacén', tipo: '', items: ['Fideos', 'Arroz', 'Harina', 'Azúcar', 'Aceite', 'Yerba', 'Café', 'Té', 'Sal', 'Puré de tomate', 'Atún', 'Arvejas', 'Leche', 'Manteca', 'Huevos'] },
    { id: 'panaderia', nombre: 'Panadería', categoria: 'Panadería', tipo: 'kg', items: ['Pan francés', 'Pan de campo', 'Mignon', 'Figazas', 'Galleta marinera', 'Bizcochos de grasa', 'Masas secas', 'Pan rallado', 'u:Factura', 'u:Medialuna', 'u:Prepizza', 'u:Torta frita', 'u:Budín', 'u:Pan dulce', 'u:Torta'] },
    { id: 'fiambreria', nombre: 'Fiambrería', categoria: 'Fiambres y quesos', tipo: 'kg', items: ['Jamón cocido', 'Jamón crudo', 'Paleta cocida', 'Salame', 'Mortadela', 'Queso cremoso', 'Queso barra', 'Queso rallado', 'Aceitunas'] },
    { id: 'rotiseria', nombre: 'Rotisería', categoria: 'Comidas', tipo: '', items: ['Empanada', 'Pizza muzzarella', 'Milanesa al plato', 'Tarta', 'Pollo al spiedo', 'Porción de papas fritas', 'Sándwich de milanesa', 'kg:Ensalada'] },
    { id: 'dietetica', nombre: 'Dietética', categoria: 'Dietética', tipo: 'kg', items: ['Avena', 'Granola', 'Almendras', 'Nueces', 'Maní', 'Pasas de uva', 'Semillas de chía', 'Semillas de lino', 'Harina integral', 'Lentejas', 'Garbanzos'] },
    { id: 'heladeria', nombre: 'Heladería', categoria: 'Helados', tipo: '', items: ['Cucurucho', 'Vasito', 'Palito', 'Postre helado', 'kg:Helado por kilo'] },
    { id: 'libreria', nombre: 'Librería', categoria: 'Librería', tipo: '', items: ['Cuaderno', 'Carpeta', 'Birome', 'Lápiz', 'Goma', 'Regla', 'Resaltador', 'Cartulina', 'Fotocopia'] },
    { id: 'ferreteria', nombre: 'Ferretería', categoria: 'Ferretería', tipo: '', items: ['Lámpara LED', 'Cinta aisladora', 'Enchufe', 'Pegamento', 'Candado', 'Teflón', 'Pilas', 'kg:Clavos', 'kg:Tornillos'] },
    { id: 'forrajeria', nombre: 'Forrajería / mascotas', categoria: 'Mascotas', tipo: 'kg', items: ['Alimento para perro', 'Alimento para gato', 'Maíz', 'Alimento para aves', 'u:Piedras sanitarias', 'u:Collar'] },
    { id: 'perfumeria', nombre: 'Perfumería y limpieza', categoria: 'Limpieza', tipo: '', items: ['Lavandina', 'Detergente', 'Jabón en polvo', 'Suavizante', 'Desodorante de piso', 'Shampoo', 'Jabón de tocador', 'Pasta dental', 'Papel higiénico'] },
    { id: 'lubricentro', nombre: 'Lubricentro', categoria: 'Lubricentro', tipo: '', items: ['Aceite de motor', 'Filtro de aceite', 'Filtro de aire', 'Filtro de combustible', 'Líquido refrigerante', 's:Cambio de aceite', 's:Cambio de filtros'] },
    { id: 'peluqueria', nombre: 'Peluquería / barbería', categoria: 'Peluquería', tipo: 'servicio', items: ['Corte de pelo', 'Barba', 'Corte y barba', 'Color', 'Lavado y peinado'] },
];
// Cuántas unidades entran y cómo quedan stock y costo
function calcularIngreso(producto, f) {
    const porCaja = f.modo === 'caja';
    const cajas = Number(f.cajas), porUnaCaja = Number(f.porCaja), sueltas = Number(f.unidades);
    const unidades = porCaja ? cajas * porUnaCaja : sueltas;
    const entero = (n) => porKilo(producto) ? n > 0 : Number.isInteger(n) && n > 0;
    const valido = porCaja ? Number.isInteger(cajas) && cajas > 0 && entero(porUnaCaja) : entero(sueltas);
    const costo = Number(f.costo) > 0 ? (porCaja ? Number(f.costo) / porUnaCaja : Number(f.costo)) : (producto ? producto.costPrice : 0);
    return { valido, unidades: valido ? unidades : 0, stock: redondear((producto ? Number(producto.stock) : 0) + (valido ? unidades : 0)), costPrice: Math.round(costo * 100) / 100 };
}
function ordenarPorParecido(lista, texto) {
    return lista.map(p => [puntajeBusqueda(p, texto), p]).filter(x => x[0] > 0)
        .sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name, 'es')).map(x => x[1]);
}
const { createApp, ref, reactive, onMounted, computed, watch, nextTick } = Vue;

createApp({
    mixins: [Negocio, Tienda],
    setup() {
        // Multi-tab sync channel (BroadcastChannel API)
        let syncChannel = null;
        try {
            if (typeof BroadcastChannel !== 'undefined') {
                syncChannel = new BroadcastChannel(PREF + 'apex-pos-sync');
            }
        } catch (e) { /* BroadcastChannel not supported */ }

        return { syncChannel };
    },

    data() {
        let visto = false;
        try { visto = localStorage.getItem(PREF + 'kiosco_tutorial') === 'visto'; } catch (e) {}
        return {
            demo: DEMO,
            sugerenciaActiva: 0,
            ingreso: null,
            personalizar: null,
            dueno: null,
            aviso: null,
            desbloqueado: false,
            tutorialPaso: visto ? null : 0,
            tutorialPasos: [
                { titulo: "¡Hola! Así se vende", texto: "Entrá a \"Caja\". Escribí el nombre del producto y tocalo para sumarlo a la venta. Con + y − cambiás la cantidad, y podés sacarlo." },
                { titulo: "El buscador y la cámara", texto: "Con dos o tres letras ya te sugiere. También podés tocar el botón verde \"📷 Escáner\" (o usar una pistola lectora). Si el código es nuevo, lo cargás una sola vez y después entra solo." },
                { titulo: "Descuento y venta en espera", texto: "En la venta podés hacer un descuento en porcentaje o en pesos. Si el cliente se olvidó algo, guardá la venta en espera y retomala después." },
                { titulo: "Cómo se cobra", texto: "Elegí el cliente (opcional), tocá \"COBRAR\", elegí Efectivo, Transferencia/QR o Débito/Crédito y confirmá. En efectivo te calcula el vuelto. Después podés imprimir el ticket. En el ticket, \"✏️ Editar datos\" cambia el nombre del local, quién atendió, la dirección, el teléfono y el mensaje. El IVA ya está dentro de tus precios: si sos responsable inscripto poné el porcentaje en Configuración (o en cada producto) y el ticket separa cuánto es IVA; si sos monotributista, dejá 0." },
                { titulo: "Lo de hoy", texto: "Arriba del \"Resumen\" ves cómo entró la plata hoy (local y online, por forma de cobro), cuánto debería haber en la caja, cuánto te deben de fiado, cuánto debés a proveedores y los pedidos online sin atender. Cada cuadro tiene su botón." },
                { titulo: "Ventas hechas", texto: "En \"Ventas\" ves cada venta con el producto, su código y la foto. El ojo muestra el ticket, la flecha anula la venta y \"Bajar planilla\" la guarda para Excel." },
                { titulo: "Tus productos", texto: "En \"Productos\" tocá el lápiz para poner tu precio y stock, o \"Cargar producto\" para uno nuevo. En la ficha tenés \"📷 Sacar foto\" (abre la cámara), \"Elegir de fotos\" y \"📷 Escáner\" para el código. Si en la caja escaneás un código nuevo, ahí mismo le sacás la foto y queda cargado con ella. El tacho lo borra. Los que vienen cargados son de ejemplo." },
                { titulo: "Lo que hay que reponer", texto: "Lo que se está por acabar aparece primero, en rojo. Tocá \"+ Reponer\" y el rojo se va al cargar la mercadería. Doble clic (o doble toque) sobre el producto saca el aviso sin reponer. La campanita también te lo muestra." },
                { titulo: "Cuando llega mercadería", texto: "En \"Productos\" tocá \"📷 Escáner\". Si ya lo cargaste, aparece con su nombre y precio: poné solo cuántas entran. Si algo cambió, lo corregís ahí. La primera vez que cargues por caja, la caja recuerda cuántas trae. También podés usar \"Ingresar mercadería\"." },
                { titulo: "Por kilo y servicios", texto: "Al cargar un producto elegí \"Cómo se vende\": por unidad, por kilo o servicio. Los de kilo te piden el peso al venderlos (ej.: 0,750). Los servicios no llevan stock. Debajo de la lista de \"Productos\" hay listas para verdulería, carnicería, pollería y gomería." },
                { titulo: "Muchos productos juntos", texto: "En \"Productos\" podés crear categorías, cargar muchos productos desde una planilla y bajar la lista." },
                { titulo: "Tus clientes", texto: "En \"Clientes\" guardás sus datos. Suman 1 punto por cada peso, y \"Mis mejores clientes\" te muestra a quién premiar." },
                { titulo: "Gastos y resumen", texto: "En \"Gastos\" anotá proveedores, alquiler o servicios. En \"Resumen\" ves cuánto vendiste y ganaste por fecha, y lo podés bajar para Excel." },
                { titulo: "Fiado", texto: "Elegí el cliente en la venta, tocá \"COBRAR\" y después \"Fiado\". En \"Clientes\" ves cuánto debe cada uno y con \"Cobrar deuda\" anotás lo que te paga, todo o una parte." },
                { titulo: "Proveedores y remitos", texto: "En \"Proveedores\" cargás quién te trae la mercadería. Con \"Cargar remito\" sumás los productos (escribí el nombre o escaneá), la cantidad y el costo: el stock se suma solo y queda lo que le debés." },
                { titulo: "Turnos y cierre de caja", texto: "En \"Turnos\" abrís el turno (mañana, tarde o noche) con la plata que hay en la caja. Al terminar contás la plata y \"Cerrar turno\" te dice si está justa, sobra o falta. Sirve para kioscos 24 horas." },
                { titulo: "Pedidos online", texto: "En \"Pedidos online\" poné el WhatsApp del local y tu alias y tocá \"Crear mi tienda\". Mandá el enlace a tus clientes. El pedido te llega por WhatsApp: copiá el mensaje entero, pegalo en \"Cargar pedido\". Los pedidos online se pagan antes, por transferencia: cuando veas la plata tocá \"Entró la plata: confirmar y avisar\" (ahí se registra la venta y se descuenta el stock). Cuando lo retira, tocá \"Entregado\". Para devolver uno ya pagado, anulá la venta en \"Ventas\". Si cambiás precios, creá el enlace de nuevo. Con la caja activada podés tocar \"Activar tienda automática\": enlace fijo, precios y stock al día, y los pedidos entran solos. No entregues solo por la foto del comprobante: mirá que la plata esté en tu cuenta. Arriba de los pedidos elegís el sonido del aviso y lo probás con \"Probar\". En \"Ventas\" los pedidos de la tienda salen marcados como ONLINE y podés ver solo esos." },
                { titulo: "Varios equipos", texto: "Tu paquete incluye hasta 3 equipos con el mismo código. La Caja 1 cobra y maneja productos, stock y tienda. La Caja online suena con cada pedido y confirma, cancela o entrega. Monitoreo solo mira las ventas del día, la caja y lo que hay que reponer. El puesto se cambia abajo a la izquierda, en \"✓ Activada\"; ahí también podés desactivar el equipo. Si usás un solo equipo, hace todo." },
                { titulo: "Merma, devoluciones y borrados", texto: "En \"Productos\" tocá \"Merma / devolución\" para anotar vencidos, roturas o lo que te devolvió un cliente: el stock se ajusta solo. Borrar ventas o turnos, y reabrir un turno, pide la clave del dueño. Después tocá \"Bloquear\" en el menú Kiosko. En \"Resumen\" ves lo más vendido y lo que menos sale." },
                { titulo: "Cierres", texto: "Para cobrar en la caja primero hay que abrir un turno. En \"Cierres\" ves cada caja cerrada, buscando por fecha y turno: la cuenta, los productos vendidos y cada venta. Arriba de cada día está la suma de todos sus turnos, y podés bajarlo para Excel. Al cerrar un turno, \"Ventas\" vuelve a empezar de cero." },
                { titulo: "Avisos y Mi Claudia", texto: "\"📌 Avisos\" es tu libretita dentro de la caja. Con la caja activada, tocá \"Asistente Mi Claudia\" y pedile que te avise por WhatsApp." },
                { titulo: "Menú del dueño", texto: "\"☰ Kiosko\" tiene tu clave: ahí cambiás el nombre, logo, foto y rubros, entrás a Configuración, agregás vendedores y descargás el resumen. Anotá la clave: no se puede recuperar." },
                { titulo: "Cuidá tus datos", texto: "Todo queda guardado en este equipo. Con la primera venta del día y al cerrar cada turno se descarga sola una copia (queda en \"Descargas\"). También podés usar \"Guardar una copia\" en \"Configuración\", y con \"Restaurar una copia\" la recuperás. Cada tanto pasá una copia a otro lado (WhatsApp, Drive): si se rompe el equipo, las de \"Descargas\" se pierden." },
                { titulo: "Prueba, activación y ayuda", texto: "Tenés 7 días de prueba. Abajo a la izquierda activás la caja pegando tu código, y \"💬 Ayuda\" te comunica con nosotros por WhatsApp. La caja sigue vendiendo aunque se corte internet." }
            ],
            currentView: 'dashboard',
            sidebarOpen: false,
            darkMode: true,

            settings: {
                storeName: "Apex Corner Shop",
                storeAddress: "101 Colmore Row, Birmingham, B3 3AG",
                storePhone: "+44 121 555 0199",
                storeEmail: "contact@apexshop.co.uk",
                currency: "$",
                taxRate: 0,
                receiptHeader: "THANK YOU FOR YOUR BUSINESS!",
                receiptFooter: "Please keep this receipt. Refunds within 14 days.",
                lowStockAlert: 10,
                googleClientId: "",
                receiptLogo: "", // data URL for receipt logo
                fotoEncargado: "",
                claveDueno: null,
                versiones: [],
                recordatorios: [],
                stockVisto: [],
                sinAviso: [],
                paypalClientId: "sb",
                googlePayMerchantId: "exampleMerchantId",
                textPayTemplate: "https://paypal.me/apexshop/{{amount}}"
            },

            products: [],
            categories: [],
            sales: [],
            customers: [],
            expenses: [],
            cashiers: [],

            activeCashier: {
                name: "Encargado",
                role: "Manager",
                email: "manager@apexpos.com",
                avatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=80&fit=crop&q=80"
            },

            selectedCategory: 'All',
            searchQuery: '',

            cart: [],
            cartDiscount: 0,
            cartDiscountType: 'percent',
            descuento: null,
            campana: false,
            selectedCustomer: null,
            heldCarts: [],
            marcados: [], reemplazarLista: false,

            paymentMethod: 'Cash',
            paidAmount: null,
            checkoutNotes: '',
            isCheckoutModalOpen: false,

            nfcSupported: false,
            nfcScanning: false,
            nfcWriteData: '',
            isNfcWriterOpen: false,
            nfcWriteTargetType: 'customer',
            nfcWriteTargetId: '',

            currentReceiptSale: null,
            isReceiptModalOpen: false,

            productModalMode: 'add',
            isProductModalOpen: false,
            peso: null,
            productForm: { id: null, name: '', sku: '', barcode: '', category: '', costPrice: 0, retailPrice: 0, stock: 0, reorderPoint: 5, image: '', status: 'active', description: '' },

            customerModalMode: 'add',
            isCustomerModalOpen: false,
            customerForm: { id: null, name: '', phone: '', email: '', address: '', notes: '' },

            expenseModalMode: 'add',
            isExpenseModalOpen: false,
            expenseForm: { id: null, date: new Date().toISOString().split('T')[0], category: 'Rent', amount: 0, description: '', paymentMethod: 'Bank Transfer' },

            isCategoryModalOpen: false,
            categoryForm: { name: '', description: '' },

            isCashierModalOpen: false,
            cashierForm: { name: '', passcode: '', role: 'Cashier', email: '', nfcUid: '' },

            barcodeBuffer: '',
            lastBarcodeKeyTime: 0,
            barcodeScannerActive: false,
            barcodeScannerStream: null,
            _barcodeVideo: null,
            _barcodeScanInterval: null,

            reportRange: '7days',
            customStartDate: '',
            customEndDate: '',

            salesChartInstance: null,
            categoryChartInstance: null,

            isShortcutsModalOpen: false,
            isOnline: navigator.onLine,
            isLoading: true,

            defaultProductImage: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"%3E%3Crect fill="%23e2e8f0" width="300" height="300"/%3E%3Ctext x="150" y="150" text-anchor="middle" dy=".35em" fill="%2394a3b8" font-size="48" font-family="system-ui" font-weight="600"%3EPOS%3C/text%3E%3C/svg%3E',

            notification: { show: false, message: '', type: 'success' },
            liveRegionMessage: '',

            // Multi-tab sync
            syncEnabled: false,
            syncTabs: false
        };
    },

    computed: {
        avisosOrdenados() { return [...(this.settings.recordatorios || [])].sort((a, b) => a.fecha.localeCompare(b.fecha)); },
        productosOrdenados() { return [...this.products].sort((a, b) => Number(this.porReponer(b)) - Number(this.porReponer(a))); },
        porReponerCantidad() { return this.products.filter(p => this.porReponer(p)).length; },
        stockBajo() { return this.products.filter(p => !esServicio(p) && p.stock <= p.reorderPoint); },
        listasRubro() { return LISTAS_RUBRO; },
        // Cuánto salió cada producto y cuándo fue la última vez (ventas no anuladas)
        ventasPorProducto() {
            const m = new Map();
            for (const s of this.sales) {
                if (s.status !== 'completed') continue;
                for (const i of s.items || []) {
                    const v = m.get(i.productId) || { cant: 0, ultima: '' };
                    v.cant = redondear(v.cant + Number(i.qty));
                    if (s.date > v.ultima) v.ultima = s.date;
                    m.set(i.productId, v);
                }
            }
            return m;
        },
        masVendidos() {
            const m = new Map();
            for (const s of this.getFilteredSalesForReports()) {
                if (s.status !== 'completed') continue;
                for (const i of s.items || []) {
                    const v = m.get(i.productId) || { id: i.productId, name: i.name, kg: i.tipo === 'kg', cant: 0, total: 0 };
                    v.cant = redondear(v.cant + Number(i.qty)); v.total += Number(i.total) || 0;
                    m.set(i.productId, v);
                }
            }
            return [...m.values()].sort((a, b) => b.cant - a.cant).slice(0, 8);
        },
        // Con stock y sin moverse: primero los que nunca salieron, después los más viejos
        menosVendidos() {
            const v = this.ventasPorProducto;
            const ultima = p => v.get(p.id)?.ultima || '';
            return this.products.filter(p => p.status === 'active' && !esServicio(p) && p.stock > 0)
                .sort((a, b) => ultima(a).localeCompare(ultima(b))).slice(0, 8);
        },
        // Aviso de copia: hay ventas y pasó una semana sin guardar (no en la demo)
        faltaCopia() {
            if (new URLSearchParams(location.search).has('demo') || !this.sales.length) return false;
            return Date.now() - (this.settings.ultimaCopia || 0) > 7 * 86400000;
        },
        stockSinVer() { const visto = this.settings.stockVisto || []; return this.stockBajo.filter(p => !visto.includes(p.id + ':' + p.stock)).length; },
        mejoresClientes() {
            return this.customers.filter(c => c.name !== 'Consumidor final')
                .map(c => ({ ...c, ...this.fidelidad(c) }))
                .filter(c => c.compras > 0)
                .sort((x, y) => (y.points || 0) - (x.points || 0) || y.total - x.total)
                .slice(0, 10);
        },
        avisosDeHoy() { const hoy = new Date().toLocaleDateString('en-CA'); return this.avisosOrdenados.filter(a => a.fecha <= hoy).length; },
        shortcuts() {
            return [
                { key: 'R', action: 'Open POS Register' },
                { key: 'D', action: 'Open Dashboard' },
                { key: 'I', action: 'Open Inventory' },
                { key: 'S', action: 'Open Sales History' },
                { key: 'C', action: 'Open Checkout' },
                { key: 'B', action: 'Toggle Camera Barcode Scanner' },
                { key: '?', action: 'Toggle Shortcuts Help' },
                { key: 'Esc', action: 'Close Modal / Cancel' }
            ];
        },

        filteredProducts() {
            const activos = this.products.filter(p => p.status === 'active' && (this.selectedCategory === 'All' || p.category === this.selectedCategory));
            const lista = ordenarPorParecido(activos, this.searchQuery);
            if (this.searchQuery.trim()) return lista;
            const v = this.ventasPorProducto;
            return [...lista].sort((a, b) => (v.get(b.id)?.cant || 0) - (v.get(a.id)?.cant || 0));
        },

        coincidencias() {
            const f = this.ingreso;
            if (!f || f.id || !f.nombre.trim()) return [];
            return ordenarPorParecido(this.products.filter(p => p.status === 'active'), f.nombre).slice(0, 5);
        },

        productoIngreso() {
            const f = this.ingreso;
            if (!f) return null;
            return this.products.find(p => f.id ? p.id === f.id : sinAcentos(p.name) === sinAcentos(f.nombre.trim())) || null;
        },

        resumenIngreso() {
            return this.ingreso ? calcularIngreso(this.productoIngreso, this.ingreso) : null;
        },

        sugerencias() {
            return this.searchQuery.trim() ? this.filteredProducts.slice(0, 8) : [];
        },

        cartSubtotal() {
            return this.cart.reduce((sum, item) => sum + redondear(item.retailPrice * item.qty, 2), 0);
        },

        cartDiscountAmount() {
            if (this.cartDiscountType === 'percent') {
                return parseFloat(((this.cartSubtotal * this.cartDiscount) / 100).toFixed(2));
            }
            return parseFloat(Number(this.cartDiscount).toFixed(2));
        },

        cartTaxableAmount() {
            return Math.max(0, this.cartSubtotal - this.cartDiscountAmount);
        },

        cartTaxAmount() {
            const sub = this.cartSubtotal;
            if (!sub) return 0;
            const descuento = this.cartTaxableAmount / sub; // el descuento baja el IVA en la misma proporción
            const iva = this.cart.reduce((s, i) => {
                const t = Number(i.iva === undefined || i.iva === '' ? this.settings.taxRate : i.iva) || 0;
                return s + i.retailPrice * i.qty * descuento * t / (100 + t);
            }, 0);
            return parseFloat(iva.toFixed(2));
        },

        cartTotal() {
            return parseFloat(this.cartTaxableAmount.toFixed(2));
        },

        cartChangeAmount() {
            if (this.paidAmount === null || this.paidAmount === '') return 0;
            return parseFloat((Number(this.paidAmount) - this.cartTotal).toFixed(2));
        },

        dashboardMetrics() {
            const rangeSales = this.getFilteredSalesForReports();
            const rangeExpenses = this.getFilteredExpensesForReports();

            const grossSales = rangeSales.reduce((sum, s) => s.status === 'completed' ? sum + s.total : sum, 0);
            const totalProfit = rangeSales.reduce((sum, s) => s.status === 'completed' ? sum + s.profit : sum, 0);
            const totalExpenses = rangeExpenses.reduce((sum, e) => sum + e.amount, 0);
            const netProfit = parseFloat((totalProfit - totalExpenses).toFixed(2));
            const transactionCount = rangeSales.filter(s => s.status === 'completed').length;
            const avgBasket = transactionCount > 0 ? parseFloat((grossSales / transactionCount).toFixed(2)) : 0;
            const lowStockProducts = this.products.filter(p => !esServicio(p) && p.stock <= p.reorderPoint);

            return {
                netSales: parseFloat(grossSales.toFixed(2)),
                netProfit,
                transactionCount,
                avgBasket,
                totalExpenses: parseFloat(totalExpenses.toFixed(2)),
                lowStockCount: lowStockProducts.length,
                lowStockProducts: lowStockProducts.slice(0, 5)
            };
        }
    },

    methods: {
        showNotification(message, type = 'success') {
            this.notification.message = message;
            this.notification.type = type;
            this.notification.show = true;
            this.liveRegionMessage = message + ' — ' + type;
            setTimeout(() => {
                this.notification.show = false;
                this.liveRegionMessage = '';
            }, 4000);
        },

        // ── MULTI-TAB SYNC (BroadcastChannel) ──
        initSyncChannel() {
            if (!this.syncChannel) {
                try {
                    if (typeof BroadcastChannel !== 'undefined') {
                        this.syncChannel = new BroadcastChannel(PREF + 'apex-pos-sync');
                    }
                } catch (e) { return; }
            }
            if (!this.syncChannel) return;

            this.syncChannel.onmessage = (event) => {
                const msg = event.data;
                if (!msg || !msg.type) return;

                // Ignore messages we sent ourselves
                if (msg.sender && msg.sender === this._syncId) return;

                switch (msg.type) {
                    case 'DATA_CHANGED':
                        this.showNotification('Datos actualizados desde otra pestaña.', 'info');
                        this.loadAllData();
                        break;
                    case 'CART_UPDATED':
                        this.restoreCartFromStorage();
                        this.showNotification('Venta actualizada desde otra pestaña.', 'info');
                        break;
                    case 'SETTINGS_CHANGED':
                        this.loadAllData();
                        this.showNotification('Configuración actualizada.', 'info');
                        break;
                }
            };
            this.syncEnabled = true;
        },

        broadcastSync(type) {
            if (!this.syncChannel || !this.syncEnabled) return;
            try {
                this.syncChannel.postMessage({
                    type: type,
                    sender: this._syncId,
                    timestamp: Date.now()
                });
            } catch (e) { /* silent */ }
        },

        // ── SESSION PERSISTENCE ──
        saveCartToStorage() {
            const state = { cart: this.cart, cartDiscount: this.cartDiscount, cartDiscountType: this.cartDiscountType, selectedCustomer: this.selectedCustomer };
            try {
                localStorage.setItem(PREF + 'apex_pos_cart_state', JSON.stringify(state));
                document.cookie = `apex_cart_active=true; max-age=86400; path=/; SameSite=Lax; Secure`;
                this.broadcastSync('CART_UPDATED');
            } catch (e) { console.warn('Cart save failed:', e); }
        },

        restoreCartFromStorage() {
            const stateStr = localStorage.getItem(PREF + 'apex_pos_cart_state');
            if (stateStr) {
                try {
                    const state = JSON.parse(stateStr);
                    this.cart = state.cart || [];
                    this.cartDiscount = state.cartDiscount || 0;
                    this.cartDiscountType = state.cartDiscountType || 'percent';
                    this.selectedCustomer = state.selectedCustomer || null;
                } catch (e) { console.error("Cart state load error", e); }
            }
        },

        saveCashierSession(cashier) {
            const { passcode, nfcUid, ...safeCashier } = cashier;
            this.activeCashier = safeCashier;
            try {
                localStorage.setItem(PREF + 'apex_pos_cashier', JSON.stringify(safeCashier));
                document.cookie = `apex_cashier_name=${encodeURIComponent(safeCashier.name)}; max-age=2592000; path=/; SameSite=Lax; Secure`;
            } catch (e) { console.warn('Cashier save failed:', e); }
        },

        restoreCashierSession() {
            const cashierStr = localStorage.getItem(PREF + 'apex_pos_cashier');
            if (cashierStr) {
                try { this.activeCashier = JSON.parse(cashierStr); } catch (e) { console.error("Cashier session error", e); }
            }
        },

        // ── GOOGLE SIGN-IN ──
        initGoogleIdentity() {
            const clientID = (this.settings.googleClientId || "").trim();
            if (!clientID) return;
            const startGsi = () => {
                if (typeof google === 'undefined' || !google.accounts) return;
                try {
                    google.accounts.id.initialize({ client_id: clientID, callback: this.handleGoogleCredentialResponse, auto_select: true });
                    const btn = document.getElementById("google-signin-button");
                    if (btn) google.accounts.id.renderButton(btn, { theme: "outline", size: "medium", shape: "pill" });
                } catch (err) { console.warn("Google SSO init failed:", err); }
            };
            if (typeof google !== 'undefined' && google.accounts) { startGsi(); return; }
            const script = document.createElement("script");
            script.src = "https://accounts.google.com/gsi/client";
            script.async = true; script.defer = true;
            script.onload = startGsi;
            script.onerror = () => console.warn("Google Identity Services failed to load.");
            document.head.appendChild(script);
        },

        handleGoogleCredentialResponse(response) {
            try {
                const profile = this.decodeJwt(response.credential);
                if (profile) {
                    const cashier = { name: profile.name, role: "Google User", email: profile.email, avatar: profile.picture || "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=80&fit=crop&q=80" };
                    this.saveCashierSession(cashier);
                    this.showNotification(`Hola, ${cashier.name}.`, "success");
                    this.changeView('dashboard');
                }
            } catch (err) { console.error("JWT Decode error", err); this.showNotification("No se pudo leer el perfil de Google.", "error"); }
        },

        decodeJwt(token) {
            try {
                const base64Url = token.split('.')[1];
                const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
                const jsonPayload = decodeURIComponent(window.atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
                return JSON.parse(jsonPayload);
            } catch (e) { return null; }
        },

        logoutCashier() {
            const defaultCashier = { name: "Encargado", role: "Manager", email: "manager@apexpos.com", avatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=80&fit=crop&q=80" };
            this.saveCashierSession(defaultCashier);
            this.showNotification("Sesión cerrada.", "success");
        },

        // ── WEB NFC API ──
        async toggleNfcScanning() {
            if (!('NDEFReader' in window)) { this.showNotification("Este equipo no tiene NFC. Usá el simulador.", "warning"); return; }
            try {
                if (this.nfcScanning) { this.nfcScanning = false; this.showNotification("NFC apagado.", "info"); return; }
                const ndef = new NDEFReader();
                await ndef.scan();
                this.nfcScanning = true;
                this.showNotification("NFC activado: acercá la tarjeta.", "success");
                ndef.addEventListener("reading", ({ message }) => {
                    for (const record of message.records) {
                        const decoder = new TextDecoder(record.encoding || 'utf-8');
                        this.processNfcTag(decoder.decode(record.data));
                    }
                });
                ndef.addEventListener("readingerror", () => this.showNotification("No se pudo leer el NFC.", "error"));
            } catch (error) { console.error("NFC setup error:", error); this.showNotification("Falta el permiso de NFC.", "error"); }
        },

        processNfcTag(payload) {
            const tag = payload.trim();
            if (tag.startsWith("employee:")) { this.dbLoginByNfc(tag.split(":")[1]); }
            else if (tag.startsWith("customer:")) {
                const name = tag.split(":").slice(1).join(":");
                const cust = this.customers.find(c => c.name.toLowerCase() === name.toLowerCase());
                if (cust) { this.selectedCustomer = cust; this.saveCartToStorage(); this.showNotification(`Cliente: ${cust.name}`, "success"); }
                else { this.showNotification(`No encontré al cliente ${name}`, "warning"); }
            } else if (tag.startsWith("product:")) {
                const sku = tag.split(":").slice(1).join(":");
                const prod = this.products.find(p => p.sku === sku && p.status === 'active');
                if (prod) { this.addToCart(prod); this.showNotification(`Se agregó ${prod.name}`, "success"); }
                else { this.showNotification(`No encontré el código ${sku}`, "warning"); }
            } else {
                const prod = this.products.find(p => p.sku === tag || p.barcode === tag);
                if (prod) { this.addToCart(prod); this.showNotification(`Se agregó ${prod.name}`, "success"); return; }
                const cust = this.customers.find(c => c.phone === tag || c.name === tag);
                if (cust) { this.selectedCustomer = cust; this.showNotification(`Cliente: ${cust.name}`, "success"); return; }
                this.showNotification(`Etiqueta desconocida: ${tag}`, "info");
            }
        },

        async dbLoginByNfc(passcodeOrName) {
            const matched = this.cashiers.find(c => c.passcode === passcodeOrName || c.name.toLowerCase() === passcodeOrName.toLowerCase() || c.nfcUid === `employee:${passcodeOrName}`);
            if (matched) {
                const cashier = { name: matched.name, role: matched.role, email: matched.email, avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&fit=crop&q=80" };
                this.saveCashierSession(cashier);
                this.showNotification(`Hola, ${cashier.name}.`, "success");
                this.changeView('dashboard');
            } else { this.showNotification("Tarjeta no reconocida.", "error"); }
        },

        openNfcWriter(type, item) {
            this.nfcWriteTargetType = type;
            this.nfcWriteData = type === 'customer' ? `customer:${item.name}` : type === 'product' ? `product:${item.sku}` : `employee:${item.passcode || item.name}`;
            this.nfcWriteTargetId = item.id;
            this.isNfcWriterOpen = true;
        },

        async executeNfcWrite() {
            if (!('NDEFReader' in window)) { this.showNotification("Para grabar NFC usá Chrome en Android.", "error"); return; }
            try {
                this.showNotification("Acercá la etiqueta al celular...", "info");
                const ndef = new NDEFReader();
                await ndef.write(this.nfcWriteData);
                this.showNotification("Etiqueta grabada.", "success");
                this.isNfcWriterOpen = false;
                if (this.nfcWriteTargetType === 'employee') await db.cashiers.update(this.nfcWriteTargetId, { nfcUid: this.nfcWriteData });
                await this.loadAllData();
            } catch (error) { console.error(error); this.showNotification("No se pudo grabar.", "error"); }
        },

        handleImageError(event) { event.target.src = this.defaultProductImage; event.target.onerror = null; },

        toggleShortcuts() { this.isShortcutsModalOpen = !this.isShortcutsModalOpen; },

        simulateNfcTap(simulatedPayload) {
            this.showNotification(`[NFC Simulator] Scanning: "${simulatedPayload}"`, "info");
            setTimeout(() => this.processNfcTag(simulatedPayload), 500);
        },

        // ── TENDER KEYPAD ──
        addTenderDigit(digit) {
            const current = this.paidAmount === null ? '' : String(this.paidAmount);
            if (digit === '.') { if (current.includes('.')) return; this.paidAmount = current === '' ? '0.' : current + '.'; }
            else { this.paidAmount = parseFloat(current + digit); }
        },
        clearTender() { this.paidAmount = ''; },
        backspaceTender() {
            const current = String(this.paidAmount || '');
            this.paidAmount = current.length <= 1 ? '' : (parseFloat(current.slice(0, -1)) || '');
        },
        setQuickTender(amount) { this.paidAmount = amount === 'exact' ? this.cartTotal : amount; },

        // ── DATABASE ──
        async loadAllData() {
            this.isLoading = true;
            try {
                await seedDemoData();
                const settingsMap = await getSettingsMap();
                if (settingsMap.storeName) this.settings = { ...this.settings, ...settingsMap };
                document.title = `${this.settings.storeName} — caja y stock`;
                this.products = await db.products.toArray();
                this.categories = await db.categories.toArray();
                this.customers = await db.customers.toArray();
                this.expenses = await db.expenses.toArray();
                this.cashiers = await db.cashiers.toArray();
                this.sales = await db.sales.orderBy('date').reverse().toArray();
                this.restoreCashierSession();
                this.restoreCartFromStorage();
                if (this.customers.length > 0 && !this.selectedCustomer) {
                    this.selectedCustomer = this.customers.find(c => c.name === "Consumidor final") || this.customers[0];
                }
                this.initGoogleIdentity();
                if (this.currentView === 'dashboard') this.renderCharts();
            } catch (err) { console.error("DB sync failed", err); this.showNotification("No se pudo guardar.", "error"); }
            finally { this.isLoading = false; }
        },

        changeView(view) {
            if (view === 'settings' && !this.desbloqueado) { this.pedirClave(() => this.changeView('settings')); return; }
            this.currentView = view;
            this.sidebarOpen = false;
            nextTick(() => {
                const main = document.querySelector('main');
                if (main) { main.setAttribute('tabindex', '-1'); main.focus(); }
                if (view === 'dashboard') this.renderCharts();
            });
        },

        // ── CART WORKFLOWS ──
        addToCart(product) {
            if (!(product.retailPrice > 0)) { this.showNotification(`Ponele precio a ${product.name} en "Productos".`, "warning"); return; }
            const servicio = esServicio(product);
            if (!servicio && product.stock <= 0) { this.showNotification(`No queda ${product.name}`, "warning"); return; }
            const existing = this.cart.find(item => item.id === product.id);
            // Por kilo se pide el peso; si ya está en la venta, se cambia.
            if (porKilo(product)) { this.pedirPeso(product, existing); return; }
            if (existing) {
                if (!servicio && existing.qty >= product.stock) { this.showNotification(`Solo hay ${product.stock}.`, "warning"); return; }
                existing.qty++;
            } else {
                this.cart.push(this.lineaDeVenta(product, 1));
            }
            this.saveCartToStorage();
        },

        lineaDeVenta(product, qty) {
            return { id: product.id, name: product.name, sku: product.sku, tipo: product.tipo || '', costPrice: product.costPrice, retailPrice: product.retailPrice, iva: product.iva, qty };
        },

        pedirPeso(product, linea) {
            this.peso = { product, kilos: linea ? String(linea.qty).replace('.', ',') : '' };
            nextTick(() => document.getElementById('campo-peso')?.focus());
        },

        kilosEscritos() { const n = Number(String(this.peso?.kilos || '').replace(',', '.')); return n > 0 ? redondear(n) : 0; },

        confirmarPeso() {
            const kilos = this.kilosEscritos(), product = this.peso.product;
            if (!kilos) { this.showNotification("Escribí el peso en kilos. Ej.: 0,750", "warning"); return; }
            if (kilos > product.stock) { this.showNotification(`Solo hay ${enKilos(product.stock)} kg.`, "warning"); return; }
            const existing = this.cart.find(item => item.id === product.id);
            if (existing) existing.qty = kilos; else this.cart.push(this.lineaDeVenta(product, kilos));
            this.peso = null;
            this.searchQuery = '';
            this.saveCartToStorage();
        },

        cantidadTexto(item) { return porKilo(item) ? enKilos(item.qty) + ' kg' : item.qty; },
        stockTexto(p) { return esServicio(p) ? 'Servicio' : porKilo(p) ? enKilos(p.stock) + ' kg' : p.stock; },

        updateCartQty(item, amount) {
            const product = this.products.find(p => p.id === item.id);
            if (porKilo(item)) { if (product) this.pedirPeso(product, item); return; }
            const newQty = item.qty + amount;
            if (newQty <= 0) { this.removeFromCart(item); return; }
            if (product && !esServicio(product) && newQty > product.stock) this.showNotification(`Solo hay ${product.stock}.`, "warning");
            item.qty = Math.max(1, newQty);
            this.saveCartToStorage();
        },

        rotacionTexto(p) {
            const v = this.ventasPorProducto.get(p.id);
            if (!v) return 'Sin ventas todavía';
            const dia = d => new Date(d).setHours(0, 0, 0, 0);
            const dias = Math.round((dia(Date.now()) - dia(v.ultima)) / 86400000);
            const cuando = dias <= 0 ? 'último: hoy' : dias === 1 ? '1 día sin vender' : `${dias} días sin vender`;
            return `Vendidos: ${v.cant}${p.tipo === 'kg' ? ' kg' : ''} · ${cuando}`;
        },

        async borrarMarcados() {
            if (!Licencia.permite() || !this.marcados.length) return;
            if (!confirm(`Vas a borrar ${this.marcados.length} productos. No se puede deshacer. ¿Seguir?`)) return;
            await db.products.bulkDelete([...this.marcados]);
            this.marcados = [];
            this.broadcastSync('DATA_CHANGED');
            await this.loadAllData();
            this.showNotification('Productos borrados.', 'success');
        },

        async cargarListaRubro(lista) {
            if (!Licencia.permite()) return;
            const hay = new Set(this.products.map(p => sinAcentos(p.name)));
            // "u:", "kg:" y "s:" cambian cómo se vende ese renglón respecto del resto de la lista.
            const marcas = { u: '', kg: 'kg', s: 'servicio' };
            const renglones = lista.items.map(x => { const m = x.match(/^(u|kg|s):(.*)$/); return m ? { name: m[2], tipo: marcas[m[1]] } : { name: x, tipo: lista.tipo }; });
            const nuevos = renglones.filter(r => !hay.has(sinAcentos(r.name)));
            // Al reemplazar, los que ya están en la lista del rubro quedan con su precio y stock.
            const delRubro = new Set(renglones.map(r => sinAcentos(r.name)));
            const sobran = this.reemplazarLista ? this.products.filter(p => !delRubro.has(sinAcentos(p.name))).map(p => p.id) : [];
            if (!nuevos.length && !sobran.length) { this.showNotification(`La lista de ${lista.nombre} ya está cargada.`, "info"); return; }
                        if (!confirm((sobran.length ? `Se BORRAN ${sobran.length} productos que no son de ${lista.nombre}. ` : '') + `Se agregan ${nuevos.length} productos sin precio. ¿Seguir?`)) return;
            if (!this.categories.some(c => c.name.toLowerCase() === lista.categoria.toLowerCase())) await db.categories.add({ name: lista.categoria, description: '' });
            const base = Date.now().toString().slice(-6);
            await db.products.bulkAdd(nuevos.map(({ name, tipo }, i) => ({ name, sku: `${lista.id.slice(0, 3).toUpperCase()}-${base}-${i + 1}`, barcode: '', category: lista.categoria, tipo, costPrice: 0, retailPrice: 0, stock: 0, reorderPoint: tipo === 'kg' ? 2 : 0, image: '', status: 'active', description: '' })));
            if (sobran.length) await db.products.bulkDelete(sobran);
            this.marcados = []; this.reemplazarLista = false;
            this.broadcastSync('DATA_CHANGED');
            await this.loadAllData();
            this.showNotification(`${lista.nombre}: se agregaron ${nuevos.length}. Ahora poneles precio.`, "success");
        },

        removeFromCart(item) { const idx = this.cart.indexOf(item); if (idx > -1) this.cart.splice(idx, 1); this.saveCartToStorage(); },

        clearCart() {
            this.cart = []; this.cartDiscount = 0; this.paidAmount = null; this.checkoutNotes = '';
            const walkIn = this.customers.find(c => c.name === "Consumidor final");
            if (walkIn) this.selectedCustomer = walkIn;
            this.saveCartToStorage();
        },

        suspendCart() {
            if (this.cart.length === 0) return;
            this.heldCarts.push({ id: Date.now(), date: new Date().toISOString(), customer: this.selectedCustomer ? { ...this.selectedCustomer } : null, items: [...this.cart], discount: this.cartDiscount, discountType: this.cartDiscountType });
            this.clearCart();
            this.showNotification("Venta en espera.", "success");
        },

        resumeCart(heldCart) {
            this.cart = heldCart.items; this.cartDiscount = heldCart.discount; this.cartDiscountType = heldCart.discountType;
            if (heldCart.customer) this.selectedCustomer = this.customers.find(c => c.id === heldCart.customer.id) || heldCart.customer;
            this.heldCarts = this.heldCarts.filter(c => c.id !== heldCart.id);
            this.saveCartToStorage();
            this.showNotification("Venta retomada.", "success");
        },

        deleteHeldCart(heldCart) { this.heldCarts = this.heldCarts.filter(c => c.id !== heldCart.id); this.showNotification("Venta en espera borrada.", "success"); },

        triggerCartDiscount() {
            const tipo = this.cartDiscount > 0 ? this.cartDiscountType : 'percent';
            this.descuento = { tipo, valor: this.cartDiscount || '' };
        },

        aplicarDescuento(valor) {
            let val = parseFloat(String(valor ?? this.descuento.valor).replace(',', '.'));
            if (isNaN(val) || val < 0) val = 0;
            const tope = this.descuento.tipo === 'percent' ? 100 : this.cartSubtotal;
            this.cartDiscountType = this.descuento.tipo;
            this.cartDiscount = Math.min(val, tope);
            this.descuento = null;
            this.saveCartToStorage();
        },

        toggleDiscountType() { this.cartDiscountType = this.cartDiscountType === 'fixed' ? 'percent' : 'fixed'; this.saveCartToStorage(); },

        openCheckout() {
            if (!Licencia.permite()) return;
            if (this.cart.length === 0) { this.showNotification("No hay productos en la venta.", "warning"); return; }
            // Sin turno abierto la venta no entraría en ningún cierre
            if (!this.turnoAbierto) { this.volverACobrar = true; this.changeView('shifts'); this.showNotification("Primero abrí el turno. La venta queda armada.", "warning"); return; }
            this.paidAmount = this.cartTotal;
            this.isCheckoutModalOpen = true;
        },

        setPaymentMethod(method) {
            this.paymentMethod = method;
            if (method !== 'Cash') {
                this.paidAmount = this.cartTotal;
            }
            if (method === 'PayPal') {
                this.initPayPalButton();
            }
        },

        initPayPalButton() {
            this.$nextTick(() => {
                const container = document.getElementById('paypal-button-container');
                if (!container) return;
                container.innerHTML = ''; // Clear prior buttons
                if (!window.paypal) {
                    const script = document.createElement('script');
                    script.src = `https://www.paypal.com/sdk/js?client-id=${this.settings.paypalClientId || 'sb'}&currency=${this.settings.currency === '£' ? 'GBP' : 'USD'}`;
                    script.onload = () => {
                        this.renderPayPalButtons();
                    };
                    script.onerror = () => {
                        this.showNotification("Failed to load PayPal SDK.", "error");
                    };
                    document.head.appendChild(script);
                } else {
                    this.renderPayPalButtons();
                }
            });
        },

        renderPayPalButtons() {
            if (!window.paypal || !document.getElementById('paypal-button-container')) return;
            try {
                window.paypal.Buttons({
                    style: {
                        layout: 'vertical',
                        color:  'gold',
                        shape:  'rect',
                        label:  'paypal'
                    },
                    createOrder: (data, actions) => {
                        return actions.order.create({
                            purchase_units: [{
                                amount: {
                                    currency_code: this.settings.currency === '£' ? 'GBP' : 'USD',
                                    value: this.cartTotal.toFixed(2)
                                }
                            }]
                        });
                    },
                    onApprove: async (data, actions) => {
                        try {
                            const details = await actions.order.capture();
                            this.paidAmount = this.cartTotal;
                            this.checkoutNotes = `PayPal Payment Approved. ID: ${details.id}. Status: ${details.status}`;
                            this.showNotification("Pago con PayPal aprobado.", "success");
                            await this.submitCheckout();
                        } catch (err) {
                            console.error(err);
                            this.showNotification("No se pudo cobrar con PayPal.", "error");
                        }
                    },
                    onError: (err) => {
                        console.error("PayPal Error:", err);
                        this.showNotification("Falló el pago con PayPal.", "error");
                    }
                }).render('#paypal-button-container');
            } catch (e) {
                console.error("Error rendering PayPal buttons:", e);
            }
        },

        async payWithGooglePay() {
            if (!window.PaymentRequest) {
                this.showNotification("Google Pay (Payment Request API) is not supported in this browser. Please use Chrome on Android.", "warning");
                return;
            }
            try {
                const supportedInstruments = [{
                    supportedMethods: 'https://google.com/pay',
                    data: {
                        apiVersion: 2,
                        apiVersionMinor: 0,
                        allowedPaymentMethods: [{
                            type: 'CARD',
                            parameters: {
                                allowedAuthMethods: ['PAN_ONLY', 'CRYPTOGRAM_3DS'],
                                allowedCardNetworks: ['AMEX', 'DISCOVER', 'INTERAC', 'JCB', 'MASTERCARD', 'VISA']
                            },
                            tokenizationSpecification: {
                                type: 'PAYMENT_GATEWAY',
                                parameters: {
                                    gateway: 'example',
                                    gatewayMerchantId: this.settings.googlePayMerchantId || 'exampleMerchantId'
                                }
                            }
                        }]
                    }
                }, {
                    supportedMethods: 'basic-card',
                    data: {
                        supportedNetworks: ['visa', 'mastercard', 'amex']
                    }
                }];

                const details = {
                    total: {
                        label: 'Total Order Value',
                        amount: { currency: this.settings.currency === '£' ? 'GBP' : 'USD', value: this.cartTotal.toFixed(2) }
                    },
                    displayItems: this.cart.map(item => ({
                        label: `${item.name} x${item.qty}`,
                        amount: { currency: this.settings.currency === '£' ? 'GBP' : 'USD', value: (item.retailPrice * item.qty).toFixed(2) }
                    }))
                };

                const request = new PaymentRequest(supportedInstruments, details);
                const response = await request.show();
                await response.complete('success');
                this.paidAmount = this.cartTotal;
                this.checkoutNotes = `Google Pay Wallet transaction approved. Card details: ${response.details?.cardholderName || 'Digital Wallet'}`;
                this.showNotification("Google Pay payment approved!", "success");
                await this.submitCheckout();
            } catch (err) {
                console.error("Google Pay error:", err);
                if (err.name !== 'AbortError') {
                    this.showNotification("No se pudo procesar la tarjeta.", "error");
                }
            }
        },

        sendTextPayment(smsMethod) {
            const customerPhone = this.selectedCustomer ? this.selectedCustomer.phone : '';
            if (!customerPhone) {
                this.showNotification("Primero elegí un cliente que tenga teléfono.", "warning");
                return;
            }
            const amount = this.cartTotal.toFixed(2);
            let payLink = this.settings.textPayTemplate || "https://paypal.me/apexshop/{{amount}}";
            payLink = payLink.replace('{{amount}}', amount);
            const messageText = `¡Hola! Te paso el total de tu compra en ${this.settings.storeName}: ${this.settings.currency}${amount}. ${payLink}`;
            let url = "";
            if (smsMethod === 'sms') {
                url = `sms:${customerPhone}?body=${encodeURIComponent(messageText)}`;
            } else if (smsMethod === 'whatsapp') {
                url = `https://wa.me/${customerPhone.replace('+', '')}?text=${encodeURIComponent(messageText)}`;
            }
            window.open(url, '_blank');
            this.checkoutNotes = `Text payment request sent via ${smsMethod.toUpperCase()} to ${customerPhone}`;
            this.showNotification(`Payment link sent to ${customerPhone}!`, "success");
        },

        async submitCheckout() {
            if (!Licencia.permite()) return;
            if (this.paidAmount < this.cartTotal && this.paymentMethod === 'Cash') { this.showNotification("La plata no alcanza para el total.", "error"); return; }
            if (this.paymentMethod === 'Fiado' && (!this.selectedCustomer?.id || this.selectedCustomer.name === 'Consumidor final')) { this.showNotification("Para fiar, primero elegí el cliente.", "warning"); return; }
            try {
                const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
                const saleDate = new Date().toISOString();
                let totalCost = 0;
                const saleItems = this.cart.map(item => { const cost = item.costPrice * item.qty; totalCost += cost; return { productId: item.id, name: item.name, sku: item.sku, price: item.retailPrice, qty: item.qty, cost: item.costPrice, tipo: item.tipo || '', total: redondear(item.retailPrice * item.qty, 2) }; });
                for (const item of this.cart) {
                    const prod = this.products.find(p => p.id === item.id);
                    if (prod && !esServicio(prod)) await db.products.update(prod.id, { stock: redondear(Math.max(0, prod.stock - item.qty)) });
                }
                const revenue = this.cartTotal;
                const profit = parseFloat((revenue - this.cartTaxAmount - totalCost).toFixed(2));
                const saleRecord = { invoiceNumber, date: saleDate, items: saleItems, discount: this.cartDiscountAmount, tax: this.cartTaxAmount, ivaIncluido: true, subtotal: this.cartSubtotal, total: revenue, profit, paidAmount: this.paymentMethod === 'Fiado' ? 0 : Number(this.paidAmount), changeAmount: this.paymentMethod === 'Fiado' ? 0 : this.cartChangeAmount, paymentMethod: this.paymentMethod, status: 'completed', customerId: this.selectedCustomer ? this.selectedCustomer.id : null, customerName: this.selectedCustomer ? this.selectedCustomer.name : 'Consumidor final', notes: this.checkoutNotes, cashierName: this.activeCashier ? this.activeCashier.name : 'System Terminal' };
                const saleId = await db.sales.add(saleRecord);
                saleRecord.id = saleId;
                if (this.selectedCustomer && this.selectedCustomer.name !== "Consumidor final") {
                    await db.customers.update(this.selectedCustomer.id, { points: (this.selectedCustomer.points || 0) + Math.floor(revenue) });
                }
                this.isCheckoutModalOpen = false;
                this.showNotification(`Venta ${invoiceNumber} confirmada.`, "success");
                this.currentReceiptSale = saleRecord;
                this.isReceiptModalOpen = true;
                this.clearCart();
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
                await this.copiaAutomatica();
            } catch (err) { console.error("Sale error:", err); this.showNotification("No se pudo guardar la venta.", "error"); }
        },

        // ── KEYBOARD & BARCODE HANDLERS ──
        handleGlobalKeypress(e) {
            const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
            const currentTime = Date.now();
            const timeDiff = currentTime - this.lastBarcodeKeyTime;
            this.lastBarcodeKeyTime = currentTime;

            if (timeDiff < 50 && !isInput) {
                if (e.key === 'Enter') {
                    const matchedBarcode = this.barcodeBuffer.trim();
                    this.barcodeBuffer = '';
                    if (matchedBarcode.length > 2) this.addByBarcode(matchedBarcode);
                } else if (e.key !== 'Shift') { this.barcodeBuffer += e.key; }
            } else {
                this.barcodeBuffer = e.key !== 'Shift' ? e.key : '';
                if (!isInput) {
                    if (e.key === 'r' || e.key === 'R') this.changeView('register');
                    if (e.key === 'd' || e.key === 'D') this.changeView('dashboard');
                    if (e.key === 'i' || e.key === 'I') this.changeView('inventory');
                    if (e.key === 's' || e.key === 'S') this.changeView('sales');
                    if (e.key === 'c' || e.key === 'C') this.openCheckout();
                    if (e.key === 'b' || e.key === 'B') this.toggleBarcodeScanner();
                    if (e.key === '?' || (e.key === '/' && !isInput)) this.toggleShortcuts();
                    if (e.key === 'Escape') {
                        this.isCheckoutModalOpen = false; this.isReceiptModalOpen = false; this.isProductModalOpen = false;
                        this.isCustomerModalOpen = false; this.isExpenseModalOpen = false; this.isCategoryModalOpen = false;
                        this.isCashierModalOpen = false; this.isNfcWriterOpen = false; this.isShortcutsModalOpen = false;
                    }
                }
            }
        },

        handleSearchEnter() {
            if (!this.searchQuery.trim()) return;
            const product = this.sugerencias[this.sugerenciaActiva] || this.sugerencias[0];
            if (product) this.elegirSugerencia(product);
            else this.abrirIngreso(this.searchQuery, true);
        },

        elegirSugerencia(product) {
            this.addToCart(product);
            this.searchQuery = '';
            this.sugerenciaActiva = 0;
        },

        moverSugerencia(paso) {
            const n = this.sugerencias.length;
            if (n) this.sugerenciaActiva = (this.sugerenciaActiva + paso + n) % n;
        },

        abrirIngreso(texto = '', vender = false) {
            const t = texto.trim(), esCodigo = /^\d{8,14}$/.test(t);
            this.ingreso = { id: null, nombre: esCodigo ? '' : t, barcode: esCodigo ? t : '', categoria: 'Varios', modo: 'unidad', cajas: 1, porCaja: '', unidades: '', costo: '', precio: '', foto: '', vender };
            if (esCodigo) this.ingresoConCodigo(t);
        },

        // El código de la unidad o el de la caja entera.
        buscarPorCodigo(code) {
            return this.products.find(p => p.barcode === code) || this.products.find(p => p.boxBarcode === code) || null;
        },

        ingresoConCodigo(code) {
            const c = String(code || '').trim();
            if (!c) return;
            if (!this.ingreso) this.abrirIngreso();
            const p = this.buscarPorCodigo(c);
            if (p && esServicio(p)) { this.ingreso = null; this.openEditProduct(p); return; }
            if (!p) {
                // Código nuevo: si había otro producto elegido por código, se limpia.
                if (this.ingreso.porCodigo) Object.assign(this.ingreso, { id: null, nombre: '', precio: '', porCaja: '', foto: '', porCodigo: false });
                this.ingreso.barcode = c;
                return;
            }
            this.elegirIngreso(p);
            Object.assign(this.ingreso, { barcode: c, porCodigo: true });
            if (p.boxBarcode === c && p.barcode !== c) this.ingreso.modo = 'caja';
        },

        cambiarDatosIngreso() {
            const p = this.productoIngreso;
            this.ingreso = null;
            if (p) this.openEditProduct(p);
        },

        elegirIngreso(p) {
            Object.assign(this.ingreso, { id: p.id, nombre: p.name, categoria: p.category, precio: p.retailPrice, foto: '', porCaja: p.unitsPerBox || '', modo: porKilo(p) ? 'unidad' : p.unitsPerBox ? 'caja' : this.ingreso.modo });
        },

        async guardarIngreso() {
            if (!Licencia.permite()) return;
            const f = this.ingreso, prod = this.productoIngreso, res = this.resumenIngreso;
            const nombre = f.nombre.trim(), precio = Number(f.precio) || (prod ? prod.retailPrice : 0);
            if (!nombre) { this.showNotification("Poné el nombre del producto.", "error"); return; }
            if (esServicio(prod)) { this.showNotification("Es un servicio: no lleva stock.", "info"); return; }
            if (!res.valido) { this.showNotification(porKilo(prod) ? "Poné cuántos kilos entran." : "Poné cuántas entran, en números enteros.", "error"); return; }
            if (!(precio > 0)) { this.showNotification("Poné el precio de venta de cada unidad.", "error"); return; }
            const datos = { stock: res.stock, retailPrice: precio, costPrice: res.costPrice };
            if (f.modo === 'caja') datos.unitsPerBox = Number(f.porCaja);
            if (f.foto) datos.image = f.foto;
            // Recuerda el código: el de la unidad si no tenía, o el de la caja si es otro.
            if (f.barcode && (!prod || !prod.barcode)) datos.barcode = f.barcode;
            else if (f.barcode && f.barcode !== prod.barcode && f.modo === 'caja') datos.boxBarcode = f.barcode;
            if (res.unidades > 100000) { this.showNotification("Revisá la cantidad: es demasiado grande.", "error"); return; }
            try {
                let id;
                if (prod) { id = prod.id; await db.products.update(id, datos); }
                else {
                    id = await db.products.add({ barcode: '', ...datos, name: nombre, sku: `NUE-${Date.now().toString().slice(-6)}`, category: f.categoria, reorderPoint: 5, image: f.foto || '', status: 'active', description: '' });
                }
                const vender = f.vender;
                this.ingreso = null;
                this.searchQuery = '';
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
                this.showNotification(`${nombre}: entraron ${res.unidades}, quedan ${res.stock}.`, "success");
                if (vender) this.addToCart(this.products.find(p => p.id === id));
            } catch (e) { console.error(e); this.showNotification("No se pudo guardar.", "error"); }
        },

        icono(categoria) {
            return ({ 'Bebidas': '🥤', 'Golosinas': '🍬', 'Galletitas y snacks': '🍪', 'Almacén': '🛒', 'Lácteos': '🥛', 'Fiambres y pan': '🥖', 'Limpieza': '🧽', 'Higiene': '🧻', 'Verdulería': '🥬', 'Carnicería': '🥩', 'Pollería': '🍗', 'Gomería': '🛞', 'Panadería': '🥐', 'Fiambres y quesos': '🧀', 'Comidas': '🍕', 'Dietética': '🌾', 'Helados': '🍦', 'Librería': '✏️', 'Ferretería': '🔧', 'Mascotas': '🐾', 'Lubricentro': '🛢️', 'Peluquería': '💈' })[categoria] || '📦';
        },

        abrirTutorial() { this.tutorialPaso = 0; },
        cerrarTutorial() {
            this.tutorialPaso = null;
            try { localStorage.setItem(PREF + 'kiosco_tutorial', 'visto'); } catch (e) {}
        },

        // ── CAMERA BARCODE SCANNER (Web API) ──
        async toggleBarcodeScanner(cajon = 'barcode-scanner-container', alLeer = null) {
            if (this.barcodeScannerActive) { this.stopBarcodeScanner(); return; }
            if ('BarcodeDetector' in window) {
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 640, height: 480 } });
                    this.barcodeScannerStream = stream;
                    this.barcodeScannerActive = true;

                    const video = document.createElement('video');
                    video.srcObject = stream;
                    video.setAttribute('playsinline', '');
                    video.setAttribute('autoplay', '');
                    video.style.cssText = 'width:100%;max-height:240px;border-radius:12px;background:#000;';

                    this.barcodeCajon = cajon;
                    const container = document.getElementById(cajon);
                    if (container) { container.innerHTML = ''; container.appendChild(video); }

                    const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'codabar', 'itf', 'qr_code', 'data_matrix', 'pdf417'] });

                    this._barcodeVideo = video;
                    this._barcodeScanInterval = setInterval(async () => {
                        if (!this.barcodeScannerActive) { this.stopBarcodeScanner(); return; }
                        try {
                            const barcodes = await detector.detect(video);
                            if (barcodes.length > 0) {
                                const rawValue = barcodes[0].rawValue;
                                this.stopBarcodeScanner();
                                this.showNotification(`Código: ${rawValue}`, 'success');
                                (alLeer || this.addByBarcode)(rawValue);
                            }
                        } catch (e) { /* detection frame error */ }
                    }, 500);
                    this.showNotification('Apuntá la cámara al código de barras.', 'success');
                } catch (err) {
                    console.warn('Camera/BarcodeDetector failed:', err);
                    this.showNotification('Falta el permiso de la cámara.', 'warning');
                    this.barcodeScannerActive = false;
                }
            } else {
                this.showNotification('Este equipo no lee con la cámara. Usá una pistola lectora o escribí el número.', 'info');
            }
        },

        stopBarcodeScanner() {
            this.barcodeScannerActive = false;
            if (this._barcodeScanInterval) { clearInterval(this._barcodeScanInterval); this._barcodeScanInterval = null; }
            if (this._barcodeVideo && this._barcodeVideo.parentNode) { this._barcodeVideo.parentNode.removeChild(this._barcodeVideo); this._barcodeVideo = null; }
            if (this.barcodeScannerStream) { this.barcodeScannerStream.getTracks().forEach(t => t.stop()); this.barcodeScannerStream = null; }
            const container = document.getElementById(this.barcodeCajon || 'barcode-scanner-container');
            if (container) container.innerHTML = '';
            this.barcodeCajon = null;
        },

        // En "Productos" el código abre la ficha; si la ficha ya está abierta, se anota ahí.
        codigoEnProducto(barcode) {
            const product = this.buscarPorCodigo(barcode);
            if (this.isProductModalOpen) {
                // Cargando uno "nuevo" que ya existe: se pasa a sumar cantidad.
                if (product && this.productModalMode === 'add') { this.isProductModalOpen = false; this.ingresoConCodigo(barcode); this.showNotification(`Ya lo tenés: ${product.name}`, "info"); }
                else this.productForm.barcode = barcode;
                return;
            }
            if (product) { this.ingresoConCodigo(barcode); this.showNotification(`${product.name}: poné cuántas entran.`, "info"); return; }
            this.openAddProduct();
            this.productForm.barcode = barcode;
            this.showNotification("Código nuevo: completá nombre, precio y foto.", "info");
        },

        addByBarcode(barcode) {
            if (this.ingreso) { this.ingresoConCodigo(barcode); return; }
            if (this.isProductModalOpen || this.currentView === 'inventory') { this.codigoEnProducto(barcode); return; }
            const product = this.products.find(p => p.barcode === barcode && p.status === 'active');
            if (product) {
                this.addToCart(product); if (!porKilo(product) && product.retailPrice > 0 && (esServicio(product) || product.stock > 0)) this.showNotification(`Agregado: ${product.name}`, "success");
                const element = document.getElementById(`prod-card-${product.id}`);
                if (element) { element.classList.add('pulse-emerald'); setTimeout(() => element.classList.remove('pulse-emerald'), 1000); }
                return;
            }
            const caja = this.buscarPorCodigo(barcode);
            this.abrirIngreso('', !caja);
            this.ingresoConCodigo(barcode);
            this.showNotification(caja ? `Es la caja de ${caja.name}: poné cuántas entran.` : "Código nuevo: cargá el producto una sola vez.", "info");
        },

        printReceipt() { window.print(); },
        emailReceipt() { this.showNotification("La caja todavía no envía correos. Imprimí el ticket.", "info"); },

        // ── PRODUCT CRUD ──
        openAddProduct() {
            this.productModalMode = 'add';
            this.productForm = { id: null, name: '', sku: `SKU-${Date.now().toString().slice(-6)}`, barcode: '', category: this.categories[0]?.name || 'Bebidas', costPrice: 0, retailPrice: 0, stock: 0, reorderPoint: 5, image: '', status: 'active', description: '', iva: '', tipo: '' };
            this.isProductModalOpen = true;
        },
        openEditProduct(product) { this.productModalMode = 'edit'; this.productForm = { ...product, iva: product.iva ?? '', tipo: product.tipo || '' }; this.isProductModalOpen = true; },

        async saveProduct() {
            if (!Licencia.permite()) return;
            try {
                const productData = { ...this.productForm };
                delete productData.id;
                if (!productData.image) productData.image = '';
                productData.barcode = String(productData.barcode || '').trim();
                const repetido = productData.barcode && this.products.find(p => p.barcode === productData.barcode && p.id !== this.productForm.id);
                if (repetido) { this.showNotification(`Ese código de barras ya es de "${repetido.name}".`, "error"); return; }
                if (productData.tipo === 'servicio') { productData.stock = 0; productData.reorderPoint = 0; }
                if (this.productModalMode === 'add') {
                    if (this.products.some(p => p.sku === productData.sku)) { this.showNotification("Ese código ya existe.", "error"); return; }
                    await db.products.add(productData);
                    this.showNotification(`Producto "${productData.name}" cargado.`, "success");
                } else {
                    if (this.products.some(p => p.sku === productData.sku && p.id !== this.productForm.id)) { this.showNotification("Ese código ya existe.", "error"); return; }
                    await db.products.update(this.productForm.id, productData);
                    this.showNotification("Producto actualizado.", "success");
                }
                this.isProductModalOpen = false;
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
            } catch (err) { console.error(err); this.showNotification("No se pudo guardar el producto.", "error"); }
        },

        async deleteProduct(id) {
            if (confirm("¿Borrar este producto para siempre?")) {
                await db.products.delete(id);
                this.showNotification("Producto borrado.", "success");
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
            }
        },

        openAddCategory() { this.categoryForm = { name: '', description: '' }; this.isCategoryModalOpen = true; },

        async saveCategory() {
            if (!this.categoryForm.name.trim()) return;
            try {
                const name = this.categoryForm.name.trim();
                if (this.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) { this.showNotification("Esa categoría ya existe.", "warning"); return; }
                await db.categories.add({ name, description: this.categoryForm.description });
                this.showNotification(`Categoría "${name}" agregada.`, "success");
                this.isCategoryModalOpen = false;
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
            } catch (err) { console.error(err); }
        },

        openAddCashier() { this.cashierForm = { name: '', passcode: '', role: 'Cashier', email: '', nfcUid: '' }; this.isCashierModalOpen = true; },

        async saveCashier() {
            if (!this.cashierForm.name || !this.cashierForm.passcode) return;
            try {
                await db.cashiers.add({ ...this.cashierForm });
                this.showNotification("Vendedor cargado.", "success");
                this.isCashierModalOpen = false;
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
            } catch (err) { console.error(err); }
        },

        async deleteCashier(id) {
            if (confirm("¿Borrar este vendedor?")) {
                await db.cashiers.delete(id);
                this.showNotification("Vendedor borrado.", "success");
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
            }
        },

        openAddCustomer() { this.customerModalMode = 'add'; this.customerForm = { id: null, name: '', phone: '', email: '', address: '', notes: '' }; this.isCustomerModalOpen = true; },
        openEditCustomer(cust) { this.customerModalMode = 'edit'; this.customerForm = { ...cust }; this.isCustomerModalOpen = true; },

        async saveCustomer() {
            if (this.customerForm.name.trim().toLowerCase() === "walk-in customer") {
                this.showNotification("No podés usar el nombre reservado 'Consumidor final'.", "error");
                return;
            }
            try {
                const custData = { ...this.customerForm }; delete custData.id;
                if (this.customerModalMode === 'add') {
                    custData.points = 0;
                    custData.createdAt = new Date().toISOString();
                    await db.customers.add(custData);
                    this.showNotification("Cliente cargado.", "success");
                } else {
                    await db.customers.update(this.customerForm.id, custData);
                    this.showNotification("Cliente actualizado.", "success");
                }
                this.isCustomerModalOpen = false;
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
            } catch (err) { console.error(err); }
        },

        async deleteCustomer(id) {
            const cliente = this.customers.find(c => c.id === id);
            if (cliente && this.deudaCliente(cliente) !== 0) { this.showNotification("Ese cliente tiene cuenta pendiente: cobrá o anulá antes de borrarlo.", "warning"); return; }
            if (confirm("¿Borrar este cliente?")) {
                await db.customers.delete(id);
                this.showNotification("Cliente borrado.", "success");
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
            }
        },

        openAddExpense() { this.expenseModalMode = 'add'; this.expenseForm = { id: null, date: new Date().toISOString().split('T')[0], category: 'Rent', amount: 0, description: '', paymentMethod: 'Bank Transfer' }; this.isExpenseModalOpen = true; },
        openEditExpense(exp) { this.expenseModalMode = 'edit'; this.expenseForm = { ...exp }; this.isExpenseModalOpen = true; },

        async saveExpense() {
            try {
                const expData = { ...this.expenseForm }; delete expData.id; expData.amount = Number(expData.amount);
                if (this.expenseModalMode === 'add') { await db.expenses.add(expData); this.showNotification("Gasto anotado.", "success"); }
                else { await db.expenses.update(this.expenseForm.id, expData); this.showNotification("Gasto actualizado.", "success"); }
                this.isExpenseModalOpen = false;
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
            } catch (err) { console.error(err); }
        },

        async deleteExpense(id) {
            if (confirm("¿Borrar este gasto?")) {
                await db.expenses.delete(id);
                this.showNotification("Gasto borrado.", "success");
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
            }
        },

        openReceipt(sale) { this.currentReceiptSale = sale; this.isReceiptModalOpen = true; },

        async refundSale(sale) {
            if (sale.status === 'refunded') return;
            if (confirm(`¿Anular la venta ${sale.invoiceNumber}?`)) {
                try {
                    await db.sales.update(sale.id, { status: 'refunded' });
                    for (const item of sale.items) { const prod = this.products.find(p => p.id === item.productId); if (prod && !esServicio(prod)) await db.products.update(prod.id, { stock: redondear(prod.stock + item.qty) }); }
                    if (sale.customerId && sale.customerName !== "Consumidor final") {
                        const cust = this.customers.find(c => c.id === sale.customerId);
                        if (cust) await db.customers.update(cust.id, { points: Math.max(0, (cust.points || 0) - Math.floor(sale.total)) });
                    }
                    this.showNotification(`Venta ${sale.invoiceNumber} anulada.`, "success");
                    this.broadcastSync('DATA_CHANGED');
                    await this.loadAllData();
                } catch (err) { console.error(err); }
            }
        },

        // ── SETTINGS ──
        async saveSettings() {
            try {
                for (const [key, value] of Object.entries(JSON.parse(JSON.stringify(this.settings)))) { await db.settings.put({ key, value }); }
                this.showNotification("Cambios guardados.", "success");
                this.broadcastSync('SETTINGS_CHANGED');
                await this.loadAllData();
            } catch (err) { console.error(err); }
        },

        async exportDatabase() {
            try {
                const ahora = Date.now();
                await db.settings.put({ key: 'ultimaCopia', value: ahora });
                this.settings.ultimaCopia = ahora;
                const data = { products: await db.products.toArray(), categories: await db.categories.toArray(), sales: await db.sales.toArray(), customers: await db.customers.toArray(), expenses: await db.expenses.toArray(), cashiers: await db.cashiers.toArray(), settings: await db.settings.toArray() };
                const jsonStr = JSON.stringify(data, null, 2);
                const blob = new Blob([jsonStr], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url; link.download = `copia-mi-caja-${new Date().toISOString().split('T')[0]}.json`;
                document.body.appendChild(link); link.click(); document.body.removeChild(link); URL.revokeObjectURL(url);
                this.showNotification("Copia descargada.", "success");
            } catch (err) { console.error(err); }
        },

        // Copia sola a Descargas: queda aunque se borren los datos del navegador
        async copiaAutomatica(siempre = false) {
            if (DEMO || this.settings.copiaAuto === false) return;
            const hoy = new Date(this.settings.ultimaCopia || 0).toDateString() === new Date().toDateString();
            if (siempre || !hoy) await this.exportDatabase();
        },

        triggerImportDatabase() { document.getElementById('import-file-input')?.click(); },

        async importDatabase(event) {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    const parsed = JSON.parse(e.target.result);
                    if (!parsed.products || !parsed.sales) { this.showNotification("Ese archivo no es una copia válida.", "error"); return; }
                    if (confirm("Esto reemplaza todos los datos. ¿Seguir?")) {
                        await db.products.clear(); await db.categories.clear(); await db.sales.clear(); await db.customers.clear(); await db.expenses.clear(); await db.cashiers.clear(); await db.settings.clear();
                        if (parsed.products.length) await db.products.bulkAdd(parsed.products);
                        if (parsed.categories.length) await db.categories.bulkAdd(parsed.categories);
                        if (parsed.sales.length) await db.sales.bulkAdd(parsed.sales);
                        if (parsed.customers.length) await db.customers.bulkAdd(parsed.customers);
                        if (parsed.expenses.length) await db.expenses.bulkAdd(parsed.expenses);
                        if (parsed.cashiers?.length) await db.cashiers.bulkAdd(parsed.cashiers);
                        if (parsed.settings.length) await db.settings.bulkAdd(parsed.settings);
                        this.showNotification("Copia restaurada.", "success");
                        await this.loadAllData();
                    }
                } catch (err) { console.error(err); this.showNotification("No se pudo restaurar.", "error"); }
            };
            reader.readAsText(file);
        },

        async loadDemoPreset() { if (confirm("¿Borrar todo y volver a los datos de ejemplo?")) { await resetAllData(); this.showNotification("Datos de ejemplo cargados.", "success"); await this.loadAllData(); } },

        porReponer(p) { return !esServicio(p) && p.stock <= p.reorderPoint && !(this.settings.sinAviso || []).includes(p.id + ':' + p.stock); },

        // Doble clic en un producto en rojo: saca el aviso (vuelve si cambia el stock).
        async sacarAviso(p) {
            if (!this.porReponer(p)) return;
            const visto = [...(this.settings.sinAviso || []), p.id + ':' + p.stock];
            this.settings.sinAviso = visto;
            await db.settings.put({ key: 'sinAviso', value: visto });
            this.showNotification(`Aviso de "${p.name}" sacado.`, "info");
        },

        // Datos actuales del producto vendido (si se borró, queda lo que se guardó en la venta).
        productoDe(item) { return this.products.find(p => p.id === item.productId) || {}; },

        async subirFotoProducto(event) {
            const foto = await this.leerFotoProducto(event);
            if (foto) this.productForm.image = foto;
        },

        async subirFotoIngreso(event) {
            const foto = await this.leerFotoProducto(event);
            if (foto && this.ingreso) this.ingreso.foto = foto;
        },

        // Recorta al centro y achica, para que la foto ocupe poco.
        async leerFotoProducto(event) {
            const file = event.target.files[0];
            event.target.value = '';
            if (!file) return '';
            try {
                const img = await createImageBitmap(file);
                const lado = Math.min(img.width, img.height), c = document.createElement('canvas');
                c.width = c.height = 256;
                c.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 256, 256);
                return c.toDataURL('image/jpeg', 0.8);
            } catch (e) { console.error(e); this.showNotification("No se pudo usar esa imagen.", "error"); return ''; }
        },

        // La foto se achica antes de guardarla, así sirve cualquiera sacada con el celular.
        async subirFoto(event) {
            const file = event.target.files[0];
            event.target.value = '';
            if (!file) return;
            try {
                const img = await createImageBitmap(file);
                const lado = Math.min(img.width, img.height), c = document.createElement('canvas');
                c.width = c.height = 256;
                c.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 256, 256);
                await this.guardarFoto(c.toDataURL('image/jpeg', 0.85));
            } catch (e) { console.error(e); this.showNotification("No se pudo usar esa imagen.", "error"); }
        },

        async guardarFoto(foto) {
            if (this.activeCashier.id) {
                await db.cashiers.update(this.activeCashier.id, { foto });
                this.saveCashierSession({ ...this.activeCashier, foto });
                this.cashiers = await db.cashiers.toArray();
            } else {
                await db.settings.put({ key: 'fotoEncargado', value: foto });
                this.settings.fotoEncargado = foto;
            }
            this.showNotification(foto ? "Foto cambiada." : "Foto quitada.", "success");
        },

        // Menú del dueño. La clave no se guarda: se guarda su huella (PBKDF2).
        // Frena a quien usa la caja; no protege contra alguien que sepa de programación.
        // Recordatorios del dueño: se guardan en este equipo y avisan al abrir la app.
        hoyLocal() { return new Date().toLocaleDateString('en-CA'); },

        // La campanita: muestra qué falta y deja sacar el número hasta que cambie el stock.
        async marcarStockVisto() {
            const lista = this.stockBajo.map(p => p.id + ':' + p.stock);
            await db.settings.put({ key: 'stockVisto', value: lista });
            this.settings.stockVisto = lista;
            this.campana = false;
        },
        reponer(p) { this.campana = false; this.abrirIngreso(p.name); this.elegirIngreso(p); },
        abrirAvisos() { this.sidebarOpen = false; this.aviso = { texto: '', fecha: this.hoyLocal(), hoy: this.hoyLocal() }; },

        cuando(fecha) {
            const dias = Math.round((new Date(fecha + 'T00:00') - new Date(this.hoyLocal() + 'T00:00')) / 86400000);
            const corta = fecha.split('-').reverse().join('/');
            if (dias === 0) return 'Es hoy';
            if (dias === 1) return 'Mañana · ' + corta;
            return dias < 0 ? 'Atrasado · era el ' + corta : 'En ' + dias + ' días · ' + corta;
        },

        async guardarAvisos(lista) {
            await db.settings.put({ key: 'recordatorios', value: lista });
            this.settings.recordatorios = lista;
        },

        async agregarAviso() {
            const texto = this.aviso.texto.trim();
            if (!texto || !this.aviso.fecha) return;
            const lista = JSON.parse(JSON.stringify(this.settings.recordatorios || []));
            await this.guardarAvisos([...lista, { id: Date.now(), texto, fecha: this.aviso.fecha }]);
            this.aviso.texto = '';
        },

        async quitarAviso(id) {
            await this.guardarAvisos(JSON.parse(JSON.stringify(this.settings.recordatorios)).filter(a => a.id !== id));
        },

        abrirMenuDueno() { this.dueno = { clave: '', repite: '', error: '', despues: null, ver: false, cambiar: false, actual: '', vNombre: '', vUrl: '' }; },

        async huellaClave(clave, sal) {
            const llave = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']);
            const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(sal), iterations: 200000, hash: 'SHA-256' }, llave, 256);
            return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
        },

        async entrarDueno() {
            const d = this.dueno, guardada = this.settings.claveDueno;
            if (!guardada) {
                if (d.clave.length < 6) { d.error = 'Usá 6 caracteres o más.'; return; }
                if (d.clave !== d.repite) { d.error = 'No coinciden.'; return; }
                const sal = crypto.randomUUID(), valor = { sal, huella: await this.huellaClave(d.clave, sal) };
                await db.settings.put({ key: 'claveDueno', value: valor });
                this.settings.claveDueno = valor;
            } else if (await this.huellaClave(d.clave, guardada.sal) !== guardada.huella) {
                d.error = 'Clave incorrecta.'; d.clave = ''; return;
            }
            this.desbloqueado = true;
            d.clave = d.repite = d.error = ''; d.ver = false;
            const despues = d.despues;
            if (despues) { this.dueno = null; despues(); }
        },

        async guardarVersiones(versiones) {
            await db.settings.put({ key: 'versiones', value: versiones });
            this.settings.versiones = versiones;
        },

        async agregarVersion() {
            const nombre = this.dueno.vNombre.trim(), url = this.dueno.vUrl.trim();
            if (!nombre || !/^https:\/\//i.test(url)) { this.showNotification("La dirección tiene que empezar con https://", "error"); return; }
            const otras = JSON.parse(JSON.stringify(this.settings.versiones || [])).filter(v => v.url !== url);
            await this.guardarVersiones([...otras, { nombre, url }]);
            this.dueno.vNombre = this.dueno.vUrl = '';
        },

        async quitarVersion(i) {
            await this.guardarVersiones(JSON.parse(JSON.stringify(this.settings.versiones)).filter((_, n) => n !== i));
        },

        async cambiarClave() {
            const d = this.dueno, guardada = this.settings.claveDueno;
            if (await this.huellaClave(d.actual, guardada.sal) !== guardada.huella) { d.error = 'La clave actual no es esa.'; return; }
            if (d.clave.length < 6) { d.error = 'La nueva tiene que tener 6 caracteres o más.'; return; }
            if (d.clave !== d.repite) { d.error = 'Las dos nuevas no coinciden.'; return; }
            const sal = crypto.randomUUID(), valor = { sal, huella: await this.huellaClave(d.clave, sal) };
            await db.settings.put({ key: 'claveDueno', value: valor });
            this.settings.claveDueno = valor;
            d.actual = d.clave = d.repite = d.error = ''; d.ver = d.cambiar = false;
            this.showNotification("Clave cambiada.", "success");
        },

        bloquearDueno() {
            this.desbloqueado = false;
            this.dueno = null;
            if (this.currentView === 'settings') this.changeView('register');
            this.showNotification("Menú bloqueado.", "success");
        },

        pedirClave(despues) { this.sidebarOpen = false; this.abrirMenuDueno(); this.dueno.despues = despues; },

        abrirPersonalizar() {
            if (!this.desbloqueado) { this.pedirClave(() => this.abrirPersonalizar()); return; }
            this.sidebarOpen = false;
            this.personalizar = { nombre: this.settings.storeName, vendedor: this.activeCashier.name, direccion: this.settings.storeAddress || '', telefono: this.settings.storePhone || '', pie: this.settings.receiptFooter || '', rubros: this.categories.map(c => ({ id: c.id, viejo: c.name, nuevo: c.name })) };
        },

        async guardarPersonalizar() {
            const f = this.personalizar, nombre = f.nombre.trim(), vendedor = f.vendedor.trim();
            if (!nombre || !vendedor) { this.showNotification("El nombre no puede quedar vacío.", "error"); return; }
            const nombres = f.rubros.map(r => r.nuevo.trim());
            if (nombres.some(n => !n) || new Set(nombres.map(n => n.toLowerCase())).size !== nombres.length) { this.showNotification("Hay un rubro vacío o repetido.", "error"); return; }
            try {
                const cambios = f.rubros.filter(r => r.nuevo.trim() !== r.viejo);
                const productos = await db.products.toArray();
                await db.transaction('rw', db.categories, db.products, db.settings, async () => {
                    for (const r of cambios) await db.categories.update(r.id, { name: r.nuevo.trim() });
                    for (const p of productos) {
                        const r = cambios.find(x => x.viejo === p.category);
                        if (r) await db.products.update(p.id, { category: r.nuevo.trim() });
                    }
                    await db.settings.put({ key: 'storeName', value: nombre });
                    await db.settings.put({ key: 'storeAddress', value: f.direccion.trim() });
                    await db.settings.put({ key: 'storePhone', value: f.telefono.trim() });
                    await db.settings.put({ key: 'receiptFooter', value: f.pie.trim() });
                });
                // Primer nombre del vendedor: los tickets hechos como "Encargado" pasan a mostrarlo.
                // Entre nombres de personas no se toca el historial.
                if (this.activeCashier.name === 'Encargado' && vendedor !== 'Encargado') {
                    await db.sales.toCollection().modify(v => { if (v.cashierName === 'Encargado') v.cashierName = vendedor; });
                    if (this.currentReceiptSale && this.currentReceiptSale.cashierName === 'Encargado') this.currentReceiptSale.cashierName = vendedor;
                }
                if (this.activeCashier.id) await db.cashiers.update(this.activeCashier.id, { name: vendedor });
                this.saveCashierSession({ ...this.activeCashier, name: vendedor });
                this.selectedCategory = 'All';
                this.personalizar = null;
                this.broadcastSync('DATA_CHANGED');
                await this.loadAllData();
                this.showNotification("Cambios guardados.", "success");
            } catch (e) { console.error(e); this.showNotification("No se pudo guardar.", "error"); }
        },

        // ── RECEIPT LOGO UPLOAD ──
        triggerReceiptLogoUpload() { document.getElementById('receipt-logo-input')?.click(); },

        async handleReceiptLogoUpload(event) {
            const file = event.target.files[0];
            if (!file) return;
            if (!file.type.startsWith('image/')) { this.showNotification("Elegí una imagen.", "error"); return; }
            if (file.size > 512 * 1024) { this.showNotification("La imagen pesa más de 512 KB.", "error"); return; }
            const reader = new FileReader();
            reader.onload = async (e) => {
                this.settings.receiptLogo = e.target.result;
                await db.settings.put({ key: 'receiptLogo', value: e.target.result });
                this.showNotification("Logo cargado.", "success");
            };
            reader.readAsDataURL(file);
        },

        removeReceiptLogo() {
            this.settings.receiptLogo = '';
            db.settings.put({ key: 'receiptLogo', value: '' });
            this.showNotification("Logo quitado.", "success");
        },

        // ── SALES CSV EXPORT ──
        exportSalesCSV() {
            let csvContent = "data:text/csv;charset=utf-8,";
            csvContent += "Canal,Invoice No,Date,Customer,Cashier,Subtotal,Discount,Tax,Total,Profit,Payment Method,Status,Notes\n";
            this.sales.forEach(s => {
                csvContent += [
                    this.pedidoOnline(s) ? "Tienda online" : "Local",
                    `"${s.invoiceNumber}"`,
                    `"${s.date}"`,
                    `"${(s.customerName || '').replace(/"/g, '""')}"`,
                    `"${(s.cashierName || '').replace(/"/g, '""')}"`,
                    s.subtotal || 0, s.discount || 0, s.tax || 0, s.total, s.profit || 0,
                    `"${s.paymentMethod || ''}"`,
                    s.status,
                    `"${(s.notes || '').replace(/"/g, '""')}"`
                ].join(",") + "\n";
            });

            const link = document.createElement("a");
            link.setAttribute("href", encodeURI(csvContent));
            link.setAttribute("download", `MiKiosco_Ventas_${new Date().toISOString().split('T')[0]}.csv`);
            document.body.appendChild(link); link.click(); document.body.removeChild(link);
            this.showNotification("Planilla de ventas descargada.", "success");
        },

        // Totales ya sumados para la planilla: por forma de cobro y por turno cerrado.
        filasDeCuentas(ventas, num, txt, cerrados) {
            const c = this.porFormaDeCobro(ventas);
            const filas = [['Forma de cobro', 'Local', 'Online', 'Total'].map(txt),
                ...c.filas.map(f => [txt(f.nombre.replace(/^\S+ /, '')), num(f.local), num(f.online), num(f.total)]),
                [txt('Total vendido'), num(c.local), num(c.online), num(c.total)], []];
            const turnos = cerrados || (this.settings.turnos || []).filter(t => t.fin && this.getFilteredSalesForReports([{ date: t.fin }]).length);
            if (turnos.length) {
                filas.push(['Cierre', 'Turno', 'Vendido local', 'Vendido online', 'Al empezar', 'Ventas en efectivo', 'Fiado cobrado', 'Proveedores', 'Devoluciones', 'Retiros', 'Tenía que haber', 'Contado', 'Diferencia'].map(txt));
                turnos.forEach(t => filas.push([txt(new Date(t.fin).toLocaleDateString('es-AR')), txt(t.nombre),
                    ...[t.cuenta.total - (t.cuenta.online || 0), t.cuenta.online || 0, t.inicial, t.cuenta.efectivo, t.cuenta.cobros, t.cuenta.proveedores, t.cuenta.devoluciones, t.cuenta.retiros, t.cuenta.esperado, t.contado, t.diferencia].map(num)]));
                filas.push([]);
            }
            return filas;
        },

        // Planilla del Resumen (período elegido). Separador ";" y coma decimal: así la abre Excel en castellano.
        // Con un turno cerrado, la planilla es solo de esa caja.
        descargarResumen(pedido) {
            const caja = pedido?.fin ? [pedido] : pedido?.turnos ? [...pedido.turnos].reverse() : null, enCaja = x => caja.some(t => x.date >= t.inicio && x.date <= t.fin);
            const ventas = caja ? this.sales.filter(v => caja.some(t => this.esDelTurno(v, t))) : this.getFilteredSalesForReports();
            const gastos = caja ? this.expenses.filter(enCaja) : this.getFilteredExpensesForReports();
            const cobradas = ventas.filter(v => v.status === 'completed');
            const suma = (lista, campo) => lista.reduce((t, x) => t + (Number(x[campo]) || 0), 0);
            const m = caja ? { netSales: suma(cobradas, 'total'), netProfit: suma(cobradas, 'profit') - suma(gastos, 'amount'), transactionCount: cobradas.length, totalExpenses: suma(gastos, 'amount') } : this.dashboardMetrics;
            const num = n => String(Math.round((Number(n) || 0) * 100) / 100).replace('.', ',');
            const txt = t => { let s = String(t ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
            const fecha = d => new Date(d).toLocaleDateString('es-AR'), hora = d => new Date(d).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
            const periodo = caja ? (pedido.turnos ? `Cierre del día ${pedido.texto}` : `Caja ${pedido.nombre} del ${fecha(pedido.inicio)} ${hora(pedido.inicio)} al ${fecha(pedido.fin)} ${hora(pedido.fin)}`) : { '7days': 'Últimos 7 días', '30days': 'Últimos 30 días', thisMonth: 'Este mes', custom: `${this.customStartDate || 'inicio'} a ${this.customEndDate || 'hoy'}` }[this.reportRange] || '';
            const filas = [
                [txt('Resumen'), txt(periodo)], [txt('Ventas'), num(m.netSales)], [txt('Ganancia'), num(m.netProfit)],
                [txt('Tickets'), m.transactionCount], [txt('Gastos'), num(m.totalExpenses)], [],
                ...this.filasDeCuentas(ventas, num, txt, caja),
                ['Fecha', 'Hora', 'Ticket', 'Producto', 'Cantidad', 'Precio unitario', 'Importe', 'Forma de pago', 'Cliente', 'Estado'].map(txt)
            ];
            ventas.forEach(v => (v.items || []).forEach(i => filas.push([txt(fecha(v.date)), txt(hora(v.date)), txt(v.invoiceNumber), txt(i.name), num(i.qty), num(i.price), num(i.total), txt(this.es(v.paymentMethod)), txt(v.customerName), txt(this.es(v.status))])));
            // De lo más a lo menos vendido; en el día y en el período, también lo que no salió.
            const porProducto = new Map();
            cobradas.forEach(v => (v.items || []).forEach(i => {
                const p = porProducto.get(i.productId ?? i.name) || { name: i.name, kg: i.tipo === 'kg', cant: 0, total: 0 };
                p.cant += Number(i.qty) || 0; p.total += Number(i.total) || 0;
                porProducto.set(i.productId ?? i.name, p);
            }));
            const ranking = [...porProducto.values()].sort((a, b) => b.cant - a.cant || b.total - a.total);
            if (ranking.length) {
                filas.push([], [txt('Del más al menos vendido')], ['Puesto', 'Producto', 'Cantidad', 'Unidad', 'Importe'].map(txt));
                ranking.forEach((p, n) => filas.push([n + 1, txt(p.name), String(Math.round(p.cant * 1000) / 1000).replace('.', ','), txt(p.kg ? 'kg' : 'unidades'), num(p.total)]));
            }
            const quietos = !caja || pedido.turnos ? (this.products || []).filter(p => !porProducto.has(p.id)) : [];
            if (quietos.length) filas.push([], [txt('Sin ventas en este período')], ...quietos.map(p => [txt(p.name)]));
            if (gastos.length) {
                filas.push([], ['Fecha', 'Gasto', 'Detalle', 'Importe'].map(txt));
                gastos.forEach(g => filas.push([txt(fecha(g.date)), txt(this.es(g.category)), txt(g.description), num(g.amount)]));
            }
            const url = URL.createObjectURL(new Blob(['\ufeff' + filas.map(f => f.join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
            const a = document.createElement('a');
            a.href = url; a.download = !caja ? `resumen_kiosco_${new Date().toLocaleDateString('sv')}.csv` : pedido.turnos ? `cierre_del_dia_${pedido.fecha}.csv` : `caja_${new Date(pedido.fin).toLocaleDateString('sv')}_${hora(pedido.fin).replace(':', '-')}.csv`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            this.showNotification(caja ? "Planilla del cierre descargada." : "Resumen descargado.", "success");
        },

        // ── CHARTS ──
        getFilteredSalesForReports(lista = this.sales) {
            const now = new Date();
            let startLimit = new Date();
            if (this.reportRange === '7days') startLimit.setDate(now.getDate() - 7);
            else if (this.reportRange === '30days') startLimit.setDate(now.getDate() - 30);
            else if (this.reportRange === 'thisMonth') startLimit = new Date(now.getFullYear(), now.getMonth(), 1);
            else if (this.reportRange === 'custom' && this.customStartDate) startLimit = new Date(this.customStartDate);
            return lista.filter(sale => {
                const saleDate = new Date(sale.date);
                if (this.reportRange === 'custom') { const endLimit = this.customEndDate ? new Date(this.customEndDate) : new Date(); endLimit.setHours(23, 59, 59, 999); return saleDate >= startLimit && saleDate <= endLimit; }
                return saleDate >= startLimit;
            });
        },

        getFilteredExpensesForReports() {
            const now = new Date();
            let startLimit = new Date();
            if (this.reportRange === '7days') startLimit.setDate(now.getDate() - 7);
            else if (this.reportRange === '30days') startLimit.setDate(now.getDate() - 30);
            else if (this.reportRange === 'thisMonth') startLimit = new Date(now.getFullYear(), now.getMonth(), 1);
            else if (this.reportRange === 'custom' && this.customStartDate) startLimit = new Date(this.customStartDate);
            return this.expenses.filter(exp => {
                const expDate = new Date(exp.date);
                if (this.reportRange === 'custom') { const endLimit = this.customEndDate ? new Date(this.customEndDate) : new Date(); endLimit.setHours(23, 59, 59, 999); return expDate >= startLimit && expDate <= endLimit; }
                return expDate >= startLimit;
            });
        },

        renderCharts() {
            if (this.salesChartInstance) this.salesChartInstance.destroy();
            if (this.categoryChartInstance) this.categoryChartInstance.destroy();
            const salesFiltered = this.getFilteredSalesForReports();
            const daysMap = {};
            for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); daysMap[d.toISOString().split('T')[0]] = { revenue: 0, profit: 0 }; }
            salesFiltered.forEach(sale => { if (sale.status === 'completed') { const key = sale.date.split('T')[0]; if (!daysMap[key]) daysMap[key] = { revenue: 0, profit: 0 }; daysMap[key].revenue += sale.total; daysMap[key].profit += sale.profit; } });
            const sortedDates = Object.keys(daysMap).sort();
            const revData = [], profitData = [], labels = sortedDates.map(d => { const p = d.split('-'); return `${p[2]}/${p[1]}`; });
            sortedDates.forEach(d => { revData.push(parseFloat(daysMap[d].revenue.toFixed(2))); profitData.push(parseFloat(daysMap[d].profit.toFixed(2))); });

            const sCtx = document.getElementById('salesLineChart')?.getContext('2d');
            if (sCtx) {
                this.salesChartInstance = new Chart(sCtx, {
                    type: 'line',
                    data: { labels, datasets: [{ label: `Ventas (${this.settings.currency})`, data: revData, borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.1)', tension: 0.3, fill: true, borderWidth: 3 }, { label: `Ganancia (${this.settings.currency})`, data: profitData, borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.1)', tension: 0.3, fill: true, borderWidth: 2 }] },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        resizeDelay: 200,
                        plugins: { legend: { position: 'top', labels: { color: '#94a3b8', font: { family: 'Outfit, sans-serif' } } } },
                        scales: {
                            y: { beginAtZero: true, ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                            x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                        }
                    }
                });
            }

            const catShares = {};
            salesFiltered.forEach(sale => { if (sale.status === 'completed') { sale.items.forEach(item => { const prod = this.products.find(p => p.id === item.productId); const cat = prod ? prod.category : 'General'; catShares[cat] = (catShares[cat] || 0) + item.total; }); } });
            const cCtx = document.getElementById('categoryDoughnutChart')?.getContext('2d');
            if (cCtx && Object.keys(catShares).length > 0) {
                this.categoryChartInstance = new Chart(cCtx, {
                    type: 'doughnut',
                    data: { labels: Object.keys(catShares), datasets: [{ data: Object.values(catShares).map(v => parseFloat(v.toFixed(2))), backgroundColor: ['#10b981','#3b82f6','#f59e0b','#ec4899','#8b5cf6','#f97316','#64748b'] }] },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        resizeDelay: 200,
                        plugins: { legend: { position: 'right', labels: { color: '#94a3b8', font: { family: 'Outfit, sans-serif' } } } }
                    }
                });
            }
        },

        // Qué tan seguido compra un cliente, según sus ventas sin anular.
        fidelidad(c) {
            const suyas = this.sales.filter(s => s.customerId === c.id && s.status === 'completed');
            const compras = suyas.length;
            const ultima = suyas.map(s => s.date).sort().pop();
            const [nivel, color] = compras >= 5 ? ['⭐ Cliente fiel', '#f59e0b'] : compras >= 2 ? ['🔁 Recurrente', '#10b981'] : compras === 1 ? ['🆕 Nuevo', '#38bdf8'] : ['Sin compras todavía', '#94a3b8'];
            return { compras, nivel, color, total: suyas.reduce((t, s) => t + s.total, 0), ultima: ultima ? new Date(ultima).toLocaleDateString('es-AR') : '' };
        },
        formatCurrency(val) { const num = Number(val) || 0; return `${this.settings.currency} ${num.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`; },

        es(t) { return ({ dashboard: 'Resumen', register: 'Caja', sales: 'Ventas', inventory: 'Productos', customers: 'Clientes', expenses: 'Gastos', settings: 'Configuración', Cash: 'Efectivo', Fiado: 'Fiado', suppliers: 'Proveedores', closures: 'Cierres', shifts: 'Turnos', store: 'Pedidos online', Card: 'Débito / Crédito', 'Mobile Pay': 'Transferencia / QR', 'Bank Transfer': 'Transferencia', 'Direct Debit': 'Débito automático', completed: 'cobrada', refunded: 'anulada', active: 'a la venta', inactive: 'oculto', Rent: 'Alquiler', Utilities: 'Servicios', Marketing: 'Publicidad', 'Supplier Invoices': 'Proveedores', 'Store Supplies': 'Insumos', Wages: 'Sueldos', Insurance: 'Seguro', General: 'Varios', Manager: 'Encargado', Cashier: 'Vendedor', 'Open POS Register': 'Abrir la caja', 'Open Dashboard': 'Abrir el resumen', 'Open Inventory': 'Abrir productos', 'Open Sales History': 'Abrir ventas', 'Open Checkout': 'Cobrar', 'Toggle Camera Barcode Scanner': 'Leer código con la cámara', 'Toggle Shortcuts Help': 'Ver atajos', 'Close Modal / Cancel': 'Cerrar' })[t] || t; },

        formatDateTime(isoStr) {
            if (!isoStr) return '';
            try { const d = new Date(isoStr); return d.toLocaleString('es-AR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }); } catch { return isoStr; }
        },

        exportProductsCSV() {
            let csv = "data:text/csv;charset=utf-8,Name,SKU,Barcode,Category,Cost Price,Retail Price,Stock,Reorder Point,Status,Description,Tipo\n";
            this.products.forEach(p => { csv += [`"${(p.name||'').replace(/"/g,'""')}"`,`"${p.sku}"`,`"${p.barcode||''}"`,`"${p.category}"`,p.costPrice,p.retailPrice,p.stock,p.reorderPoint,p.status,`"${(p.description||'').replace(/"/g,'""')}"`,p.tipo||''].join(",")+"\n"; });
            const link = document.createElement("a"); link.setAttribute("href", encodeURI(csv)); link.setAttribute("download", `MiKiosco_Stock_${new Date().toISOString().split('T')[0]}.csv`);
            document.body.appendChild(link); link.click(); document.body.removeChild(link);
            this.showNotification("Planilla de productos descargada.", "success");
        },

        triggerCSVImport() { document.getElementById('csv-file-input')?.click(); },

        async importProductsCSV(event) {
            if (!Licencia.permite()) { event.target.value = ''; return; }
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    const text = e.target.result;
                    const lines = text.split("\n");
                    let imported = 0;
                    for (let i = 1; i < lines.length; i++) {
                        const line = lines[i].trim(); if (!line) continue;
                        const matches = line.match(/(\".*?\"|[^\",\\s]+)(?=\\s*,|\\s*$)/g) || line.split(",");
                        if (matches.length < 7) continue;
                        const clean = (str) => (str||'').replace(/^"|"$/g,'').trim();
                        const name = clean(matches[0]), sku = clean(matches[1]);
                        if (!name || !sku) continue;
                        const category = clean(matches[3]);
                        if (category && !this.categories.some(c=>c.name.toLowerCase()===category.toLowerCase())) { await db.categories.add({ name: category, description: 'Imported' }); }
                        const existing = this.products.find(p => p.sku === sku);
                        const data = { name, sku, barcode: clean(matches[2]), category: category||'General', costPrice: parseFloat(clean(matches[4]))||0, retailPrice: parseFloat(clean(matches[5]))||0, stock: parseFloat(clean(matches[6]))||0, tipo: ['kg','servicio'].includes(clean(matches[10])) ? clean(matches[10]) : '', reorderPoint: parseInt(clean(matches[7]))||5, status: clean(matches[8])||'active', description: clean(matches[9])||'', image: `https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300&auto=format&fit=crop&q=60` };
                        if (existing) { await db.products.update(existing.id, data); } else { await db.products.add(data); }
                        imported++;
                    }
                    this.showNotification(`Se importaron ${imported} productos.`, "success");
                    await this.loadAllData();
                } catch (err) { console.error(err); this.showNotification("No se pudo importar la planilla.", "error"); }
            };
            reader.readAsText(file);
        }
    },

    watch: {
        ingreso(v) { if (!v && this.barcodeScannerActive) this.stopBarcodeScanner(); },
        isProductModalOpen(abierta) { if (!abierta && this.barcodeScannerActive) this.stopBarcodeScanner(); },
        currentView(vista) { if (this.barcodeScannerActive) this.stopBarcodeScanner(); if (vista === 'shifts') this.cargarFondo(); },
        reportRange() { if (this.currentView === 'dashboard') this.renderCharts(); },
        customStartDate() { if (this.reportRange === 'custom' && this.currentView === 'dashboard') this.renderCharts(); },
        customEndDate() { if (this.reportRange === 'custom' && this.currentView === 'dashboard') this.renderCharts(); },
        darkMode(newVal) { document.documentElement.classList.toggle('dark', newVal); try { localStorage.setItem('pos_dark_mode', newVal); } catch {} }
    },

    mounted() {
        try { this.darkMode = localStorage.getItem('pos_dark_mode') !== 'false'; if (this.darkMode) document.documentElement.classList.add('dark'); } catch {}
        this._syncId = 'apex-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
        Promise.resolve(this.loadAllData()).then(() => { if (this.avisosDeHoy) this.abrirAvisos(); });
        window.addEventListener('keydown', this.handleGlobalKeypress);
        // Le pide al navegador que no borre solo los datos cuando le falte espacio.
        try { if (!DEMO) navigator.storage?.persist?.().catch(() => {}); } catch (e) {}
        this.isOnline = navigator.onLine;
        window.addEventListener('online', () => { this.isOnline = true; });
        window.addEventListener('offline', () => { this.isOnline = false; this.showNotification("Sin internet: podés seguir usándola.", "info"); });
        this.nfcSupported = 'NDEFReader' in window;
        this.initSyncChannel();
    },

    beforeUnmount() { window.removeEventListener('keydown', this.handleGlobalKeypress); }
}).mount('#app');
