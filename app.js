'use strict';
const SERVICIO = 'https://script.google.com/macros/s/AKfycbwyBzEOTTvDTDp9Q05JP0UeeEtCvbUwFdni_Ra2_eDdqten2Qxs4HScjk6CQAoJhRLmzQ/exec';
const $ = (id) => document.getElementById(id);
const plata = (n) => '$' + Number(n).toLocaleString('es-AR');
const TIPOS = [
  ['comen', 'Comen y toman', ''],
  ['comenNo', 'Comen, no toman', ''],
  ['toman', 'Solo toman', 'No comen y pueden llegar después de las 00:00']
];
let estado = null, mio = null, privado = null, clave = '';
const cuenta = { comen: 1, comenNo: 0, toman: 0 };
let elegidos = new Set();
const equipo = { si: false, compras: false, n: 1, donde: 'casa' };
let amigos = [];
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
  menos.onclick = () => { cambiar(-1); actualizar(); }; mas.onclick = () => { cambiar(1); actualizar(); };
  const fila = el('div', { className: 'cuenta' }, el('div', {}, titulo, nota ? el('small', { textContent: nota }) : null), el('div', { className: 'pasos' }, menos, n, mas));
  return { menos, mas, n, fila };
}
function pintarCuentas() {
  $('cuentas').replaceChildren(...TIPOS.map(([k, titulo, nota]) => (salidas[k] = contador(titulo, nota, (d) => { cuenta[k] += d; })).fila));
  salidas.equipo = contador('¿Cuántos de ustedes van a las compras?', '', (d) => { equipo.n += d; });
  $('cuantosEquipo').replaceChildren(salidas.equipo.fila);
}
/* Pide transferir temprano, sin bloquear la confirmación. Con la clave de excepción la fecha ya pasó. */
function pronto() { return 'Si puedes, transfiere al confirmar' + (estado.abierto && estado.hasta ? ' o a más tardar el ' + estado.hasta : '') + ', porque con eso hacemos las compras.'; }
/* Amigos que no están en el grupo: cada uno con su nombre y su adelanto */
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
    const quitar = el('button', { type: 'button', className: 'quitar', textContent: 'Quitar a este amigo' });
    quitar.onclick = () => { amigos = amigos.filter((x) => x !== a); pintarAmigos(); actualizar(); };
    texto();
    return el('div', { className: 'recuadro amigo' }, el('label', { className: 'grupo', htmlFor: nombre.id, textContent: 'Nombre y apellido de tu amigo' }), nombre,
      opciones('tres', 'come-' + a.k, COME, a.tipo, (v) => { a.tipo = v; texto(); actualizar(); }), llega, paga, quitar);
  }));
  $('sumar').textContent = amigos.length ? 'Sumar a otro amigo' : 'Sumar a un amigo que no está en el grupo';
  $('sumar').hidden = amigos.length >= estado.maxAmigos || !(estado.abierto || clave);
}
$('sumar').onclick = () => {
  const a = { k: nuevoId().slice(0, 8), nombre: '', tipo: 'come', tarde: false };
  amigos.push(a); pintarAmigos(); actualizar(); $('amigo-' + a.k).focus();
};
function tarde() { return document.querySelector('input[name=tarde]:checked').value === 'si'; }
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
function temprano() { return cuenta.comen + cuenta.comenNo + (tarde() ? 0 : cuenta.toman); }
function sirve(a) { return temprano() > 0 || (gasta(a) ? a.grupo === 'Para tomar' && !/brindis|hielo/i.test(a.nombre) : !/mesas|carne|parlante/i.test(a.nombre)); }
function visibles() { return estado.aportes.filter((a) => sirve(a) && (!gasta(a) || equipo.si)); }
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
document.querySelectorAll('input[name=tarde]').forEach((r) => { r.onchange = cambioEquipo; });
function actualizar() {
  const comen = cuenta.comen + cuenta.comenNo;
  for (const [k] of TIPOS) {
    const s = salidas[k];
    s.n.textContent = cuenta[k];
    s.menos.disabled = cuenta[k] <= 0;
    s.mas.disabled = cuenta[k] >= 10;
  }
  $('llegada').hidden = !cuenta.toman;
  cambioEquipo();
  const a = estado.adelanto, deAmigos = amigos.reduce((s, x) => s + adelantoDe(x), 0),
    monto = comen * a.come + cuenta.toman * a.toma + deAmigos, p = [];
  if (monto) p.push(el('p', {}, el('strong', { textContent: 'Adelanto para las compras: ' + plata(monto) }), (deAmigos ? ', con el de ' + (amigos.length === 1 ? 'tu amigo' : 'tus amigos') : '') + '. ' + pronto() + ' Al confirmar te decimos dónde.'));
  if (cuenta.toman && !a.toma) p.push(el('p', { textContent: 'Quienes solo toman no adelantan.' }));
  if (comen && cuenta.toman + cuenta.comen) p.push(el('p', { textContent: 'Después del festejo, la comida se divide entre quienes comieron y las bebidas entre quienes tomaron.' + (monto ? ' El adelanto se descuenta.' : '') }));
  else if (comen) p.push(el('p', { textContent: 'Después del festejo, la comida se divide entre quienes comieron.' + (monto ? ' El adelanto se descuenta.' : '') }));
  else if (cuenta.toman) p.push(el('p', { textContent: 'Después del festejo, las bebidas se dividen entre todos los que tomaron.' }));
  $('plata').replaceChildren(...p); $('plata').hidden = !p.length;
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
document.querySelectorAll('input[name=viene]').forEach((r) => { r.onchange = () => { $('van').hidden = $('orden').hidden = !viene(); $('notaNo').hidden = viene() || !amigos.length; $('enviar').textContent = viene() ? 'Confirmar' : 'Avisar que no puedo'; }; });

function fallo(texto) { $('error').textContent = texto; $('error').hidden = !texto; if (texto) $('error').scrollIntoView({ block: 'center' }); }

$('form').onsubmit = async (e) => {
  e.preventDefault(); fallo('');
  const nombre = $('nombre').value.trim(), va = viene();
  if (nombre.length < 2) { fallo('Escribe tu nombre.'); $('nombre').focus(); return; }
  if (va && cuenta.comen + cuenta.comenNo + cuenta.toman < 1) { fallo('Indica cuántas personas van.'); return; }
  const sinNombre = va && amigos.find((a) => a.nombre.trim().length < 2);
  if (sinNombre) { fallo('Escribe el nombre de tu amigo.'); $('amigo-' + sinNombre.k).focus(); return; }
  const mias = va ? activos() : [], enEquipo = va && equipo.si, otro = enEquipo ? $('otro').value.trim() : '';
  if (enEquipo && !equipo.compras && !otro && !mias.some(gastaNombre)) { fallo('Elige de qué te encargas en el equipo, o marca "Esta vez no".'); return; }
  const b = $('enviar'), antes = b.textContent;
  b.disabled = true; b.textContent = 'Guardando...';
  recordar();
  try {
    const r = await pedir({ accion: 'anotar', clave, nombre, viene: va, ...cuenta, tarde: tarde(), equipo: enEquipo && equipo.compras ? equipo.n : 0, ayuda: mias.some(esEnsalada) ? equipo.donde : '', amigos: va ? amigos.map(({ k, nombre, tipo, tarde }) => ({ k, nombre: nombre.trim(), tipo, tarde: tipo === 'toma' && tarde })) : [], aportes: mias, otro, comentario: $('comentario').value });
    if (r.estado) { estado = r.estado; pintarConteo(); }
    if (!r.ok && !mio && !clave && estado && !estado.abierto) { mostrarCerrado(); return; }
    if (!r.ok) { actualizar(); fallo(r.error); return; }
    mio = r.mio; privado = r.privado || null; mostrarListo();
  } catch (x) { fallo('No hubo respuesta. Revisa tu conexión y toca Confirmar de nuevo; no te anotas dos veces.'); }
  finally { b.disabled = false; b.textContent = antes; }
};

/* Después de confirmar */
function cajaAdelantos(deben) {
  const caja = el('div', { className: 'recuadro' });
  if (deben.some((x) => !x.recibido)) {
    caja.append(el('p', { textContent: privado.transferir ? 'Transfiere a: ' + privado.transferir : 'Quien organiza te dice dónde transferir.' }));
    if (privado.transferir) {
      const k = el('button', { type: 'button', className: 'boton b', textContent: 'Copiar' });
      k.onclick = async () => { try { await navigator.clipboard.writeText(privado.transferir); k.textContent = 'Copiado'; } catch (e) { k.textContent = 'Mantén presionado el dato para copiarlo'; } };
      caja.append(k);
    }
    if (deben.some((x) => !x.recibido && !x.transfirio)) caja.append(el('p', { textContent: pronto().replace('transfiere al confirmar', 'transfiere ahora') }));
  }
  for (const x of deben) {
    caja.append(el('p', { className: 'debe' }, el('strong', { textContent: x.titulo + ': ' + plata(x.adelanto) })));
    if (x.recibido) { caja.append(el('p', { textContent: 'Ya lo recibimos. Gracias.' })); continue; }
    const quien = x.transfirio ? null : el('input', { type: 'text', id: 'titular-' + (x.amigo || 'mio'), maxLength: 60, autocomplete: 'off', value: mio.titular || (mio.amigos.find((a) => a.titular) || {}).titular || '' });
    if (quien) {
      quien.setAttribute('autocapitalize', 'words');
      caja.append(el('label', { className: 'titular', htmlFor: quien.id, textContent: '¿A nombre de quién sale la transferencia?' }), quien);
    } else if (x.titular) caja.append(el('p', { textContent: 'Sale a nombre de ' + x.titular + '.' }));
    const t = el('button', { type: 'button', className: 'boton' + (x.transfirio ? ' b' : ''), textContent: x.transfirio ? 'Marcaste que transferiste. Deshacer' : 'Ya transferí' });
    if (x.amigo) t.setAttribute('aria-label', t.textContent + ': ' + x.titulo);
    const aviso = el('div', { className: 'error', hidden: true }); aviso.setAttribute('role', 'alert');
    t.onclick = async () => {
      if (quien && quien.value.trim().length < 2) { aviso.textContent = 'Escribe a nombre de quién sale la transferencia.'; aviso.hidden = false; quien.focus(); return; }
      const antes = t.textContent; t.disabled = true; t.textContent = 'Guardando...'; aviso.hidden = true;
      try { const r = await pedir({ accion: 'transferi', valor: !x.transfirio, amigo: x.amigo, titular: quien ? quien.value.trim() : '' }); if (!r.ok) throw r.error; mio = r.mio; privado = r.privado; mostrarListo(); }
      catch (e) { t.disabled = false; t.textContent = antes; aviso.textContent = 'No se pudo guardar. Prueba de nuevo.'; aviso.hidden = false; }
    };
    caja.append(t, aviso);
  }
  return caja;
}
function mostrarListo() {
  $('form').hidden = true; $('cerrado').hidden = true;
  const c = $('listo'), nombre = mio.nombre.split(' ')[0], p = [];
  p.push(el('section', {}, el('h2', { textContent: mio.viene ? 'Listo, ' + nombre + '. Te esperamos.' : 'Gracias por avisar, ' + nombre + '.' })));
  if (mio.viene) {
    const dl = el('dl'), fila = (t, d) => d && dl.append(el('dt', { textContent: t }), el('dd', { textContent: d }));
    fila('Lugar', privado.lugar || 'Todavía falta completarlo. Vuelve a abrir este enlace más adelante.');
    fila('Cómo llegar', privado.llegar);
    const van = [[mio.comen, 'come y toma', 'comen y toman'], [mio.comenNo, 'come, no toma', 'comen, no toman'], [mio.toman, 'solo toma', 'solo toman']]
      .filter((x) => x[0]).map((x) => x[0] + ' ' + (x[0] === 1 ? x[1] : x[2]) + (mio.tarde && x[1] === 'solo toma' ? ' (después de las 00:00)' : ''));
    fila('Van', van.join('; '));
    const con = mio.amigos || [];
    fila(con.length === 1 ? 'Tu amigo' : 'Tus amigos', con.map((a) => a.nombre + ' (' + COME.find((x) => x[0] === a.tipo)[1].toLowerCase() + (a.tarde ? ', después de las 00:00' : '') + ')').join('; '));
    if (mio.equipo) fila('Compras', (mio.equipo > 1 ? 'Van ' + mio.equipo + ', a' : 'A') + ' las ' + estado.equipo.hora + ': ' + compras(mio.aportes));
    const llevas = mio.aportes.filter(gastaNombre), modo = mio.ayuda === 'casa' ? ' (la llevas lista a las ' + estado.hora + ')' : mio.ayuda ? ' (la preparas en Loreto ' + (estado.equipo.horaEnsalada ? 'a las ' + estado.equipo.horaEnsalada : 'antes de las ' + estado.hora) + ')' : '';
    fila('Te encargas de', [...llevas.map((a) => a + (esEnsalada(a) ? modo : horaDe(a) ? ' (lo llevas a las ' + horaDe(a) + ')' : '')), mio.otro].filter(Boolean).join(', '));
    for (const n in CONSEJO) if (llevas.includes(n)) fila('Para el ' + n.toLowerCase(), CONSEJO[n]);
    fila('Das una mano', mio.aportes.filter((a) => !gastaNombre(a)).join(', '));
    p.push(dl);
    if (mio.equipo || llevas.length || mio.otro) p.push(el('p', { className: 'recuadro', textContent: $('tickets').textContent }));
    const deben = [{ ...mio, titulo: 'Adelanto' }, ...con.map((a) => ({ ...a, titulo: 'Adelanto de ' + a.nombre, amigo: a.k }))].filter((x) => x.adelanto);
    if (deben.length) p.push(cajaAdelantos(deben));
    p.push(el('p', { className: 'orden', textContent: $('orden').textContent }));
  }
  const otra = el('button', { type: 'button', className: 'boton b', textContent: 'Cambiar mi respuesta' });
  otra.onclick = () => { mostrarForm(); scrollTo(0, 0); };
  p.push(otra, el('p', { className: 'nota', textContent: 'Abre este mismo enlace en este celular para ver o cambiar tu respuesta.' }));
  if (!estado.abierto && estado.conClave && !clave) p.push(cajaClave('¿Te dieron una clave para sumar personas?'));
  c.replaceChildren(...p); c.hidden = false; c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'start' });
}
function mostrarForm() {
  if (mio) {
    $('nombre').value = mio.nombre; $('otro').value = mio.otro; $('comentario').value = mio.comentario;
    document.querySelector('input[name=viene][value=' + (mio.viene ? 'si' : 'no') + ']').checked = true;
    document.querySelector('input[name=tarde][value=' + (mio.tarde ? 'si' : 'no') + ']').checked = true;
    $('van').hidden = $('orden').hidden = !mio.viene; $('enviar').textContent = mio.viene ? 'Guardar cambios' : 'Avisar que no puedo';
    if (mio.viene) for (const k in cuenta) cuenta[k] = mio[k];
    elegidos = new Set(mio.aportes);
    equipo.si = mio.equipo > 0 || !!mio.otro || mio.aportes.some(gastaNombre); equipo.compras = mio.equipo > 0; equipo.n = mio.equipo || 1; equipo.donde = mio.ayuda || 'casa';
    amigos = (mio.amigos || []).map(({ k, nombre, tipo, tarde }) => ({ k, nombre, tipo, tarde })); $('notaNo').hidden = mio.viene || !amigos.length;
  }
  pintarCuentas(); pintarAmigos(); actualizar();
  $('listo').hidden = true; $('form').hidden = false;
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
      pintarConteo(); $('cerrado').hidden = true; mostrarForm(); scrollTo(0, 0); $('nombre').focus({ preventScroll: true });
    } catch (x) { decir('No hubo respuesta. Prueba de nuevo.'); }
    finally { b.disabled = false; b.textContent = 'Usar la clave'; }
  };
  return el('div', { className: 'recuadro clave' }, el('label', { className: 'titular', htmlFor: 'clave', textContent: titulo }), campo, b, aviso);
}
/* Llegó después del cierre: el texto lo manda el servidor. */
function mostrarCerrado() {
  $('form').hidden = true; $('hasta').hidden = true; $('conteo').hidden = true;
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
    if (mio) mostrarListo(); else if (!estado.abierto) mostrarCerrado(); else mostrarForm();
  } catch (e) { $('cargando').hidden = true; $('caida').hidden = false; }
}
$('reintentar').onclick = abrir;
abrir();
