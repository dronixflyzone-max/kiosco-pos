// Initialize Dexie Database
// Modo ejemplo (?demo=1): base y memoria separadas, para no tocar la caja real del equipo.
const DEMO = new URLSearchParams(location.search).has('demo');
const PREF = DEMO ? 'demo_' : '';
const db = new Dexie(DEMO ? "MiKiosco_DEMO" : "MiKiosco_AR");

// Define schema with version 2 to include cashiers/employees
db.version(2).stores({
    products: '++id, name, sku, barcode, category, retailPrice, stock, status',
    categories: '++id, name',
    sales: '++id, invoiceNumber, date, total, status, customerId',
    customers: '++id, name, phone, email',
    expenses: '++id, date, category, amount',
    cashiers: '++id, name, passcode, role, email, nfcUid', // for employee local & NFC logins
    settings: 'key' // key-value store for app settings
});

// Catálogo de ejemplo: [nombre, código, categoría, precio]. Los precios son orientativos: poné los tuyos.
const CATALOGO = [
    ["Gaseosa cola 2,25 L", "BEB-101", "Bebidas", 3500],
    ["Gaseosa lima 1,5 L", "BEB-102", "Bebidas", 2400],
    ["Gaseosa naranja 1,5 L", "BEB-103", "Bebidas", 2400],
    ["Gaseosa cola lata 354 ml", "BEB-104", "Bebidas", 1300],
    ["Agua mineral 1,5 L", "BEB-105", "Bebidas", 1400],
    ["Soda 2 L", "BEB-106", "Bebidas", 1000],
    ["Agua saborizada 1,5 L", "BEB-107", "Bebidas", 1700],
    ["Jugo en polvo (sobre)", "BEB-108", "Bebidas", 350],
    ["Jugo listo 1 L", "BEB-109", "Bebidas", 1800],
    ["Bebida isotónica 500 ml", "BEB-110", "Bebidas", 1600],
    ["Energizante lata 473 ml", "BEB-111", "Bebidas", 2500],
    ["Cerveza lata 473 ml", "BEB-112", "Bebidas", 1900],
    ["Cerveza 1 L", "BEB-113", "Bebidas", 3200],
    ["Vino tinto 750 ml", "BEB-114", "Bebidas", 3500],
    ["Fernet 750 ml", "BEB-115", "Bebidas", 12500],
    ["Alfajor simple", "GOL-101", "Golosinas", 700],
    ["Chocolate con leche 25 g", "GOL-102", "Golosinas", 1100],
    ["Chocolatín", "GOL-103", "Golosinas", 600],
    ["Chicles (paquete)", "GOL-104", "Golosinas", 600],
    ["Pastillas (paquete)", "GOL-105", "Golosinas", 700],
    ["Chupetín", "GOL-106", "Golosinas", 250],
    ["Gomitas (bolsa)", "GOL-107", "Golosinas", 1200],
    ["Turrón", "GOL-108", "Golosinas", 400],
    ["Oblea rellena", "GOL-109", "Golosinas", 500],
    ["Bombón helado de dulce de leche", "GOL-110", "Golosinas", 900],
    ["Barra de cereal", "GOL-111", "Golosinas", 800],
    ["Maní con chocolate", "GOL-112", "Golosinas", 1100],
    ["Galletitas de agua", "GAL-101", "Galletitas y snacks", 900],
    ["Galletitas dulces surtidas 300 g", "GAL-102", "Galletitas y snacks", 1700],
    ["Galletitas rellenas de chocolate", "GAL-103", "Galletitas y snacks", 1500],
    ["Galletitas saladas 300 g", "GAL-104", "Galletitas y snacks", 1300],
    ["Vainillas", "GAL-105", "Galletitas y snacks", 1600],
    ["Bizcochos de grasa", "GAL-106", "Galletitas y snacks", 1100],
    ["Papas fritas 100 g", "GAL-107", "Galletitas y snacks", 2200],
    ["Palitos salados", "GAL-108", "Galletitas y snacks", 1200],
    ["Chizitos", "GAL-109", "Galletitas y snacks", 1200],
    ["Maní salado", "GAL-110", "Galletitas y snacks", 900],
    ["Madalenas", "GAL-111", "Galletitas y snacks", 1800],
    ["Yerba mate 1 kg", "ALM-101", "Almacén", 4500],
    ["Azúcar 1 kg", "ALM-102", "Almacén", 1250],
    ["Harina 000 1 kg", "ALM-103", "Almacén", 900],
    ["Arroz largo fino 1 kg", "ALM-104", "Almacén", 1800],
    ["Aceite de girasol 900 ml", "ALM-105", "Almacén", 2800],
    ["Vinagre 500 ml", "ALM-106", "Almacén", 1150],
    ["Sal fina 500 g", "ALM-107", "Almacén", 800],
    ["Puré de tomate 520 g", "ALM-108", "Almacén", 800],
    ["Arvejas en lata", "ALM-109", "Almacén", 700],
    ["Choclo en lata", "ALM-110", "Almacén", 1500],
    ["Atún en lata", "ALM-111", "Almacén", 2200],
    ["Polenta 500 g", "ALM-112", "Almacén", 800],
    ["Café 250 g", "ALM-113", "Almacén", 5200],
    ["Té (25 saquitos)", "ALM-114", "Almacén", 950],
    ["Mate cocido (25 saquitos)", "ALM-115", "Almacén", 1150],
    ["Cacao en polvo 180 g", "ALM-116", "Almacén", 1700],
    ["Dulce de leche 400 g", "ALM-117", "Almacén", 2200],
    ["Mermelada 500 g", "ALM-118", "Almacén", 1600],
    ["Mayonesa 475 g", "ALM-119", "Almacén", 2400],
    ["Caldos (6 u.)", "ALM-120", "Almacén", 850],
    ["Pan rallado 500 g", "ALM-121", "Almacén", 1200],
    ["Tapas de empanadas (12 u.)", "ALM-122", "Almacén", 1560],
    ["Leche larga vida 1 L", "LAC-101", "Lácteos", 1500],
    ["Yogur bebible 1 kg", "LAC-102", "Lácteos", 1900],
    ["Manteca 200 g", "LAC-103", "Lácteos", 3500],
    ["Queso cremoso (kg)", "LAC-104", "Lácteos", 9500],
    ["Queso rallado 40 g", "LAC-105", "Lácteos", 900],
    ["Crema de leche 200 ml", "LAC-106", "Lácteos", 2000],
    ["Jamón cocido (100 g)", "FIA-101", "Fiambres y pan", 1800],
    ["Queso de máquina (100 g)", "FIA-102", "Fiambres y pan", 1500],
    ["Salame (100 g)", "FIA-103", "Fiambres y pan", 1900],
    ["Salchichas (6 u.)", "FIA-104", "Fiambres y pan", 1800],
    ["Pan francés (kg)", "FIA-105", "Fiambres y pan", 2500],
    ["Facturas (docena)", "FIA-106", "Fiambres y pan", 7000],
    ["Pan lactal", "FIA-107", "Fiambres y pan", 2800],
    ["Detergente 750 ml", "LIM-101", "Limpieza", 1800],
    ["Jabón en polvo 800 g", "LIM-102", "Limpieza", 3200],
    ["Suavizante 900 ml", "LIM-103", "Limpieza", 2000],
    ["Desodorante de ambiente", "LIM-104", "Limpieza", 2300],
    ["Esponja", "LIM-105", "Limpieza", 700],
    ["Bolsas de residuos (rollo)", "LIM-106", "Limpieza", 1200],
    ["Fósforos", "LIM-107", "Limpieza", 400],
    ["Papel higiénico (4 rollos)", "HIG-101", "Higiene", 2200],
    ["Rollo de cocina (3 u.)", "HIG-102", "Higiene", 2000],
    ["Jabón de tocador", "HIG-103", "Higiene", 900],
    ["Shampoo sachet", "HIG-104", "Higiene", 500],
    ["Pasta dental 90 g", "HIG-105", "Higiene", 2100],
    ["Toallas femeninas (8 u.)", "HIG-106", "Higiene", 1700],
    ["Pañales (paquete chico)", "HIG-107", "Higiene", 6500],
    ["Máquina de afeitar descartable", "HIG-108", "Higiene", 900],
    ["Encendedor", "VAR-101", "Varios", 900],
    ["Pilas AA (2 u.)", "VAR-102", "Varios", 2000],
    ["Hielo bolsa 3 kg", "VAR-103", "Varios", 2500],
    ["Carbón 4 kg", "VAR-104", "Varios", 4500],
    ["Leña (bolsa)", "VAR-105", "Varios", 4000],
    ["Preservativos (3 u.)", "VAR-106", "Varios", 2500],
    ["Cargador para celular", "VAR-107", "Varios", 5500],
    ["Alimento para perro 1 kg", "VAR-108", "Varios", 3200],
    ["Alimento para gato 500 g", "VAR-109", "Varios", 2600]
];

// Agrega el catálogo una sola vez, sin pisar lo que ya esté cargado.
async function cargarCatalogo() {
    if (await db.settings.get('catalogo2')) return;
    const skus = new Set((await db.products.toArray()).map(p => p.sku));
    const cats = new Set((await db.categories.toArray()).map(c => c.name));
    const nuevas = [...new Set(CATALOGO.map(p => p[2]))].filter(c => !cats.has(c)).map(name => ({ name }));
    await db.categories.bulkAdd(nuevas);
    await db.products.bulkAdd(CATALOGO.filter(p => !skus.has(p[1])).map(([name, sku, category, retailPrice]) =>
        ({ name, sku, barcode: '', category, costPrice: Math.round(retailPrice * 0.7), retailPrice, stock: 20, reorderPoint: 5, image: '', status: 'active', description: '' })));
    await db.settings.put({ key: 'catalogo2', value: true });
}

// Seed Initial/Demo Data Function
async function seedDemoData() {
    // 1. Categories
    const categoriesCount = await db.categories.count();
    let categoriesList = [];
    if (categoriesCount === 0) {
        categoriesList = ["Bebidas", "Golosinas", "Almacén", "Lácteos", "Limpieza", "Varios"].map(name => ({ name }));
        await db.categories.bulkAdd(categoriesList);
    }

    // 2. Products
    const productsCount = await db.products.count();
    // Solo la primera vez: si el dueño borró todo, no se vuelven a cargar los de ejemplo.
    if (productsCount === 0 && !(await db.settings.get('catalogo2'))) {
        const demoProducts = [
            { name: "Gaseosa cola 1,5 L", sku: "BEB-001", barcode: "", category: "Bebidas", costPrice: 1800, retailPrice: 2600, stock: 24, reorderPoint: 10, image: "", status: "active", description: "" },
            { name: "Agua mineral 500 ml", sku: "BEB-002", barcode: "", category: "Bebidas", costPrice: 500, retailPrice: 900, stock: 48, reorderPoint: 10, image: "", status: "active", description: "" },
            { name: "Alfajor triple", sku: "GOL-001", barcode: "", category: "Golosinas", costPrice: 600, retailPrice: 1000, stock: 30, reorderPoint: 10, image: "", status: "active", description: "" },
            { name: "Caramelos (bolsa)", sku: "GOL-002", barcode: "", category: "Golosinas", costPrice: 900, retailPrice: 1500, stock: 15, reorderPoint: 10, image: "", status: "active", description: "" },
            { name: "Yerba mate 500 g", sku: "ALM-001", barcode: "", category: "Almacén", costPrice: 1700, retailPrice: 2500, stock: 12, reorderPoint: 10, image: "", status: "active", description: "" },
            { name: "Fideos 500 g", sku: "ALM-002", barcode: "", category: "Almacén", costPrice: 800, retailPrice: 1300, stock: 20, reorderPoint: 10, image: "", status: "active", description: "" },
            { name: "Leche 1 L", sku: "LAC-001", barcode: "", category: "Lácteos", costPrice: 1100, retailPrice: 1600, stock: 8, reorderPoint: 10, image: "", status: "active", description: "" },
            { name: "Lavandina 1 L", sku: "LIM-001", barcode: "", category: "Limpieza", costPrice: 700, retailPrice: 1200, stock: 10, reorderPoint: 10, image: "", status: "active", description: "" }
        ];
        await db.products.bulkAdd(demoProducts);
    }

    // 3. Customers
    const customersCount = await db.customers.count();
    if (customersCount === 0) {
        const demoCustomers = [
            { name: "Consumidor final", phone: "-", email: "-", points: 0, address: "-", notes: "Cliente por defecto", createdAt: new Date().toISOString() },
            { name: "Ana López", phone: "-", email: "-", points: 0, address: "Garín", notes: "Cliente de ejemplo", createdAt: new Date().toISOString() }
        ];
        await db.customers.bulkAdd(demoCustomers);
    }

    // 4. Cashiers / Employees
    const cashiersCount = await db.cashiers.count();
    if (cashiersCount === 0) {
        const demoCashiers = [
            { name: "Encargado", passcode: "1234", role: "Manager", email: "", nfcUid: "employee:1234" },
            { name: "Vendedor 1", passcode: "5555", role: "Cashier", email: "", nfcUid: "employee:5555" }
        ];
        await db.cashiers.bulkAdd(demoCashiers);
    }

    // 7. Settings
    const settingsCount = await db.settings.count();
    if (settingsCount === 0) {
        const defaultSettings = [
            { key: "storeName", value: "Mi Kiosco" },
            { key: "storeAddress", value: "Garín, Buenos Aires" },
            { key: "storePhone", value: "" },
            { key: "storeEmail", value: "" },
            { key: "currency", value: "$" },
            { key: "taxRate", value: 0 },
            { key: "receiptHeader", value: "¡GRACIAS POR TU COMPRA!" },
            { key: "receiptFooter", value: "Conservá este ticket para cambios." },
            { key: "lowStockAlert", value: 10 },
            { key: "googleClientId", value: "" }
        ];
        await db.settings.bulkPut(defaultSettings);
    }

    await cargarCatalogo();
}

// Function to get active settings as an object
async function getSettingsMap() {
    const arr = await db.settings.toArray();
    const map = {};
    arr.forEach(item => {
        map[item.key] = item.value;
    });
    return map;
}

// Function to reset all data
async function resetAllData() {
    await db.products.clear();
    await db.categories.clear();
    await db.sales.clear();
    await db.customers.clear();
    await db.expenses.clear();
    await db.cashiers.clear();
    await db.settings.clear();
    await seedDemoData();
}
