// Cartel para pegar en la puerta: datos del local y el QR de la tienda online.
function dibujarCartel({ nombre, direccion, horario, whatsapp, url }) {
    // Hoja A4 a 150 puntos por pulgada.
    const W = 1240, H = 1754, lienzo = document.createElement('canvas');
    lienzo.width = W; lienzo.height = H;
    const c = lienzo.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#065f46'; c.fillRect(0, 0, W, 300);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    // Achica la letra hasta que el texto entre en el ancho.
    const texto = (t, y, tam, color = '#0f172a', peso = 800) => {
        do { c.font = `${peso} ${tam}px system-ui, sans-serif`; tam -= 2; } while (c.measureText(t).width > W - 120 && tam > 18);
        c.fillStyle = color; c.fillText(t, W / 2, y);
    };
    texto(nombre || 'Mi local', 115, 110, '#fff');
    texto('Pedí online y pasá a retirar', 228, 52, '#d1fae5', 700);
    texto('Escaneá con la cámara del celular', 385, 50);

    const qr = new QRCode(-1, 0); // 0 = corrige hasta un 15 % del código tapado o manchado
    qr.addData(url); qr.make();
    const n = qr.getModuleCount(), punto = Math.floor(760 / n), lado = punto * n, x = (W - lado) / 2, y = 460;
    c.fillStyle = '#000';
    for (let f = 0; f < n; f++) for (let k = 0; k < n; k++) if (qr.modules[f][k]) c.fillRect(x + k * punto, y + f * punto, punto, punto);

    texto(url.replace(/^https?:\/\/(www\.)?/, ''), 1285, 42, '#475569', 700);
    texto('1. Elegí  ·  2. Pagá por transferencia  ·  3. Retirá', 1385, 42);
    let linea = 1490;
    for (const dato of [horario && 'Retirás: ' + horario, direccion, whatsapp && 'WhatsApp: ' + whatsapp]) {
        if (!dato) continue;
        texto(dato, linea, 46, '#0f172a', 700);
        linea += 75;
    }
    return lienzo;
}

function mostrarCartel(datos) {
    const imagen = dibujarCartel(datos).toDataURL('image/png');
    const crear = (tag, estilo, texto) => { const e = document.createElement(tag); e.style.cssText = estilo; if (texto) e.textContent = texto; return e; };
    const fondo = crear('div', 'position:fixed;inset:0;z-index:10001;background:rgba(0,0,0,.8);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:14px');
    fondo.setAttribute('role', 'dialog'); fondo.setAttribute('aria-label', 'Cartel con QR');
    const vista = crear('img', 'max-width:100%;max-height:72vh;min-height:0;background:#fff;border-radius:8px');
    vista.src = imagen; vista.alt = 'Cartel con el QR de la tienda';
    const botones = crear('div', 'display:flex;flex-wrap:wrap;gap:8px;justify-content:center');
    const estilo = 'padding:12px 18px;border-radius:10px;font:800 15px sans-serif;cursor:pointer;text-decoration:none;border:1px solid #10b981;';
    const imprimir = crear('button', estilo + 'background:#10b981;color:#052e22', '🖨️ Imprimir');
    imprimir.type = 'button';
    imprimir.onclick = () => {
        const hoja = window.open('', '_blank');
        if (!hoja) { alert('El navegador bloqueó la ventana. Usá "Descargar" e imprimí la imagen.'); return; }
        const img = hoja.document.createElement('img'), css = hoja.document.createElement('style');
        css.textContent = '@page{size:A4;margin:0}body{margin:0}img{width:100%;max-height:100vh;object-fit:contain}';
        img.onload = () => { hoja.focus(); hoja.print(); };
        img.src = imagen;
        hoja.document.head.append(css); hoja.document.body.append(img);
    };
    const bajar = crear('a', estilo + 'color:#f8fafc', '⬇ Descargar');
    bajar.href = imagen; bajar.download = 'cartel-qr.png';
    const cerrar = crear('button', estilo + 'background:transparent;color:#f8fafc', 'Cerrar');
    cerrar.type = 'button'; cerrar.onclick = () => fondo.remove();
    botones.append(imprimir, bajar, cerrar);
    fondo.append(vista, botones);
    document.body.append(fondo);
}
