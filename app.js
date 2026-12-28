const URL = 'https://iakgtxtvtlruyuvmddea.supabase.co';
const KEY = 'sb_publishable_o7yPx2SmYiJXICgLP8Escg_V1aF1UO3';
const H = {
    apikey: KEY,
    Authorization: `Bearer ${KEY}`,
    'Content-Type': 'application/json'
};

const LAST_ORDER_DATE = '2027-01-03';
const TORTELL_LEAD_DAYS = 3;
const $ = s => document.querySelector(s);
const money = n => new Intl.NumberFormat('ca-ES', {
    style: 'currency', currency: 'EUR'
}).format(Number(n || 0));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

let products = [];
let options = [];
let loaded = false;
let cart = [];
try {
    const saved = JSON.parse(localStorage.getItem('dds-cart') || '[]');
    if (Array.isArray(saved)) cart = saved;
} catch (e) { console.warn('No s’ha pogut recuperar el carret.', e); }
let filter = 'Tots';
let current;
let selected;
let qty = 1;
let submitting = false;

const madridDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'
});
function todayString(now = new Date()) {
    const d = Object.fromEntries(madridDate.formatToParts(now).map(p => [p.type, p.value]));
    return `${d.year}-${d.month}-${d.day}`;
}
function addDays(days, start = todayString()) {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
const ordersClosed = (today = todayString()) => today > LAST_ORDER_DATE;
const isTortell = p => p?.familia === 'Tortell de Reis';
const isSoldOut = p => !p || !p.activo || p.codigo === 'PAN001' ||
    /panettone/i.test(p.nombre || '') || (p.familia === 'Turró' && /fluix/i.test(p.nombre || ''));
const sameId = (a, b) => String(a) === String(b);
const optionsFor = p => options.filter(o => sameId(o.producto_id, p.id));
const available = p => !isSoldOut(p) && !ordersClosed() && optionsFor(p).length > 0;
const closedText = 'El termini per fer comandes ha finalitzat.';
const mixedText = 'Els Tortells i la resta de productes s’han de demanar per separat.';

async function api(path, opts = {}) {
    const r = await fetch(`${URL}/${path}`, {
        ...opts, headers: { ...H, ...(opts.headers || {}) }
    });
    const text = await r.text();
    if (!r.ok) throw Error(text);
    if (!text) return null;
    try { return JSON.parse(text); } catch { return text; }
}

function group(p) {
    if (p.familia === 'Turró') return 'Turró';
    if (['Roscos de vi', 'Polvoró', 'Mantegat'].includes(p.familia)) return 'Dolços';
    return 'Especials';
}

async function load() {
    try {
        [products, options] = await Promise.all([
            api('rest/v1/productos?select=*&order=destacado.desc,nombre'),
            api('rest/v1/opciones_venta?select=*&activa=eq.true&order=orden')
        ]);
        loaded = true;
        $('#status')?.remove();
        render();
    } catch (e) {
        console.error(e);
        if ($('#status')) $('#status').textContent = 'No s’ha pogut carregar el catàleg.';
    }
}

function render() {
    const list = products.filter(p => filter === 'Tots' ||
        (filter === 'Reis' ? isTortell(p) : group(p) === filter));
    list.sort((a, b) => Number(isTortell(b)) - Number(isTortell(a)));
    $('#grid').innerHTML = list.map((p, i) => {
        const ops = optionsFor(p);
        const min = ops.length ? Math.min(...ops.map(o => Number(o.precio_final || 0))) : 0;
        const enabled = available(p);
        const label = isSoldOut(p) ? 'ESGOTAT' : ordersClosed() ? 'COMANDES TANCADES' : 'NO DISPONIBLE';
        return `
            <article class="card" ${isTortell(p) ? 'style="outline:2px solid #b58a3b;outline-offset:-2px"' : ''}>
                <div class="photo"><img src="${esc(p.imagen_url)}" alt="${esc(p.nombre)}"></div>
                <div class="cardBody">
                    ${isTortell(p) ? '<span style="display:inline-block;background:#f5e8bf;color:#523606;border-radius:99px;padding:4px 10px;font-size:.75rem;font-weight:700;margin-bottom:6px">👑 ESPECIAL REIS</span>' : ''}
                    <span class="family">${esc(p.familia)}</span>
                    <h3>${esc(p.nombre)}</h3>
                    <p class="description">${esc(p.descripcion)}</p>
                    ${isTortell(p) ? `<p><small>Calen ${TORTELL_LEAD_DAYS} dies d’antelació.</small></p>` : ''}
                    <div class="price">${enabled ? `Des de ${money(min)}` : label}</div>
                    <button type="button" class="primary choose" data-product-index="${i}" ${enabled ? '' : 'disabled'}>
                        ${enabled ? 'Triar format' : 'No disponible'}
                    </button>
                </div>
            </article>`;
    }).join('');
    $('#grid').querySelectorAll('[data-product-index]').forEach(btn => {
        btn.onclick = () => window.openProduct(list[Number(btn.dataset.productIndex)].id);
    });
}

window.openProduct = id => {
    current = products.find(p => sameId(p.id, id));
    if (!available(current)) return;
    const ops = optionsFor(current);
    selected = ops[0];
    qty = 1;
    $('#productBody').innerHTML = `
        <img class="productImage" src="${esc(current.imagen_url)}" alt="${esc(current.nombre)}">
        <span class="family">${esc(current.familia)}</span>
        <h2>${esc(current.nombre)}</h2><p>${esc(current.descripcion)}</p>
        <div class="optionList">${ops.map((o, i) => `
            <div class="option ${i ? '' : 'selected'}" data-index="${i}">
                <span>${esc(o.nombre)}</span><b>${money(o.precio_final)}</b>
            </div>`).join('')}</div>
        <div class="qty"><button type="button" id="minus">−</button><b id="qty">1</b><button type="button" id="plus">+</button></div>
        <button type="button" id="add" class="primary wide">Afegir · <span id="addPrice">${money(selected.precio_final)}</span></button>`;
    $('#productModal').classList.remove('hidden');
    const buttons = $('#productBody').querySelectorAll('.option');
    buttons.forEach(el => { el.onclick = () => {
        selected = ops[Number(el.dataset.index)];
        buttons.forEach(x => x.classList.toggle('selected', x === el));
        refresh();
    }; });
    $('#minus').onclick = () => { qty = Math.max(1, qty - 1); refresh(); };
    $('#plus').onclick = () => { qty = Math.min(99, qty + 1); refresh(); };
    $('#add').onclick = addCart;
};
function refresh() {
    $('#qty').textContent = qty;
    $('#addPrice').textContent = money(Number(selected.precio_final) * qty);
}
function save() {
    try { localStorage.setItem('dds-cart', JSON.stringify(cart)); }
    catch (e) { console.warn('No s’ha pogut desar el carret.', e); }
    $('#count').textContent = cart.reduce((a, x) => a + Number(x.cantidad), 0);
}
function productForLine(x) { return products.find(p => sameId(p.id, x.producto_id)); }
function addCart() {
    if (!available(current)) { alert(ordersClosed() ? closedText : 'Producte no disponible.'); return; }
    const found = cart.find(x => sameId(x.producto_id, current.id) && sameId(x.opcion_id, selected.id));
    if (found) found.cantidad = Math.min(99, Number(found.cantidad) + qty);
    else cart.push({ producto_id: current.id, opcion_id: selected.id, nombre: current.nombre,
        opcion: selected.nombre, cantidad: qty, precio_unitario: Number(selected.precio_final) });
    save();
    $('#productModal').classList.add('hidden');
    openCart();
}
function cleanCart() {
    if (!loaded || ordersClosed()) return;
    cart = cart.filter(x => {
        const p = productForLine(x);
        return available(p) && optionsFor(p).some(o => sameId(o.id, x.opcion_id));
    });
    save();
}
function openCart() {
    cleanCart();
    $('#cartItems').innerHTML = cart.length ? cart.map((x, i) => `
        <div class="cartRow between">
            <div><b>${esc(x.nombre)}</b><small>${esc(x.opcion)} × ${esc(x.cantidad)}</small></div>
            <div><b>${money(x.precio_unitario * x.cantidad)}</b>
            <button type="button" class="remove" onclick="removeItem(${i})">Treure</button></div>
        </div>`).join('') : '<p>La comanda és buida.</p>';
    if (ordersClosed()) $('#cartItems').insertAdjacentHTML('beforeend', `<p>${closedText}</p>`);
    $('#cartTotal').textContent = money(cart.reduce((a, x) => a + x.precio_unitario * x.cantidad, 0));
    $('#checkoutBtn').disabled = !loaded || !cart.length || ordersClosed();
    $('#cartDrawer').classList.remove('hidden');
}
window.removeItem = i => { cart.splice(i, 1); save(); openCart(); };

function deliveryRules(today = todayString()) {
    if (ordersClosed(today)) return { error: closedText };
    if (!loaded || !cart.length) return { error: 'La comanda és buida o el catàleg encara no està disponible.' };
    const rows = cart.map(productForLine);
    if (rows.some((p, i) => isSoldOut(p) || !optionsFor(p).some(o => sameId(o.id, cart[i].opcion_id)))) {
        return { error: 'Hi ha productes no disponibles. Revisa el carret.' };
    }
    const hasTortell = rows.some(isTortell);
    if (hasTortell && !rows.every(isTortell)) return { error: mixedText };
    return { min: hasTortell ? addDays(TORTELL_LEAD_DAYS, today) : today, hasTortell };
}
function setDeliveryDate() {
    const el = $('#deliveryDate');
    const rules = deliveryRules();
    if (rules.error) { alert(rules.error); return false; }
    if (!el) return false;
    el.min = rules.min;
    el.removeAttribute('max');
    if (!el.value || el.value < el.min) el.value = el.min;
    const help = el.parentElement.querySelector('small');
    if (help) help.textContent = rules.hasTortell ? `Els Tortells requereixen ${TORTELL_LEAD_DAYS} dies d’antelació.` : 'Últim dia per fer comandes: 3 de gener, inclòs.';
    return true;
}

async function sendNotification(code) {
    try {
        await api('functions/v1/notificar-nueva-comanda', {
            method: 'POST', body: JSON.stringify({ codigo: code })
        });
    } catch (e) { console.error('Comanda guardada, però no s’ha pogut enviar l’avís.', e); }
}
async function submit(e) {
    e.preventDefault();
    if (submitting) return;
    const form = e.currentTarget;
    const status = $('#formStatus');
    const d = Object.fromEntries(new FormData(form).entries());
    const rules = deliveryRules();
    if (rules.error) { status.textContent = rules.error; return; }
    if (!d.fecha_entrega_prevista || d.fecha_entrega_prevista < rules.min) {
        status.textContent = `Tria una data d’entrega igual o posterior al ${rules.min.split('-').reverse().join('/')}.`;
        return;
    }
    const payload = {
        nombre_cliente: d.nombre_cliente, telefono: d.telefono, email: d.email || null,
        fecha_entrega_prevista: d.fecha_entrega_prevista,
        direccion: d.direccion || null, poblacion: d.poblacion || null,
        metodo_entrega: d.metodo_entrega, metodo_pago: d.metodo_pago,
        notas_cliente: d.notas_cliente || null, consentimiento_datos: true,
        lineas: cart.map(x => ({ producto_id: x.producto_id, opcion_id: x.opcion_id, cantidad: x.cantidad }))
    };
    submitting = true;
    const button = e.submitter || form.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    status.textContent = 'Enviant…';
    try {
        const result = await api('rest/v1/rpc/crear_pedido_seguro', {
            method: 'POST', body: JSON.stringify({ p_pedido: payload })
        });
        const code = typeof result === 'string' ? result : result?.codigo;
        if (!code) throw Error('No s’ha rebut cap referència de comanda.');
        cart = [];
        save();
        const fecha = d.fecha_entrega_prevista.split('-').reverse().join('/');
        $('.checkout').innerHTML = `<div class="success">
            <img src="assets/logo-dolcos-de-sempre.jpg" alt="Dolços de Sempre" width="120">
            <h2>Comanda rebuda!</h2><p>Referència</p><b>${esc(code)}</b>
            <p>Data prevista: <strong>${esc(fecha)}</strong></p>
            <p>No s’ha fet cap pagament. La botiga es posarà en contacte amb tu per confirmar-la.</p>
        </div>`;
        await sendNotification(code);
    } catch (err) {
        console.error(err);
        status.textContent = ordersClosed() ? closedText : 'No s’ha pogut enviar la comanda. Comprova la data i torna-ho a provar.';
    } finally {
        submitting = false;
        if (button) button.disabled = false;
    }
}

function showReisNotice() {
    if (ordersClosed()) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'reisNotice';
    dialog.setAttribute('aria-labelledby', 'reisTitle');
    dialog.setAttribute('aria-describedby', 'reisDescription');
    dialog.style.cssText = 'box-sizing:border-box;width:min(460px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto;background:#fffdf9;color:#191713;padding:30px 24px 24px;text-align:center;border:2px solid #b58a3b;box-shadow:0 20px 60px #0004';
    dialog.innerHTML = `
        <style>#reisNotice::backdrop{background:rgba(0,0,0,.65)}</style>
        <button type="button" data-dismiss aria-label="Tancar avís" autofocus style="position:absolute;right:10px;top:8px;min-width:44px;min-height:44px;background:none;border:0;color:#191713;font-size:26px;cursor:pointer">×</button>
        <img src="assets/logo-dolcos-de-sempre.jpg" alt="Dolços de Sempre" width="92" height="92" style="border-radius:50%;object-fit:cover">
        <p style="color:#795817;letter-spacing:.12em;font-size:.8rem;font-weight:700">DOLÇOS DE SEMPRE</p>
        <h2 id="reisTitle" style="font:700 1.65rem Georgia,serif">👑 Especial Reis</h2>
        <p id="reisDescription">Pots fer la teva comanda fins al <strong>3 de gener, inclòs</strong>.</p>
        <p>Els Tortells de Reis s’han d’encarregar amb <strong>${TORTELL_LEAD_DAYS} dies d’antelació</strong>.</p>
        <button type="button" data-reis class="primary wide">Veure els Tortells</button>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.querySelector('[data-dismiss]').onclick = () => dialog.close();
    dialog.querySelector('[data-reis]').onclick = () => {
        dialog.close();
        setFilter('Reis');
        $('#grid').scrollIntoView({ block: 'start' });
    };
    dialog.showModal();
}
function setFilter(value) {
    filter = value;
    document.querySelectorAll('#filters button').forEach(b => {
        const active = b.dataset.filter === filter;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
    });
    render();
}
if (!$('#filters [data-filter="Reis"]')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.filter = 'Reis';
    button.textContent = 'Reis';
    button.setAttribute('aria-pressed', 'false');
    $('#filters').appendChild(button);
}
$('#filters').onclick = e => {
    const button = e.target.closest('button[data-filter]');
    if (button) setFilter(button.dataset.filter);
};
document.querySelectorAll('[data-close]').forEach(b => {
    b.onclick = () => $('#' + b.dataset.close).classList.add('hidden');
});
$('#cartBtn').onclick = openCart;
$('#checkoutBtn').onclick = () => {
    if (!setDeliveryDate()) return;
    $('#cartDrawer').classList.add('hidden');
    $('#checkoutModal').classList.remove('hidden');
};
document.querySelector('[name=metodo_entrega]').onchange = e => {
    $('#deliveryFields').classList.toggle('hidden', e.target.value !== 'Entrega local');
};
$('#orderForm').onsubmit = submit;

save();
load();
showReisNotice();
