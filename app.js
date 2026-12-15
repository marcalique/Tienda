const URL = 'https://iakgtxtvtlruyuvmddea.supabase.co';

const KEY =
    'sb_publishable_o7yPx2SmYiJXICgLP8Escg_V1aF1UO3';

const H = {
    apikey: KEY,
    Authorization: `Bearer ${KEY}`,
    'Content-Type': 'application/json'
};

let products = [];
let options = [];
let cart = JSON.parse(
    localStorage.getItem('dds-cart') || '[]'
);

let filter = 'Tots';
let current;
let selected;
let qty = 1;

const $ = s => document.querySelector(s);

const money = n =>
    new Intl.NumberFormat('ca-ES', {
        style: 'currency',
        currency: 'EUR'
    }).format(Number(n || 0));

const esc = s =>
    String(s ?? '').replace(
        /[&<>"']/g,
        c => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[c])
    );

const NADAL_LAST_ORDER = '2026-12-20';
const NADAL_LAST_DELIVERY = '2026-12-24';


// =====================================================
// FECHAS LOCALES
// =====================================================

function dateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    return `${y}-${m}-${d}`;
}

function todayString() {
    return dateString(new Date());
}

function addDays(days) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);

    return dateString(d);
}


// =====================================================
// SUPABASE
// =====================================================

async function api(path, opts = {}) {
    const r = await fetch(`${URL}/${path}`, {
        ...opts,
        headers: {
            ...H,
            ...(opts.headers || {})
        }
    });

    if (!r.ok) {
        throw Error(await r.text());
    }

    return r.status === 204 ? null : r.json();
}


// =====================================================
// FAMILIAS
// =====================================================

function group(p) {
    if (p.familia === 'Turró') {
        return 'Turró';
    }

    if (
        ['Roscos de vi', 'Polvoró', 'Mantegat']
            .includes(p.familia)
    ) {
        return 'Dolços';
    }

    return 'Especials';
}

function isTortell(p) {
    return p?.familia === 'Tortell de Reis';
}

function isPanettone(p) {
    return p?.codigo === 'PAN001';
}

function christmasClosed() {
    return todayString() > NADAL_LAST_ORDER;
}


// =====================================================
// CARGAR CATÁLOGO
// =====================================================

async function load() {
    try {
        [products, options] = await Promise.all([
            api(
                'rest/v1/productos?select=*&order=destacado.desc,nombre'
            ),
            api(
                'rest/v1/opciones_venta?select=*&activa=eq.true&order=orden'
            )
        ]);

        $('#status')?.remove();

        render();

    } catch (e) {
        console.error(e);

        if ($('#status')) {
            $('#status').textContent =
                'No s’ha pogut carregar el catàleg.';
        }
    }
}


// =====================================================
// DISPONIBILIDAD
// =====================================================

function available(p) {
    if (!p || !p.activo) {
        return false;
    }

    if (isPanettone(p)) {
        return false;
    }

    if (!isTortell(p) && christmasClosed()) {
        return false;
    }

    return true;
}


// =====================================================
// RENDER CATÁLOGO
// =====================================================

function render() {
    const list =
        filter === 'Tots'
            ? products
            : products.filter(p => group(p) === filter);

    $('#grid').innerHTML = list.map(p => {
        const ops = options.filter(
            o => o.producto_id === p.id
        );

        const min = ops.length
            ? Math.min(
                ...ops.map(o => Number(o.precio_final || 0))
            )
            : 0;

        const enabled = available(p);

        return `
            <article class="card">

                <div class="photo">
                    <img
                        src="${esc(p.imagen_url)}"
                        alt="${esc(p.nombre)}"
                    >
                </div>

                <div class="cardBody">

                    <span class="family">
                        ${esc(p.familia)}
                    </span>

                    <h3>${esc(p.nombre)}</h3>

                    <p class="description">
                        ${esc(p.descripcion)}
                    </p>

                    <div class="price">
                        ${
                            enabled
                                ? `Des de ${money(min)}`
                                : 'ESGOTAT / NO DISPONIBLE'
                        }
                    </div>

                    <button
                        class="primary choose"
                        ${enabled ? '' : 'disabled'}
                        onclick="openProduct(${p.id})"
                    >
                        ${
                            enabled
                                ? 'Triar format'
                                : 'No disponible'
                        }
                    </button>

                </div>

            </article>
        `;
    }).join('');
}


// =====================================================
// ABRIR PRODUCTO
// =====================================================

window.openProduct = id => {
    current = products.find(p => p.id === id);

    if (!available(current)) {
        return;
    }

    const ops = options.filter(
        o => o.producto_id === id
    );

    if (!ops.length) {
        return;
    }

    selected = ops[0];
    qty = 1;

    $('#productBody').innerHTML = `
        <img
            class="productImage"
            src="${esc(current.imagen_url)}"
            alt="${esc(current.nombre)}"
        >

        <span class="family">
            ${esc(current.familia)}
        </span>

        <h2>${esc(current.nombre)}</h2>

        <p>${esc(current.descripcion)}</p>

        <div class="optionList">
            ${ops.map((o, i) => `
                <div
                    class="option ${i ? '' : 'selected'}"
                    data-id="${o.id}"
                >
                    <span>${esc(o.nombre)}</span>
                    <b>${money(o.precio_final)}</b>
                </div>
            `).join('')}
        </div>

        <div class="qty">
            <button id="minus">−</button>
            <b id="qty">1</b>
            <button id="plus">+</button>
        </div>

        <button id="add" class="primary wide">
            Afegir ·
            <span id="addPrice">
                ${money(selected.precio_final)}
            </span>
        </button>
    `;

    $('#productModal').classList.remove('hidden');

    document.querySelectorAll('.option').forEach(el => {
        el.onclick = () => {
            selected = ops.find(
                o => o.id == el.dataset.id
            );

            document.querySelectorAll('.option')
                .forEach(x => x.classList.remove('selected'));

            el.classList.add('selected');

            refresh();
        };
    });

    $('#minus').onclick = () => {
        qty = Math.max(1, qty - 1);
        refresh();
    };

    $('#plus').onclick = () => {
        qty = Math.min(99, qty + 1);
        refresh();
    };

    $('#add').onclick = addCart;
};

function refresh() {
    $('#qty').textContent = qty;

    $('#addPrice').textContent = money(
        Number(selected.precio_final) * qty
    );
}


// =====================================================
// CARRITO
// =====================================================

function addCart() {
    const unit = Number(selected.precio_final);

    const found = cart.find(
        x =>
            x.producto_id === current.id &&
            x.opcion_id === selected.id
    );

    if (found) {
        found.cantidad += qty;
    } else {
        cart.push({
            producto_id: current.id,
            opcion_id: selected.id,
            nombre: current.nombre,
            opcion: selected.nombre,
            cantidad: qty,
            precio_unitario: unit
        });
    }

    save();

    $('#productModal').classList.add('hidden');

    openCart();
}

function save() {
    localStorage.setItem(
        'dds-cart',
        JSON.stringify(cart)
    );

    $('#count').textContent = cart.reduce(
        (a, x) => a + x.cantidad,
        0
    );
}

function cleanCart() {
    cart = cart.filter(x => {
        const p = products.find(
            p => p.id === x.producto_id
        );

        const o = options.find(
            o => o.id === x.opcion_id
        );

        return available(p) && !!o;
    });

    save();
}

function openCart() {
    cleanCart();

    $('#cartItems').innerHTML = cart.length
        ? cart.map((x, i) => `
            <div class="cartRow between">

                <div>
                    <b>${esc(x.nombre)}</b>
                    <small>
                        ${esc(x.opcion)} × ${x.cantidad}
                    </small>
                </div>

                <div>
                    <b>
                        ${money(
                            x.precio_unitario * x.cantidad
                        )}
                    </b>

                    <button
                        class="remove"
                        onclick="removeItem(${i})"
                    >
                        Treure
                    </button>
                </div>

            </div>
        `).join('')
        : '<p>La comanda és buida.</p>';

    $('#cartTotal').textContent = money(
        cart.reduce(
            (a, x) =>
                a + x.precio_unitario * x.cantidad,
            0
        )
    );

    $('#checkoutBtn').disabled = !cart.length;

    $('#cartDrawer').classList.remove('hidden');
}

window.removeItem = i => {
    cart.splice(i, 1);
    save();
    openCart();
};


// =====================================================
// TIPO DE PEDIDO
// =====================================================

function cartType() {
    let hasTortell = false;
    let hasChristmas = false;

    cart.forEach(x => {
        const p = products.find(
            p => p.id === x.producto_id
        );

        if (isTortell(p)) {
            hasTortell = true;
        } else {
            hasChristmas = true;
        }
    });

    if (hasTortell && hasChristmas) {
        return 'mixed';
    }

    return hasTortell ? 'tortell' : 'christmas';
}


// =====================================================
// FECHA DE ENTREGA
// =====================================================

function setDeliveryDate() {
    const el = $('#deliveryDate');

    if (!el) {
        return;
    }

    const type = cartType();

    if (type === 'mixed') {
        alert(
            'Els productes de Nadal i els Tortells ' +
            's’han de demanar per separat.'
        );

        return false;
    }

    if (type === 'tortell') {
        el.min = addDays(7);
        el.removeAttribute('max');

    } else {
        if (christmasClosed()) {
            alert(
                'El termini de comandes de Nadal ' +
                'ha finalitzat.'
            );

            return false;
        }

        el.min = todayString();
        el.max = NADAL_LAST_DELIVERY;
    }

    if (
        !el.value ||
        el.value < el.min ||
        (el.max && el.value > el.max)
    ) {
        el.value = el.min;
    }

    const help = el.parentElement.querySelector('small');

    if (help) {
        help.textContent =
            type === 'tortell'
                ? 'Els Tortells requereixen 7 dies d’antelació.'
                : 'Últim dia de comandes: 20/12. Entregues fins al 24/12.';
    }

    return true;
}


// =====================================================
// NOTIFICACIÓN EMAIL
// =====================================================

async function sendNotification(code) {
    try {
        await api(
            'functions/v1/notificar-nueva-comanda',
            {
                method: 'POST',
                body: JSON.stringify({
                    codigo: code
                })
            }
        );

        return true;

    } catch (e) {
        console.error(
            'Comanda guardada, però l’avís per correu ha fallat.',
            e
        );

        return false;
    }
}


// =====================================================
// ENVIAR PEDIDO
// =====================================================

async function submit(e) {
    e.preventDefault();

    if (!cart.length) {
        return;
    }

    if (!setDeliveryDate()) {
        return;
    }

    const f = new FormData(e.target);
    const d = Object.fromEntries(f.entries());

    $('#formStatus').textContent = 'Enviant…';

    const payload = {
        nombre_cliente: d.nombre_cliente,
        telefono: d.telefono,
        email: d.email || null,

        fecha_entrega_prevista:
            d.fecha_entrega_prevista,

        direccion: d.direccion || null,
        poblacion: d.poblacion || null,

        metodo_entrega: d.metodo_entrega,
        metodo_pago: d.metodo_pago,

        notas_cliente: d.notas_cliente || null,

        consentimiento_datos: true,

        lineas: cart.map(x => ({
            producto_id: x.producto_id,
            opcion_id: x.opcion_id,
            cantidad: x.cantidad
        }))
    };

    try {
        const result = await api(
            'rest/v1/rpc/crear_pedido_seguro',
            {
                method: 'POST',
                body: JSON.stringify({
                    p_pedido: payload
                })
            }
        );

        const code =
            typeof result === 'string'
                ? result
                : result.codigo;

        await sendNotification(code);

        $('.checkout').innerHTML = `
            <div class="success">

                <img
                    src="assets/logo-dolcos-de-sempre.jpg"
                    alt="Dolços de Sempre"
                    width="120"
                >

                <h2>Comanda rebuda!</h2>

                <p>Referència</p>

                <b>${esc(code)}</b>

                <p>
                    Data prevista:
                    <strong>
                        ${
                            new Date(
                                d.fecha_entrega_prevista +
                                'T12:00:00'
                            ).toLocaleDateString('ca-ES')
                        }
                    </strong>
                </p>

                <p>
                    No s'ha fet cap pagament.
                    La botiga es posarà en contacte
                    amb tu per confirmar-la.
                </p>

            </div>
        `;

        cart = [];
        save();

    } catch (err) {
        console.error(err);

        $('#formStatus').textContent =
            'No s’ha pogut enviar la comanda. ' +
            'Comprova la data i torna-ho a provar.';
    }
}


// =====================================================
// AVISO NAVIDEÑO
// =====================================================

function showChristmasNotice() {
    if (todayString() > NADAL_LAST_ORDER) {
        return;
    }

    if (
        sessionStorage.getItem(
            'dds-christmas-notice-2026'
        )
    ) {
        return;
    }

    const overlay = document.createElement('div');

    overlay.id = 'christmasNotice';

    overlay.style.cssText = `
        position:fixed;
        inset:0;
        z-index:9999;
        background:rgba(0,0,0,.65);
        display:flex;
        align-items:center;
        justify-content:center;
        padding:20px;
    `;

    overlay.innerHTML = `
        <div style="
            background:#fffdf9;
            padding:35px 25px;
            width:100%;
            max-width:460px;
            text-align:center;
            position:relative;
            border:2px solid #b58a3b;
            box-shadow:0 20px 60px rgba(0,0,0,.2);
        ">

            <button id="closeChristmasNotice"
                aria-label="Tancar avís"
                style="
                    position:absolute;
                    right:12px;
                    top:10px;
                    background:none;
                    border:0;
                    font-size:26px;
                    cursor:pointer;
                "
            >×</button>

            <img
                src="assets/logo-dolcos-de-sempre.jpg"
                alt="Dolços de Sempre"
                style="
                    width:110px;
                    height:110px;
                    object-fit:cover;
                    border-radius:50%;
                "
            >

            <p style="
                color:#b58a3b;
                letter-spacing:2px;
                font-size:12px;
                font-weight:bold;
            ">
                DOLÇOS DE SEMPRE
            </p>

            <h2 style="
                font-family:Georgia,serif;
                font-size:29px;
                line-height:1.2;
            ">
                🎄 ÚLTIMS DIES PER FER COMANDES
            </h2>

            <p style="line-height:1.7;">
                El diumenge
                <strong>20 de desembre</strong>
                és l'últim dia per fer
                les teves comandes de Nadal.
            </p>

            <p>
                No et quedis sense els teus
                dolços preferits!
            </p>

            <button id="acceptChristmasNotice"
                style="
                    background:#191713;
                    color:white;
                    padding:14px 24px;
                    border:0;
                    cursor:pointer;
                    margin-top:12px;
                    width:100%;
                "
            >
                Entesos, veure el catàleg
            </button>

        </div>
    `;

    document.body.appendChild(overlay);

    const close = () => {
        sessionStorage.setItem(
            'dds-christmas-notice-2026',
            'true'
        );

        overlay.remove();
    };

    $('#closeChristmasNotice').onclick = close;
    $('#acceptChristmasNotice').onclick = close;
}


// =====================================================
// EVENTOS
// =====================================================

$('#filters').onclick = e => {
    if (e.target.dataset.filter) {
        filter = e.target.dataset.filter;

        document.querySelectorAll(
            '#filters button'
        ).forEach(b => {
            b.classList.toggle(
                'active',
                b === e.target
            );
        });

        render();
    }
};

document.querySelectorAll(
    '[data-close]'
).forEach(b => {
    b.onclick = () =>
        $('#' + b.dataset.close)
            .classList.add('hidden');
});

$('#cartBtn').onclick = openCart;

$('#checkoutBtn').onclick = () => {
    if (!setDeliveryDate()) {
        return;
    }

    $('#cartDrawer').classList.add('hidden');
    $('#checkoutModal').classList.remove('hidden');
};

document.querySelector(
    '[name=metodo_entrega]'
).onchange = e => {
    $('#deliveryFields').classList.toggle(
        'hidden',
        e.target.value !== 'Entrega local'
    );
};

$('#orderForm').onsubmit = submit;


// =====================================================
// INICIO
// =====================================================

save();
load();
showChristmasNotice();
