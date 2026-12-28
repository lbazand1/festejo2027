'use strict';
const SERVICIO = 'https://script.google.com/macros/s/AKfycbwyBzEOTTvDTDp9Q05JP0UeeEtCvbUwFdni_Ra2_eDdqten2Qxs4HScjk6CQAoJhRLmzQ/exec';
const $ = (id) => document.getElementById(id);
const plata = (n) => '$' + Number(n).toLocaleString('es-AR');
let estado = null, mio = null, privado = null, clave = '';
/* Paso 1: quien se anota y las personas que van con él, cada una con su nombre y lo que come o toma */
const yo = { tipo: 'come', tarde: false };
let amigos = [];
let elegidos = new Set();
const equipo = { si: false, compras: false, n: 1, donde: 'casa' };
const COME = [['come', 'Come y toma'], ['comeNo', 'Come, no toma'], ['toma', 'Solo toma']];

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

/* Cuántos van, sin nombres */
function deCuantos() { const e = estado.equipo; return e.personas + (e.cupo == null ? '' : ' de ' + Math.max(e.cupo, e.personas)); }
function pintarConteo() {
  const n = estado.confirmados, t = estado.equipo.total;
  $('conteo').hidden = n == null;
  if (n == null) return;
  $('conteo').textContent = (!n ? 'Todavía no confirma nadie. Puedes ser de los primeros.' : n === 1 ? 'Ya confirmó 1 persona.' : 'Ya confirmaron ' + n + ' personas.')
    + (!t ? ' En el equipo de logística todavía no hay nadie.' : ' En el equipo de logística ' + (t === 1 ? 'hay 1 persona.' : 'hay ' + t + ' personas.'));
}
/* El carbón y el hielo se nombran solo mientras nadie del equipo los haya elegido */
function compras(mios) { return [...['Carbón', 'Hielo'].filter((n) => !mios.includes(n) && estado.aportes.some((a) => a.nombre === n && a.quedan > 0)).map((n) => n.toLowerCase()), 'agua', 'pan', 'descartables', 'bolsas de basura'].join(', ') + ' y lo que nadie haya elegido de la lista. ' + porQue(); }
function porQue() { return 'Vamos a las ' + estado.equipo.hora + ' porque el 31 las tiendas cierran temprano.'; }

/* Formulario */
const salidas = {};
function contador(titulo, nota, cambiar) {
  const menos = el('button', { type: 'button', textContent: '\u2212' }), mas = el('button', { type: 'button', textContent: '+' }), n = el('output');
  menos.setAttribute('aria-label', 'Quitar uno: ' + titulo); mas.setAttribute('aria-label', 'Sumar uno: ' + titulo);
  n.setAttribute('aria-label', titulo);
  menos.onclick = () => cambiar(-1); mas.onclick = () => cambiar(1);
  const fila = el('div', { className: 'cuenta' }, el('div', {}, titulo, nota ? el('small', { textContent: nota }) : null), el('div', { className: 'pasos' }, menos, n, mas));
  return { menos, mas, n, fila };
}
function pintarCuantos() {
  salidas.equipo = contador('¿Cuántos de ustedes van a las compras?', '', (d) => { equipo.n += d; actualizarEquipo(); });
  $('cuantosEquipo').replaceChildren(salidas.equipo.fila);
}
/* Pide transferir temprano, sin bloquear la confirmación. Con la clave de excepción la fecha ya pasó. */
function pronto() { return 'Si puedes, transfiere al confirmar' + (estado.abierto && estado.hasta ? ' o a más tardar el ' + estado.hasta : '') + ', porque con eso hacemos las compras.'; }
function adelantoDe(a) { return a.tipo === 'toma' ? estado.adelanto.toma : estado.adelanto.come; }
function opciones(clase, grupo, lista, valor, elegir) {
  return el('div', { className: clase }, ...lista.map(([v, t]) => {
    const r = el('input', { type: 'radio', name: grupo, checked: v === valor });
    r.onchange = () => elegir(v);
    return el('label', { className: 'op' }, r, el('span', { textContent: t }));
  }));
}
function pintarAmigos() {
  $('invitados').hidden = !estado.maxAmigos;
  $('amigos').replaceChildren(...amigos.map((a) => {
    const nombre = el('input', { type: 'text', id: 'amigo-' + a.k, maxLength: 60, value: a.nombre, autocomplete: 'off' });
    nombre.setAttribute('autocapitalize', 'words');
    nombre.oninput = () => { a.nombre = nombre.value; };
    const llega = el('div', { hidden: a.tipo !== 'toma' }, opciones('dos', 'llega-' + a.k, [[false, 'A las ' + estado.hora], [true, 'Después de las 00:00']], a.tarde, (v) => { a.tarde = v; }));
    const paga = el('p', { className: 'nota' });
    const texto = () => { const m = adelantoDe(a); llega.hidden = a.tipo !== 'toma'; paga.textContent = m ? 'Le toca un adelanto de ' + plata(m) + '.' : 'No le toca adelanto.'; };
    const quitar = el('button', { type: 'button', className: 'quitar', textContent: 'Quitar a esta persona' });
    quitar.onclick = () => { amigos = amigos.filter((x) => x !== a); pintarAmigos(); actualizar(); };
    texto();
    return el('div', { className: 'recuadro amigo' }, el('label', { className: 'grupo', htmlFor: nombre.id, textContent: 'Nombre y apellido' }), nombre,
      opciones('tres', 'come-' + a.k, COME, a.tipo, (v) => { a.tipo = v; texto(); actualizar(); }), llega, paga, quitar);
  }));
  $('sumar').textContent = amigos.length ? 'Sumar a otra persona' : 'Sumar a una persona';
  $('sumar').hidden = amigos.length >= estado.maxAmigos || !(estado.abierto || clave);
}
$('sumar').onclick = () => {
  const a = { k: nuevoId().slice(0, 8), nombre: '', tipo: 'come', tarde: false };
  amigos.push(a); pintarAmigos(); actualizar(); $('amigo-' + a.k).focus();
};
/* Todos los de esta anotación, según el formulario */
function gente() { return [yo, ...amigos]; }
function temprana(a) { return a.tipo !== 'toma' || !a.tarde; }
function cuantoFalta(a) { return !a.quedan ? 'Ya está cubierto' : a.quedan === 1 ? 'Falta 1' : 'Faltan ' + a.quedan; }
/* El carbón y el hielo tienen hora de llegada, para prender la parrilla a tiempo. */
function horaDe(n) { return /^(Carbón|Hielo)$/.test(n) ? estado.equipo.horaCarbon || '' : ''; }
const CONSEJO = { 'Carbón': 'Cómpralo antes de que cierren las tiendas.', 'Hielo': 'Cómpralo al final, después de lo demás, para que no se derrita, pero antes de que cierren las tiendas.' };
function detalle(a) { const h = horaDe(a.nombre); return cuantoFalta(a) + (a.quedan && h ? '. Se lleva a las ' + h : '') + (a.quedan && CONSEJO[a.nombre] ? '. ' + CONSEJO[a.nombre] : ''); }
function esEnsalada(n) { return /^Ensalada/.test(n); }
/* Lo que cuesta plata lo lleva solo el equipo de logística, así las cuentas salen de pocas personas. */
function gasta(a) { return a.grupo !== 'Para dar una mano'; }
function gastaNombre(n) { const a = estado.aportes.find((x) => x.nombre === n); return !a || gasta(a); }
/* Adultos que están antes del festejo. Quien llega después de las 00:00 ve solo lo que sirve a esa hora. */
function temprano() { return mio ? mio.comen + mio.comenNo + (mio.tarde ? 0 : mio.toman) + (mio.amigos || []).filter(temprana).length : 0; }
function sirve(a, antes) { return antes > 0 || (gasta(a) ? a.grupo === 'Para tomar' && !/brindis|hielo/i.test(a.nombre) : !/mesas|carne|parlante/i.test(a.nombre)); }
function visibles() { const antes = temprano(); return estado.aportes.filter((a) => sirve(a, antes) && (!gasta(a) || equipo.si)); }
/* Este bloque entra y sale de la página, por eso se guarda. */
const donde = $('donde'), notaCasa = $('casa'), notaLoreto = $('loreto');
function activos() { return visibles().map((a) => a.nombre).filter((n) => elegidos.has(n)); }
function actualizarEquipo() {
  const e = estado.equipo, antes = temprano(), libre = antes > 0 && e.quedan !== 0, max = Math.min(antes, 10, e.quedan == null ? 10 : e.quedan), s = salidas.equipo, c = $('compras');
  if (!libre) equipo.compras = false;
  equipo.n = Math.max(1, Math.min(equipo.n, max));
  document.querySelector('input[name=equipo][value=' + (equipo.si ? 'si' : 'no') + ']').checked = true;
  $('encargo').hidden = !equipo.si;
  $('opCompras').hidden = !antes;
  c.checked = equipo.compras; c.disabled = !libre;
  $('notaCompras').textContent = libre ? 'El ' + estado.fecha.toLowerCase() + ' a las ' + e.hora + ': ' + compras(activos()) + ' Van ' + deCuantos() + '.' : 'Completo por ahora: van ' + deCuantos() + '. Se abren lugares a medida que confirma más gente.';
  notaCasa.textContent = 'La llevas lista a las ' + estado.hora;
  notaLoreto.textContent = 'La preparas ahí ' + (e.horaEnsalada ? 'a las ' + e.horaEnsalada : 'antes de las ' + estado.hora);
  donde.querySelector('input[value=' + equipo.donde + ']').checked = true;
  s.fila.hidden = !equipo.compras || antes < 2;
  s.n.textContent = equipo.n; s.menos.disabled = equipo.n <= 1; s.mas.disabled = equipo.n >= max;
}
function cambioEquipo() { actualizarEquipo(); pintarAportes(); }
$('compras').onchange = () => { equipo.compras = $('compras').checked; actualizarEquipo(); };
document.querySelectorAll('input[name=donde]').forEach((r) => { r.onchange = () => { equipo.donde = r.value; }; });
document.querySelectorAll('input[name=equipo]').forEach((r) => { r.onchange = () => { equipo.si = r.value === 'si'; cambioEquipo(); }; });
document.querySelectorAll('input[name=yo]').forEach((r) => { r.onchange = () => { yo.tipo = r.value; actualizar(); }; });
document.querySelectorAll('input[name=tarde]').forEach((r) => { r.onchange = () => { yo.tarde = r.value === 'si'; }; });
function actualizar() {
  const todos = gente(), comen = todos.filter((x) => x.tipo !== 'toma').length, toman = todos.filter((x) => x.tipo !== 'comeNo').length, solo = todos.length - comen,
    monto = todos.reduce((t, x) => t + adelantoDe(x), 0), p = [];
  $('llegada').hidden = yo.tipo !== 'toma';
  if (monto) p.push(el('p', {}, el('strong', { textContent: 'Adelanto para las compras: ' + plata(monto) }), (comen > 1 ? ', por ' + comen + ' personas que comen' : '') + '. ' + pronto() + ' En el último paso te decimos dónde.'));
  if (solo && !estado.adelanto.toma) p.push(el('p', { textContent: 'Quienes solo toman no adelantan.' }));
  const parte = [comen ? 'la comida se divide entre quienes comieron' : '', toman ? 'las bebidas entre quienes tomaron' : ''].filter(Boolean).join(' y ');
  p.push(el('p', { textContent: 'Después del festejo, ' + (comen ? parte : 'las bebidas se dividen entre todos los que tomaron') + '.' + (monto ? ' El adelanto se descuenta.' : '') }));
  $('plata').replaceChildren(...p);
  pintarPasos(1);
}
function pintarGrupos(lista, conTitulo) {
  const total = [];
  for (const g of new Set(lista.map((a) => a.grupo))) {
    const caja = el('div', { className: 'lista' }), suyos = lista.filter((x) => x.grupo === g);
    caja.setAttribute('role', 'group'); caja.setAttribute('aria-label', g);
    for (const a of suyos) {
      const libre = a.quedan > 0, c = el('input', { type: 'checkbox', value: a.nombre, checked: elegidos.has(a.nombre), disabled: !libre });
      c.dataset.libre = libre ? '1' : '';
      c.onchange = () => { c.checked ? elegidos.add(a.nombre) : elegidos.delete(a.nombre); tope(); actualizarEquipo(); };
      caja.append(el('label', { className: 'op' }, c, el('span', {}, a.nombre, el('small', { textContent: detalle(a) }))));
    }
    if (conTitulo) total.push(el('p', { className: 'grupo', textContent: g }));
    total.push(caja);
    if (suyos.some((a) => esEnsalada(a.nombre))) total.push(donde);
  }
  return total;
}
function pintarAportes() {
  elegidos = new Set([...elegidos].filter((n) => estado.aportes.some((a) => a.nombre === n && a.quedan > 0)));
  const v = visibles(), ayudas = v.filter((a) => !gasta(a));
  $('encargos').replaceChildren(...pintarGrupos(v.filter(gasta), true));
  $('aportes').replaceChildren(...pintarGrupos(ayudas, false));
  $('ayudas').hidden = !ayudas.length;
  $('notaAportes').textContent = 'Es opcional y no te hace gastar. ' + (equipo.si ? 'Puedes elegir hasta ' + estado.max + ' cosas en total, contando las del equipo.' : 'Elige hasta ' + estado.max + '.');
  $('notaEncargo').textContent = 'Puedes ir a las compras, elegir hasta ' + estado.max + ' cosas de la lista, o las dos.';
  tope();
}
function tope() {
  const hay = activos();
  for (const c of document.querySelectorAll('#encargos input[type=checkbox], #aportes input')) c.disabled = !c.dataset.libre || (hay.length >= estado.max && !c.checked);
  donde.hidden = !hay.some(esEnsalada);
}
function viene() { return document.querySelector('input[name=viene]:checked').value === 'si'; }
function cambioViene() {
  const va = viene();
  $('van').hidden = !va; $('notaNo').hidden = va || !amigos.length; $('notaEnviar').hidden = !va || !!mio;
  $('enviar').textContent = !va ? 'Avisar que no puedo' : mio && mio.viene ? 'Guardar y seguir' : 'Confirmar';
  pintarPasos(1);
}
document.querySelectorAll('input[name=viene]').forEach((r) => { r.onchange = cambioViene; });

/* Pasos: 1 quiénes van, 2 en qué ayudas, 3 adelanto. El 4 es la respuesta completa, la que ve quien vuelve a abrir el enlace. */
let vista = 0;
function filasMias() { return [{ ...mio, titulo: 'Tu adelanto' }, ...(mio.amigos || []).map((a) => ({ ...a, titulo: 'Adelanto de ' + a.nombre, amigo: a.k }))].filter((x) => x.adelanto); }
function debe() { return mio.viene && filasMias().some((x) => !x.recibido); }
function pintarPasos(v) {
  const hay = v === 1 ? viene() && gente().some((x) => adelantoDe(x) > 0) : v < 4 && debe();
  $('pasos').hidden = v > 3 || (v === 1 && !viene());
  $('pasos').replaceChildren(...['Quiénes van', 'En qué ayudas', ...(hay ? ['Adelanto'] : [])].map((t, i) => {
    const li = el('li', { className: i + 1 === v ? 'va' : i + 1 < v ? 'fue' : '', textContent: (i + 1) + '. ' + t });
    if (i + 1 === v) li.setAttribute('aria-current', 'step');
    return li;
  }));
}
function ver(v, como) {
  vista = v;
  for (const k of ['form', 'ayuda', 'listo', 'cerrado']) $(k).hidden = true;
  fallo(''); fallo('', 'error2');
  if (v === 1) { pintarAmigos(); actualizar(); cambioViene(); $('form').hidden = false; }
  if (v === 2) { pintarAyuda(); $('ayuda').hidden = false; }
  if (v > 2) { pintarListo(); $('listo').hidden = false; }
  pintarPasos(v);
  // El botón Atrás del celular vuelve al paso anterior en lugar de cerrar la página.
  if (como !== 'atras') history[como === 'inicio' ? 'replaceState' : 'pushState']({ v }, '');
  if (como === 'inicio' && v === 1) return;
  if (v === 2) $('ayuda').focus({ preventScroll: true });
  if (v > 2) $('listo').focus({ preventScroll: true });
  (v < 4 && !$('pasos').hidden ? $('pasos') : v === 1 ? $('form') : $('listo')).scrollIntoView({ block: 'start' });
}
addEventListener('popstate', (e) => { const v = e.state && e.state.v; if (v && (v === 1 || mio) && estado) ver(v === 3 && !debe() ? 4 : v, 'atras'); });

function fallo(texto, donde) { const c = $(donde || 'error'); c.textContent = texto; c.hidden = !texto; if (texto) c.scrollIntoView({ block: 'center' }); }
async function guardar(boton, error, datos, seguir) {
  const antes = boton.textContent;
  boton.disabled = true; boton.textContent = 'Guardando...';
  recordar();
  try {
    const r = await pedir({ accion: 'anotar', clave, ...datos });
    if (r.estado) { estado = r.estado; pintarConteo(); }
    if (!r.ok && !mio && !clave && estado && !estado.abierto) { mostrarCerrado(); return; }
    if (!r.ok) { if (vista === 2) cambioEquipo(); fallo(r.error, error); return; }
    mio = r.mio; privado = r.privado || null; seguir();
  } catch (x) { fallo('No hubo respuesta. Revisa tu conexión y toca el botón de nuevo; no te anotas dos veces.', error); }
  finally { boton.disabled = false; if (boton.textContent === 'Guardando...') boton.textContent = antes; }
}

$('form').onsubmit = async (e) => {
  e.preventDefault(); fallo('');
  const nombre = $('nombre').value.trim(), va = viene();
  if (nombre.length < 2) { fallo('Escribe tu nombre.'); $('nombre').focus(); return; }
  const sinNombre = va && amigos.find((a) => a.nombre.trim().length < 2);
  if (sinNombre) { fallo('Escribe el nombre de cada persona que va contigo, o quítala.'); $('amigo-' + sinNombre.k).focus(); return; }
  // Lo que ya tenía elegido para ayudar se conserva, salvo lo que no sirve si ahora nadie llega temprano.
  const m = va && mio && mio.viene ? mio : { equipo: 0, ayuda: '', aportes: [], otro: '' }, antes = va ? gente().filter(temprana).length : 0,
    aportes = m.aportes.filter((n) => estado.aportes.some((a) => a.nombre === n && sirve(a, antes)));
  await guardar($('enviar'), 'error', {
    nombre, viene: va, comen: +(yo.tipo === 'come'), comenNo: +(yo.tipo === 'comeNo'), toman: +(yo.tipo === 'toma'), tarde: yo.tipo === 'toma' && yo.tarde,
    amigos: va ? amigos.map(({ k, nombre, tipo, tarde }) => ({ k, nombre: nombre.trim(), tipo, tarde: tipo === 'toma' && tarde })) : [],
    equipo: Math.min(m.equipo, antes), ayuda: aportes.some(esEnsalada) ? m.ayuda : '', aportes, otro: m.otro, comentario: $('comentario').value
  }, () => ver(mio.viene ? 2 : 4));
};

/* Paso 2: opcional, sobre una respuesta que ya está guardada */
function juntar(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1]; }
function pintarAyuda() {
  const con = (mio.amigos || []).map((a) => a.nombre), n = mio.comen + mio.comenNo + mio.toman + con.length;
  $('hecho').replaceChildren(el('strong', { textContent: 'Listo, ' + mio.nombre.split(' ')[0] + '. Ya quedó confirmado.' }),
    el('p', { textContent: (n < 2 ? '' : 'Van ' + n + ' personas' + (con.length === n - 1 ? ': ' + juntar(['tú', ...con]) : '') + '. ') + 'Este paso es opcional.' }));
  $('saltar').textContent = ayudaGuardada() ? 'Seguir sin cambios' : 'Saltar este paso';
  cambioEquipo();
}
function ayudaGuardada() { return mio.equipo > 0 || !!mio.otro || mio.aportes.length > 0; }
function despues() { ver(debe() ? 3 : 4); }
$('saltar').onclick = despues;
$('volver').onclick = () => ver(1);
$('ayuda').onsubmit = async (e) => {
  e.preventDefault(); fallo('', 'error2');
  const mias = activos(), otro = equipo.si ? $('otro').value.trim() : '', van = equipo.si && equipo.compras ? equipo.n : 0;
  if (equipo.si && !van && !otro && !mias.some(gastaNombre)) { fallo('Elige de qué te encargas en el equipo, o marca "Esta vez no".', 'error2'); return; }
  if (!mias.length && !van && !otro && !ayudaGuardada()) { despues(); return; }
  const { nombre, comen, comenNo, toman, tarde, comentario } = mio;
  await guardar($('seguir'), 'error2', {
    nombre, viene: true, comen, comenNo, toman, tarde, comentario, amigos: mio.amigos.map(({ k, nombre, tipo, tarde }) => ({ k, nombre, tipo, tarde })),
    equipo: van, ayuda: mias.some(esEnsalada) ? equipo.donde : '', aportes: mias, otro
  }, despues);
};

/* Después de confirmar */
function botonPago(items, texto) {
  const hechos = items.every((x) => x.transfirio), k = items.length > 1 ? 'todo' : items[0].amigo || 'mio', caja = el('div');
  const quien = hechos ? null : el('input', { type: 'text', id: 'titular-' + k, maxLength: 60, autocomplete: 'off', value: mio.titular || (mio.amigos.find((a) => a.titular) || {}).titular || '' });
  if (quien) {
    quien.setAttribute('autocapitalize', 'words');
    caja.append(el('label', { className: 'titular', htmlFor: quien.id, textContent: '¿A nombre de quién sale la transferencia?' }), quien);
  } else if (items[0].titular) caja.append(el('p', { textContent: 'Sale a nombre de ' + items[0].titular + '.' }));
  const b = el('button', { type: 'button', className: 'boton' + (hechos ? ' b' : ''), textContent: texto }), aviso = el('div', { className: 'error', hidden: true });
  if (items.length < 2 && items[0].amigo) b.setAttribute('aria-label', texto + ': ' + items[0].titulo);
  aviso.setAttribute('role', 'alert');
  b.onclick = async () => {
    if (quien && quien.value.trim().length < 2) { aviso.textContent = 'Escribe a nombre de quién sale la transferencia.'; aviso.hidden = false; quien.focus(); return; }
    b.disabled = true; b.textContent = 'Guardando...'; aviso.hidden = true;
    try {
      for (const x of items) {
        const r = await pedir({ accion: 'transferi', valor: !hechos, amigo: x.amigo, titular: quien ? quien.value.trim() : '' });
        if (!r.ok) throw r.error;
        mio = r.mio; privado = r.privado;
      }
      ver(vista, 'atras');
    } catch (e) { b.disabled = false; b.textContent = texto; aviso.textContent = 'No se pudo guardar. Prueba de nuevo.'; aviso.hidden = false; }
  };
  caja.append(b, aviso);
  return caja;
}
function cajaAdelantos(deben) {
  const caja = el('div', { className: 'recuadro' }), faltan = deben.filter((x) => !x.recibido && !x.transfirio), total = plata(faltan.reduce((t, x) => t + x.adelanto, 0)), varios = faltan.length > 1;
  const titulo = (x) => el('p', { className: 'debe' }, el('strong', { textContent: x.titulo + ': ' + plata(x.adelanto) }));
  if (varios) caja.append(el('p', {}, el('strong', { textContent: 'Adelanto en total: ' + total }), ', por ' + faltan.length + ' personas que comen.'));
  if (deben.some((x) => !x.recibido)) {
    caja.append(el('p', { textContent: privado.transferir ? 'Transfiere a: ' + privado.transferir : 'Quien organiza te dice dónde transferir.' }));
    if (privado.transferir) {
      const k = el('button', { type: 'button', className: 'boton b', textContent: 'Copiar' });
      k.onclick = async () => { try { await navigator.clipboard.writeText(privado.transferir); k.textContent = 'Copiado'; } catch (e) { k.textContent = 'Mantén presionado el dato para copiarlo'; } };
      caja.append(k);
    }
    if (faltan.length) caja.append(el('p', { textContent: pronto().replace('transfiere al confirmar', 'transfiere ahora') }));
  }
  // Lo común es transferir por todos juntos; quien prefiera pagar cada parte aparte la abre abajo.
  if (varios) caja.append(botonPago(faltan, 'Ya transferí los ' + total), el('details', {}, el('summary', { textContent: 'Transferir por separado' }), ...faltan.flatMap((x) => [titulo(x), botonPago([x], 'Ya transferí')])));
  else faltan.forEach((x) => caja.append(titulo(x), botonPago([x], 'Ya transferí')));
  for (const x of deben.filter((x) => !faltan.includes(x))) caja.append(titulo(x), x.recibido ? el('p', { textContent: 'Ya lo recibimos. Gracias.' }) : botonPago([x], 'Marcaste que transferiste. Deshacer'));
  return caja;
}
function pintarListo() {
  const c = $('listo'), nombre = mio.nombre.split(' ')[0], p = [], deben = mio.viene ? filasMias() : [], falta = vista === 3 && deben.some((x) => !x.recibido && !x.transfirio);
  p.push(el('section', {}, el('h2', { textContent: falta ? 'Último paso: el adelanto' : mio.viene ? 'Listo, ' + nombre + '. Te esperamos.' : 'Gracias por avisar, ' + nombre + '.' }),
    falta ? el('p', { className: 'nota', textContent: 'Tu anotación ya quedó confirmada. Solo falta transferir.' }) : null));
  if (vista === 3 && deben.length) p.push(cajaAdelantos(deben));
  if (mio.viene) {
    const dl = el('dl'), fila = (t, d) => d && dl.append(el('dt', { textContent: t }), el('dd', { textContent: d }));
    fila('Lugar', privado.lugar || 'Todavía falta completarlo. Vuelve a abrir este enlace más adelante.');
    fila('Cómo llegar', privado.llegar);
    const propios = mio.comen + mio.comenNo + mio.toman, noche = mio.tarde ? ' (después de las 00:00)' : '';
    if (propios === 1) fila('Tú', mio.comen ? 'Comes y tomas' : mio.comenNo ? 'Comes, no tomas' : 'Solo tomas' + noche);
    else fila('Van', [[mio.comen, 'come y toma', 'comen y toman'], [mio.comenNo, 'come, no toma', 'comen, no toman'], [mio.toman, 'solo toma', 'solo toman']]
      .filter((x) => x[0]).map((x) => x[0] + ' ' + (x[0] === 1 ? x[1] : x[2]) + (x[1] === 'solo toma' ? noche : '')).join('; '));
    const con = mio.amigos || [];
    fila(con.length === 1 ? 'Va contigo' : 'Van contigo', con.map((a) => a.nombre + ' (' + COME.find((x) => x[0] === a.tipo)[1].toLowerCase() + (a.tarde ? ', después de las 00:00' : '') + ')').join('; '));
    if (mio.equipo) fila('Compras', (mio.equipo > 1 ? 'Van ' + mio.equipo + ', a' : 'A') + ' las ' + estado.equipo.hora + ': ' + compras(mio.aportes));
    const llevas = mio.aportes.filter(gastaNombre), modo = mio.ayuda === 'casa' ? ' (la llevas lista a las ' + estado.hora + ')' : mio.ayuda ? ' (la preparas en Loreto ' + (estado.equipo.horaEnsalada ? 'a las ' + estado.equipo.horaEnsalada : 'antes de las ' + estado.hora) + ')' : '';
    fila('Te encargas de', [...llevas.map((a) => a + (esEnsalada(a) ? modo : horaDe(a) ? ' (lo llevas a las ' + horaDe(a) + ')' : '')), mio.otro].filter(Boolean).join(', '));
    for (const n in CONSEJO) if (llevas.includes(n)) fila('Para el ' + n.toLowerCase(), CONSEJO[n]);
    fila('Das una mano', mio.aportes.filter((a) => !gastaNombre(a)).join(', '));
    p.push(dl);
    if (mio.equipo || llevas.length || mio.otro) p.push(el('p', { className: 'recuadro', textContent: $('tickets').textContent }));
    if (vista !== 3 && deben.length) p.push(cajaAdelantos(deben));
    p.push(el('p', { className: 'orden', textContent: $('orden').textContent }));
  }
  const ir = (texto, v) => { const b = el('button', { type: 'button', className: 'boton b', textContent: texto }); b.onclick = () => { cargar(); ver(v); }; p.push(b); };
  ir(mio.viene ? 'Cambiar quiénes van' : 'Cambiar mi respuesta', 1);
  if (mio.viene) ir(ayudaGuardada() ? 'Cambiar en qué ayudo' : 'Ver en qué puedo ayudar', 2);
  p.push(el('p', { className: 'nota', textContent: 'Abre este mismo enlace en este celular para ver o cambiar tu respuesta.' }));
  if (!estado.abierto && estado.conClave && !clave) p.push(cajaClave('¿Te dieron una clave para sumar personas?'));
  c.replaceChildren(...p);
}
/* Pasa a los formularios lo que ya está guardado */
function cargar() {
  if (!mio) return;
  const marcar = (n, v) => { document.querySelector('input[name=' + n + '][value=' + v + ']').checked = true; };
  $('nombre').value = mio.nombre; $('otro').value = mio.otro; $('comentario').value = mio.comentario;
  marcar('viene', mio.viene ? 'si' : 'no');
  // Una anotación hecha antes de este cambio puede contar a varios sin nombre: aquí cada uno pide el suyo.
  const tipos = [['come', mio.comen], ['comeNo', mio.comenNo], ['toma', mio.toman]].flatMap(([t, n]) => Array(n).fill(t));
  yo.tipo = tipos[0] || 'come'; yo.tarde = mio.tarde;
  marcar('yo', yo.tipo); marcar('tarde', yo.tarde ? 'si' : 'no');
  amigos = [...tipos.slice(1).map((tipo) => ({ k: nuevoId().slice(0, 8), nombre: '', tipo, tarde: tipo === 'toma' && mio.tarde })), ...(mio.amigos || []).map(({ k, nombre, tipo, tarde }) => ({ k, nombre, tipo, tarde }))];
  elegidos = new Set(mio.aportes);
  equipo.si = mio.equipo > 0 || !!mio.otro || mio.aportes.some(gastaNombre); equipo.compras = mio.equipo > 0; equipo.n = mio.equipo || 1; equipo.donde = mio.ayuda || 'casa';
}

/* La clave se comprueba en el servidor, aquí y otra vez al guardar. */
function cajaClave(titulo) {
  const campo = el('input', { type: 'text', id: 'clave', maxLength: 60, autocomplete: 'off', spellcheck: false }), b = el('button', { type: 'button', className: 'boton', textContent: 'Usar la clave' }), aviso = el('div', { className: 'error', hidden: true });
  campo.setAttribute('autocapitalize', 'none'); aviso.setAttribute('role', 'alert');
  const decir = (t) => { aviso.textContent = t; aviso.hidden = !t; };
  campo.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); b.click(); } };
  b.onclick = async () => {
    const v = campo.value.trim(); decir('');
    if (!v) { decir('Escribe la clave.'); campo.focus(); return; }
    b.disabled = true; b.textContent = 'Revisando...';
    try {
      const r = await pedir({ accion: 'clave', clave: v });
      if (!r.ok) { decir(r.error); return; }
      clave = v; estado = r.estado; mio = r.mio || null; privado = r.privado || null;
      pintarConteo(); cargar(); ver(1); $('nombre').focus({ preventScroll: true });
    } catch (x) { decir('No hubo respuesta. Prueba de nuevo.'); }
    finally { b.disabled = false; b.textContent = 'Usar la clave'; }
  };
  return el('div', { className: 'recuadro clave' }, el('label', { className: 'titular', htmlFor: 'clave', textContent: titulo }), campo, b, aviso);
}
/* Llegó después del cierre: el texto lo manda el servidor. */
function mostrarCerrado() {
  $('form').hidden = true; $('pasos').hidden = true; $('hasta').hidden = true; $('conteo').hidden = true;
  $('cerrado').replaceChildren(el('p', { className: 'recuadro', textContent: estado.cerrado }), ...(estado.conClave ? [cajaClave('¿Te dieron una clave para anotarte?')] : []));
  $('cerrado').hidden = false; $('cerrado').focus(); $('cerrado').scrollIntoView({ block: 'center' });
}
async function abrir() {
  $('caida').hidden = true; $('cargando').hidden = false;
  try {
    const r = await pedir(conocido ? { accion: 'mio' } : null);
    if (!r.ok || !r.estado) throw new Error(r.error);
    estado = r.estado; mio = r.mio || null; privado = r.privado || null;
    $('fecha').textContent = estado.fecha; $('hora').textContent = estado.hora; $('hora2').textContent = 'A las ' + estado.hora;
    $('hasta').textContent = 'Confirma hasta el ' + estado.hasta; $('hasta').hidden = !estado.hasta;
    pintarConteo();
    $('cargando').hidden = true;
    if (mio) { cargar(); ver(4, 'inicio'); } else if (!estado.abierto) mostrarCerrado(); else ver(1, 'inicio');
  } catch (e) { $('cargando').hidden = true; $('caida').hidden = false; }
}
pintarCuantos();
$('reintentar').onclick = abrir;
abrir();
