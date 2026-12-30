// Formato que comparten la caja y la tienda del cliente. Los datos viajan dentro del enlace.
const b64url = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const desdeB64url = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function empaquetar(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (typeof CompressionStream === 'undefined') return 'j' + b64url(bytes);
    const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return 'z' + b64url(new Uint8Array(await new Response(s).arrayBuffer()));
}
async function desempaquetar(texto) {
    let bytes = desdeB64url(texto.slice(1));
    if (texto[0] === 'z') bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    return JSON.parse(new TextDecoder().decode(bytes));
}
const codigoPedido = (pedido) => '#P:' + b64url(new TextEncoder().encode(JSON.stringify(pedido)));
function leerCodigoPedido(mensaje) {
    const m = String(mensaje).match(/#P:([A-Za-z0-9_-]+)/);
    if (!m) return null;
    try { const p = JSON.parse(new TextDecoder().decode(desdeB64url(m[1]))); return Array.isArray(p.it) ? p : null; } catch (e) { return null; }
}
// Número argentino para wa.me
function numeroWa(tel) {
    let n = String(tel || '').replace(/\D/g, '').replace(/^0+/, '');
    if (!n) return '';
    return n.startsWith('54') ? n : '549' + n;
}
