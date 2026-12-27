'use strict';
const SERVICIO = 'https://script.google.com/macros/s/AKfycbwyBzEOTTvDTDp9Q05JP0UeeEtCvbUwFdni_Ra2_eDdqten2Qxs4HScjk6CQAoJhRLmzQ/exec';
const $ = (id) => document.getElementById(id);
const plata = (n) => '$' + Number(n).toLocaleString('es-AR');
const TIPOS = [
  ['comen', 'Comen y toman', ''],
  ['comenNo', 'Comen, no toman', ''],
  ['toman', 'Solo toman', 'Van, pero no comen'],
  ['ninos', 'Niños', ''],
  ['sinCarne', 'De los que comen, ¿cuántos no comen carne?', '']
];
let estado = null, mio = null, privado = null;
const cuenta = { comen: 1, comenNo: 0, toman: 0, ninos: 0, sinCarne: 0 };
let elegidos = new Set();

function nuevoId() { return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
let id = null;
try { id = localStorage.getItem('fiesta2027'); } catch (e) {}
const conocido = /^[a-f0-9]{32}$/.test(id || '');
if (!conocido) id = nuevoId();
function recordar() { try { localStorage.setItem('fiesta2027', id); } catch (e) {} }

function el(tag, props, ...hijos) {
  const n = Object.assign(document.createElement(tag), props || {});
  n.append(...hijos.filter((h) => h != null));
  return n;
}
async function pedir(datos) {
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 40000);
  try {
    // Texto plano y sin credenciales: así funciona sin cuenta y también con varias cuentas de Google abiertas.
    const r = await fetch(SERVICIO, datos
      ? { method: 'POST', body: JSON.stringify({ id, ...datos }), credentials: 'omit', signal: corte.signal }
      : { credentials: 'omit', signal: corte.signal });
    return await r.json();
  } finally { clearTimeout(reloj); }
}

/* Formulario */
const salidas = {};
function pintarCuentas() {
  $('cuentas').replaceChildren(...TIPOS.map(([k, titulo, nota]) => {
    const menos = el('button', { type: 'button', textContent: '\u2212' }), mas = el('button', { type: 'button', textContent: '+' }), n = el('output');
    menos.setAttribute('aria-label', 'Quitar uno: ' + titulo); mas.setAttribute('aria-label', 'Sumar uno: ' + titulo);
    n.setAttribute('aria-label', titulo);
    menos.onclick = () => { cuenta[k]--; actualizar(); }; mas.onclick = () => { cuenta[k]++; actualizar(); };
    const fila = el('div', { className: 'cuenta' }, el('div', {}, titulo, nota ? el('small', { textContent: nota }) : null), el('div', { className: 'pasos' }, menos, n, mas));
    salidas[k] = { menos, mas, n, fila };
    return fila;
  }));
}
function actualizar() {
  const comen = cuenta.comen + cuenta.comenNo;
  cuenta.sinCarne = Math.min(cuenta.sinCarne, comen);
  for (const [k] of TIPOS) {
    const s = salidas[k];
    s.n.textContent = cuenta[k];
    s.menos.disabled = cuenta[k] <= 0;
    s.mas.disabled = cuenta[k] >= (k === 'sinCarne' ? comen : 10);
  }
  salidas.sinCarne.fila.hidden = !comen;
  $('llegada').hidden = !cuenta.toman;
  const soloToman = cuenta.toman && !comen;
  $('notaAportes').textContent = soloToman ? 'Si solo toman, llevar algo es opcional.' : 'Elige hasta ' + estado.max + '. Lo que ya está cubierto aparece apagado.';
  const a = estado.adelanto, monto = comen * a.come + cuenta.toman * a.toma + cuenta.ninos * a.nino, p = [];
  if (monto) p.push(el('p', {}, el('strong', { textContent: 'Adelanto para las compras: ' + plata(monto) }), '. Al confirmar te decimos dónde transferir. Puedes confirmar ahora y transferir después.'));
  if (cuenta.toman && !a.toma) p.push(el('p', { textContent: 'Quienes solo toman no adelantan.' }));
  if (comen && cuenta.toman + cuenta.comen) p.push(el('p', { textContent: 'Después de la fiesta, la comida se divide entre quienes comieron y las bebidas entre quienes tomaron.' + (monto ? ' El adelanto se descuenta.' : '') }));
  else if (comen) p.push(el('p', { textContent: 'Después de la fiesta, la comida se divide entre quienes comieron.' + (monto ? ' El adelanto se descuenta.' : '') }));
  else if (cuenta.toman) p.push(el('p', { textContent: 'Después de la fiesta, las bebidas se dividen entre todos los que tomaron.' }));
  $('plata').replaceChildren(...p); $('plata').hidden = !p.length;
}
function pintarAportes() {
  const grupos = [...new Set(estado.aportes.map((a) => a.grupo))], total = [];
  elegidos = new Set([...elegidos].filter((n) => estado.aportes.some((a) => a.nombre === n && a.quedan > 0)));
  for (const g of grupos) {
    const lista = el('div', { className: 'lista' }), t = el('p', { className: 'grupo', textContent: g });
    lista.setAttribute('role', 'group'); lista.setAttribute('aria-label', g);
    for (const a of estado.aportes.filter((x) => x.grupo === g)) {
      const libre = a.quedan > 0, c = el('input', { type: 'checkbox', value: a.nombre, checked: elegidos.has(a.nombre), disabled: !libre });
      c.dataset.libre = libre ? '1' : '';
      c.onchange = () => { c.checked ? elegidos.add(a.nombre) : elegidos.delete(a.nombre); tope(); };
      lista.append(el('label', { className: 'op' }, c, el('span', {}, a.nombre, el('small', { textContent: !libre ? 'Ya está cubierto' : a.quedan === 1 ? 'Falta 1' : 'Faltan ' + a.quedan }))));
    }
    total.push(t, lista);
  }
  $('aportes').replaceChildren(...total);
  tope();
}
function tope() {
  for (const c of $('aportes').querySelectorAll('input')) c.disabled = !c.dataset.libre || (elegidos.size >= estado.max && !c.checked);
}
function viene() { return document.querySelector('input[name=viene]:checked').value === 'si'; }
document.querySelectorAll('input[name=viene]').forEach((r) => { r.onchange = () => { $('van').hidden = !viene(); $('enviar').textContent = viene() ? 'Confirmar' : 'Avisar que no puedo'; }; });

function fallo(texto) { $('error').textContent = texto; $('error').hidden = !texto; if (texto) $('error').scrollIntoView({ block: 'center' }); }

$('form').onsubmit = async (e) => {
  e.preventDefault(); fallo('');
  const nombre = $('nombre').value.trim(), va = viene();
  if (nombre.length < 2) { fallo('Escribe tu nombre.'); $('nombre').focus(); return; }
  if (va && cuenta.comen + cuenta.comenNo + cuenta.toman + cuenta.ninos < 1) { fallo('Indica cuántas personas van.'); return; }
  const b = $('enviar'), antes = b.textContent;
  b.disabled = true; b.textContent = 'Guardando...';
  recordar();
  try {
    const r = await pedir({ accion: 'anotar', nombre, viene: va, ...cuenta, tarde: document.querySelector('input[name=tarde]:checked').value === 'si', aportes: va ? [...elegidos] : [], otro: va ? $('otro').value : '', comentario: $('comentario').value });
    if (r.estado) estado = r.estado;
    if (!r.ok) { pintarAportes(); actualizar(); fallo(r.error); return; }
    mio = r.mio; privado = r.privado || null; mostrarListo();
  } catch (x) { fallo('No hubo respuesta. Revisa tu conexión y toca Confirmar de nuevo; no te anotas dos veces.'); }
  finally { b.disabled = false; b.textContent = antes; }
};

/* Después de confirmar */
function mostrarListo() {
  $('form').hidden = true; $('cerrado').hidden = true;
  const c = $('listo'), nombre = mio.nombre.split(' ')[0], p = [];
  p.push(el('section', {}, el('h2', { textContent: mio.viene ? 'Listo, ' + nombre + '. Te esperamos.' : 'Gracias por avisar, ' + nombre + '.' })));
  if (mio.viene) {
    const dl = el('dl'), fila = (t, d) => d && dl.append(el('dt', { textContent: t }), el('dd', { textContent: d }));
    fila('Lugar', privado.lugar || 'Todavía falta completarlo. Vuelve a abrir este enlace más adelante.');
    fila('Cómo llegar', privado.llegar);
    const van = [[mio.comen, 'come y toma', 'comen y toman'], [mio.comenNo, 'come, no toma', 'comen, no toman'], [mio.toman, 'solo toma', 'solo toman'], [mio.ninos, 'niño', 'niños']]
      .filter((x) => x[0]).map((x) => x[0] + ' ' + (x[0] === 1 ? x[1] : x[2]) + (mio.tarde && x[1] === 'solo toma' ? ' (después de las 00:00)' : ''));
    fila('Van', van.join('; '));
    fila('Llevas', [...mio.aportes, mio.otro].filter(Boolean).join(', '));
    p.push(dl);
    if (mio.adelanto) {
      const caja = el('div', { className: 'recuadro' }, el('p', {}, el('strong', { textContent: 'Adelanto: ' + plata(mio.adelanto) })));
      if (mio.recibido) caja.append(el('p', { textContent: 'Ya lo recibimos. Gracias.' }));
      else {
        caja.append(el('p', { textContent: privado.transferir ? 'Transfiere a: ' + privado.transferir : 'Quien organiza te dice dónde transferir.' }));
        if (privado.transferir) {
          const k = el('button', { type: 'button', className: 'boton b', textContent: 'Copiar' });
          k.onclick = async () => { try { await navigator.clipboard.writeText(privado.transferir); k.textContent = 'Copiado'; } catch (e) { k.textContent = 'Mantén presionado el dato para copiarlo'; } };
          caja.append(k);
        }
        const t = el('button', { type: 'button', className: 'boton' + (mio.transfirio ? ' b' : ''), textContent: mio.transfirio ? 'Marcaste que transferiste. Deshacer' : 'Ya transferí' });
        const aviso = el('div', { className: 'error', hidden: true }); aviso.setAttribute('role', 'alert');
        t.onclick = async () => {
          const antes = t.textContent; t.disabled = true; t.textContent = 'Guardando...'; aviso.hidden = true;
          try { const r = await pedir({ accion: 'transferi', valor: !mio.transfirio }); if (!r.ok) throw r.error; mio = r.mio; privado = r.privado; mostrarListo(); }
          catch (x) { t.disabled = false; t.textContent = antes; aviso.textContent = 'No se pudo guardar. Prueba de nuevo.'; aviso.hidden = false; }
        };
        caja.append(t, aviso);
      }
      p.push(caja);
    }
  }
  const otra = el('button', { type: 'button', className: 'boton b', textContent: 'Cambiar mi respuesta' });
  otra.onclick = () => { mostrarForm(); scrollTo(0, 0); };
  p.push(otra, el('p', { className: 'nota', textContent: 'Abre este mismo enlace en este celular para ver o cambiar tu respuesta.' }));
  c.replaceChildren(...p); c.hidden = false; c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'start' });
}
function mostrarForm() {
  if (mio) {
    $('nombre').value = mio.nombre; $('otro').value = mio.otro; $('comentario').value = mio.comentario;
    document.querySelector('input[name=viene][value=' + (mio.viene ? 'si' : 'no') + ']').checked = true;
    document.querySelector('input[name=tarde][value=' + (mio.tarde ? 'si' : 'no') + ']').checked = true;
    $('van').hidden = !mio.viene; $('enviar').textContent = mio.viene ? 'Guardar cambios' : 'Avisar que no puedo';
    if (mio.viene) for (const k in cuenta) cuenta[k] = mio[k];
    elegidos = new Set(mio.aportes);
  }
  pintarCuentas(); pintarAportes(); actualizar();
  $('listo').hidden = true; $('form').hidden = false;
}

async function abrir() {
  $('caida').hidden = true; $('cargando').hidden = false;
  try {
    const r = await pedir(conocido ? { accion: 'mio' } : null);
    if (!r.ok || !r.estado) throw new Error(r.error);
    estado = r.estado; mio = r.mio || null; privado = r.privado || null;
    $('fecha').textContent = estado.fecha; $('hora').textContent = estado.hora; $('hora2').textContent = 'A las ' + estado.hora;
    $('hasta').textContent = 'Confirma hasta el ' + estado.hasta; $('hasta').hidden = !estado.hasta;
    $('cargando').hidden = true;
    if (mio) mostrarListo(); else if (!estado.abierto) $('cerrado').hidden = false; else mostrarForm();
  } catch (e) { $('cargando').hidden = true; $('caida').hidden = false; }
}
$('reintentar').onclick = abrir;
abrir();
