'use strict';
const SERVICIO = 'https://script.google.com/macros/s/AKfycbwyBzEOTTvDTDp9Q05JP0UeeEtCvbUwFdni_Ra2_eDdqten2Qxs4HScjk6CQAoJhRLmzQ/exec';
const $ = (id) => document.getElementById(id);
const plata = (n) => '$' + Number(n).toLocaleString('es-AR');
const TIPOS = [
  ['comen', 'Comen y toman', ''],
  ['comenNo', 'Comen, no toman', ''],
  ['toman', 'Solo toman', 'Van, pero no comen'],
  ['ninos', 'Niños', '']
];
let estado = null, mio = null, privado = null, clave = '';
const cuenta = { comen: 1, comenNo: 0, toman: 0, ninos: 0 };
let elegidos = new Set();
const equipo = { si: false, n: 1, ayuda: 'compras', ensalada: '' };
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
  const n = estado.confirmados;
  $('conteo').hidden = n == null;
  if (n == null) return;
  $('conteo').textContent = (!n ? 'Todavía no confirma nadie. Puedes ser de los primeros.' : n === 1 ? 'Ya confirmó 1 persona.' : 'Ya confirmaron ' + n + ' personas.')
    + ' Equipo de logística: ' + deCuantos() + (estado.equipo.ensaladas ? ' en las compras y ' + estado.equipo.ensaladas + ' con ensaladas.' : '.');
}
const COMPRAS = 'para ayudar con las compras: carbón, hielo, bebida, pan y descartables.';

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
  salidas.equipo = contador('¿Cuántos de ustedes se suman?', '', (d) => { equipo.n += d; });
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
function esEnsalada(n) { return /^Ensalada/.test(n); }
function ensaladas() { return estado.aportes.filter((a) => esEnsalada(a.nombre)); }
function conEnsalada() { return equipo.si && equipo.ayuda !== 'compras' && !$('equipo').hidden; }
/* La ensalada del equipo se elige arriba, así que sale de "¿Qué llevas?" para no pedirla dos veces. */
function cambioEquipo() {
  actualizarEquipo();
  if (conEnsalada()) for (const n of [...elegidos]) if (esEnsalada(n)) { equipo.ensalada = equipo.ensalada || n; elegidos.delete(n); }
  actualizarEquipo(); pintarAportes();
}
/* Pueden sumarse los adultos que llegan antes del festejo. */
function actualizarEquipo() {
  const e = estado.equipo, pueden = cuenta.comen + cuenta.comenNo + (tarde() ? 0 : cuenta.toman), sinCompras = !!e && e.quedan === 0,
    libres = ensaladas().filter((a) => a.quedan > 0), lleno = sinCompras && !libres.length;
  $('equipo').hidden = !e || !pueden;
  if (!e) return;
  const max = Math.min(pueden, 10, e.quedan == null ? 10 : e.quedan), s = salidas.equipo;
  equipo.n = Math.max(1, Math.min(equipo.n, max));
  if (lleno) equipo.si = false;
  if (sinCompras && equipo.ayuda === 'compras') equipo.ayuda = 'casa';
  if (!libres.length) equipo.ayuda = 'compras';
  if (!libres.some((a) => a.nombre === equipo.ensalada)) equipo.ensalada = '';
  $('notaEquipo').textContent = lleno ? 'El equipo está completo por ahora (' + deCuantos() + '). Se abren lugares a medida que confirma más gente: puedes volver a este enlace y sumarte.'
    : 'Puedes ayudar con las compras, el ' + estado.fecha.toLowerCase() + ' a las ' + e.hora + ', o encargarte de una ensalada. En las compras van ' + deCuantos() + '.';
  $('opcionesEquipo').hidden = lleno;
  document.querySelector('input[name=equipo][value=' + (equipo.si ? 'si' : 'no') + ']').checked = true;
  $('enQue').hidden = !equipo.si;
  const opcion = (v, titulo, nota, libre) => {
    const r = el('input', { type: 'radio', name: 'ayuda', value: v, checked: equipo.ayuda === v, disabled: !libre });
    r.onchange = () => { equipo.ayuda = v; cambioEquipo(); document.querySelector('input[name=ayuda][value=' + v + ']').focus(); };
    return el('label', { className: 'op' }, r, el('span', {}, titulo, el('small', { textContent: nota })));
  };
  const cubiertas = 'Las ensaladas ya están cubiertas';
  $('ayuda').replaceChildren(
    opcion('compras', 'Las compras', (sinCompras ? 'Completo por ahora: van ' : 'A las ' + e.hora + '. Van ') + deCuantos(), !sinCompras),
    opcion('casa', 'Una ensalada hecha en casa', libres.length ? 'La traes lista a las ' + estado.hora : cubiertas, libres.length),
    opcion('loreto', 'Una ensalada preparada en Loreto', libres.length ? 'La preparas ahí, ' + (e.horaEnsalada ? 'a las ' + e.horaEnsalada : 'antes de las ' + estado.hora) : cubiertas, libres.length));
  $('cual').hidden = !conEnsalada();
  $('ensaladas').replaceChildren(...ensaladas().map((a) => {
    const r = el('input', { type: 'radio', name: 'ensalada', value: a.nombre, checked: equipo.ensalada === a.nombre, disabled: !a.quedan });
    r.onchange = () => { equipo.ensalada = a.nombre; };
    return el('label', { className: 'op' }, r, el('span', {}, a.nombre, el('small', { textContent: cuantoFalta(a) })));
  }));
  s.fila.hidden = !equipo.si || equipo.ayuda !== 'compras' || pueden < 2;
  s.n.textContent = equipo.n; s.menos.disabled = equipo.n <= 1; s.mas.disabled = equipo.n >= max;
}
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
  actualizarEquipo();
  const soloToman = cuenta.toman && !comen;
  $('notaAportes').textContent = soloToman ? 'Si solo toman, llevar algo es opcional.' : 'Elige hasta ' + estado.max + '. Lo que ya está cubierto aparece apagado.';
  const a = estado.adelanto, deAmigos = amigos.reduce((s, x) => s + adelantoDe(x), 0),
    monto = comen * a.come + cuenta.toman * a.toma + cuenta.ninos * a.nino + deAmigos, p = [];
  if (monto) p.push(el('p', {}, el('strong', { textContent: 'Adelanto para las compras: ' + plata(monto) }), (deAmigos ? ', con el de ' + (amigos.length === 1 ? 'tu amigo' : 'tus amigos') : '') + '. ' + pronto() + ' Al confirmar te decimos dónde.'));
  if (cuenta.toman && !a.toma) p.push(el('p', { textContent: 'Quienes solo toman no adelantan.' }));
  if (comen && cuenta.toman + cuenta.comen) p.push(el('p', { textContent: 'Después del festejo, la comida se divide entre quienes comieron y las bebidas entre quienes tomaron.' + (monto ? ' El adelanto se descuenta.' : '') }));
  else if (comen) p.push(el('p', { textContent: 'Después del festejo, la comida se divide entre quienes comieron.' + (monto ? ' El adelanto se descuenta.' : '') }));
  else if (cuenta.toman) p.push(el('p', { textContent: 'Después del festejo, las bebidas se dividen entre todos los que tomaron.' }));
  $('plata').replaceChildren(...p); $('plata').hidden = !p.length;
}
function pintarAportes() {
  const visibles = estado.aportes.filter((a) => !conEnsalada() || !esEnsalada(a.nombre)), grupos = [...new Set(visibles.map((a) => a.grupo))], total = [];
  elegidos = new Set([...elegidos].filter((n) => estado.aportes.some((a) => a.nombre === n && a.quedan > 0)));
  for (const g of grupos) {
    const lista = el('div', { className: 'lista' }), t = el('p', { className: 'grupo', textContent: g });
    lista.setAttribute('role', 'group'); lista.setAttribute('aria-label', g);
    for (const a of visibles.filter((x) => x.grupo === g)) {
      const libre = a.quedan > 0, c = el('input', { type: 'checkbox', value: a.nombre, checked: elegidos.has(a.nombre), disabled: !libre });
      c.dataset.libre = libre ? '1' : '';
      c.onchange = () => { c.checked ? elegidos.add(a.nombre) : elegidos.delete(a.nombre); tope(); };
      lista.append(el('label', { className: 'op' }, c, el('span', {}, a.nombre, el('small', { textContent: cuantoFalta(a) }))));
    }
    total.push(t, lista);
  }
  $('aportes').replaceChildren(...total);
  tope();
}
function tope() {
  for (const c of $('aportes').querySelectorAll('input')) c.disabled = !c.dataset.libre || (elegidos.size + (conEnsalada() ? 1 : 0) >= estado.max && !c.checked);
}
function viene() { return document.querySelector('input[name=viene]:checked').value === 'si'; }
document.querySelectorAll('input[name=viene]').forEach((r) => { r.onchange = () => { $('van').hidden = $('orden').hidden = !viene(); $('notaNo').hidden = viene() || !amigos.length; $('enviar').textContent = viene() ? 'Confirmar' : 'Avisar que no puedo'; }; });

function fallo(texto) { $('error').textContent = texto; $('error').hidden = !texto; if (texto) $('error').scrollIntoView({ block: 'center' }); }

$('form').onsubmit = async (e) => {
  e.preventDefault(); fallo('');
  const nombre = $('nombre').value.trim(), va = viene();
  if (nombre.length < 2) { fallo('Escribe tu nombre.'); $('nombre').focus(); return; }
  if (va && cuenta.comen + cuenta.comenNo + cuenta.toman + cuenta.ninos < 1) { fallo('Indica cuántas personas van.'); return; }
  const sinNombre = va && amigos.find((a) => a.nombre.trim().length < 2);
  if (sinNombre) { fallo('Escribe el nombre de tu amigo.'); $('amigo-' + sinNombre.k).focus(); return; }
  if (va && conEnsalada() && !equipo.ensalada) { fallo('Elige qué ensalada haces.'); return; }
  const b = $('enviar'), antes = b.textContent;
  b.disabled = true; b.textContent = 'Guardando...';
  recordar();
  try {
    const r = await pedir({ accion: 'anotar', clave, nombre, viene: va, ...cuenta, tarde: tarde(), equipo: equipo.si && !$('equipo').hidden && !conEnsalada() ? equipo.n : 0, ayuda: conEnsalada() ? equipo.ayuda : '', amigos: va ? amigos.map(({ k, nombre, tipo, tarde }) => ({ k, nombre: nombre.trim(), tipo, tarde: tipo === 'toma' && tarde })) : [], aportes: va ? [...elegidos, ...(conEnsalada() ? [equipo.ensalada] : [])] : [], otro: va ? $('otro').value : '', comentario: $('comentario').value });
    if (r.estado) { estado = r.estado; pintarConteo(); }
    if (!r.ok && !mio && !clave && estado && !estado.abierto) { mostrarCerrado(); return; }
    if (!r.ok) { pintarAportes(); actualizar(); fallo(r.error); return; }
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
    const van = [[mio.comen, 'come y toma', 'comen y toman'], [mio.comenNo, 'come, no toma', 'comen, no toman'], [mio.toman, 'solo toma', 'solo toman'], [mio.ninos, 'niño', 'niños']]
      .filter((x) => x[0]).map((x) => x[0] + ' ' + (x[0] === 1 ? x[1] : x[2]) + (mio.tarde && x[1] === 'solo toma' ? ' (después de las 00:00)' : ''));
    fila('Van', van.join('; '));
    const con = mio.amigos || [];
    fila(con.length === 1 ? 'Tu amigo' : 'Tus amigos', con.map((a) => a.nombre + ' (' + COME.find((x) => x[0] === a.tipo)[1].toLowerCase() + (a.tarde ? ', después de las 00:00' : '') + ')').join('; '));
    if (mio.equipo) fila('Equipo de logística', (mio.equipo > 1 ? 'Van ' + mio.equipo + ', a' : 'A') + ' las ' + estado.equipo.hora + ', ' + COMPRAS);
    const suya = mio.ayuda ? mio.aportes.find(esEnsalada) : '';
    if (suya) fila('Equipo de logística', suya + (mio.ayuda === 'casa' ? ', hecha en casa. La traes lista a las ' + estado.hora + '.' : ', preparada en Loreto ' + (estado.equipo.horaEnsalada ? 'a las ' + estado.equipo.horaEnsalada : 'antes de las ' + estado.hora) + '.'));
    fila('Llevas', [...mio.aportes.filter((a) => a !== suya), mio.otro].filter(Boolean).join(', '));
    p.push(dl);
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
    equipo.si = mio.equipo > 0 || !!mio.ayuda; equipo.n = mio.equipo || 1; equipo.ayuda = mio.ayuda || 'compras';
    equipo.ensalada = mio.ayuda ? mio.aportes.find(esEnsalada) || '' : ''; elegidos.delete(equipo.ensalada);
    amigos = (mio.amigos || []).map(({ k, nombre, tipo, tarde }) => ({ k, nombre, tipo, tarde })); $('notaNo').hidden = mio.viene || !amigos.length;
  }
  pintarCuentas(); pintarAmigos(); actualizar(); pintarAportes();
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
