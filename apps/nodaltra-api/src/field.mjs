import "./field.css";

const root = document.querySelector("#app");
const state = { user: null, scopes: [], scope: null, flow: null, receipt: null, busy: false, toastTimer: null };
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
}[char]));
const FLOW_DEFS = {
  sale_request: {
    title: "Quiero vender mi producción",
    intro: "Vamos a preparar la información para que tu equipo pueda revisar opciones de venta.",
    steps: [
      { key:"product", label:"¿Qué producto quieres vender?", help:"Escribe o dicta el nombre del producto. Por ejemplo: maíz, frijol, leche o miel.", kind:"text", required:true, placeholder:"Ej. maíz, frijol o miel" },
      { key:"quantity", label:"¿Cuánto producto tienes?", help:"Puedes poner una cantidad aproximada. Si todavía no la sabes, puedes continuar.", kind:"number", placeholder:"Ej. 40" },
      { key:"unit", label:"¿Cómo cuentas tu producto?", help:"Elige la forma que usas normalmente para contar tu producto.", kind:"choice", options:[["kg","Kilogramos"],["tonelada","Toneladas"],["costal","Costales"],["caja","Cajas"],["cabeza","Cabezas"],["litro","Litros"],["pieza","Piezas"],["otro","Otra unidad"]] },
      { key:"municipality", label:"¿En qué municipio tienes el producto?", help:"Escribe el municipio. No necesitamos tu dirección exacta.", kind:"text", placeholder:"Ej. Colón" },
      { key:"notes", label:"¿Hay algo más que debamos saber?", help:"Puedes agregar calidad, fecha de cosecha o cualquier detalle útil. Es opcional.", kind:"textarea", placeholder:"Escribe o dicta un detalle (opcional)" }
    ]
  },
  production_record: {
    title: "Compartir mi producción",
    intro: "Cuéntanos qué produjiste. Por ahora enviaremos la información al equipo para revisión; no modifica inventarios ni registros oficiales.",
    steps: [
      { key:"product", label:"¿Qué produjiste?", help:"Escribe o dicta el nombre del cultivo, producto o animal. Por ejemplo: frijol, jitomate o huevo.", kind:"text", required:true, placeholder:"Ej. frijol, jitomate o huevo" },
      { key:"quantity", label:"¿Cuánto produjiste?", help:"Anota la cantidad que tienes o que obtuviste.", kind:"number", placeholder:"Ej. 25" },
      { key:"unit", label:"¿En qué unidad lo medimos?", help:"Elige la unidad que usas en tu trabajo.", kind:"choice", options:[["kg","Kilogramos"],["tonelada","Toneladas"],["costal","Costales"],["caja","Cajas"],["cabeza","Cabezas"],["litro","Litros"],["pieza","Piezas"],["otro","Otra unidad"]] },
      { key:"municipality", label:"¿Dónde se produjo?", help:"Indica el municipio. No escribas tu domicilio.", kind:"text", placeholder:"Ej. Cadereyta" },
      { key:"observedOn", label:"¿Qué día fue la producción?", help:"Puedes elegir la fecha o dejarla sin llenar.", kind:"date" },
      { key:"notes", label:"¿Quieres agregar un detalle?", help:"Por ejemplo: variedad, calidad o si hubo alguna pérdida. Es opcional.", kind:"textarea", placeholder:"Un detalle que quieras recordar (opcional)" }
    ]
  },
  transport_request: {
    title: "Necesito transporte",
    intro: "Cuéntanos qué necesitas mover y entre qué lugares. No estás contratando un viaje todavía.",
    steps: [
      { key:"product", label:"¿Qué producto necesitas mover?", help:"Escribe o dicta el producto que necesita transporte.", kind:"text", required:true, placeholder:"Ej. pacas de forraje" },
      { key:"quantity", label:"¿Cuánto necesitas mover?", help:"Anota la cantidad aproximada. Puedes continuar si todavía no la sabes.", kind:"number", placeholder:"Ej. 60" },
      { key:"unit", label:"¿Cómo se mide la carga?", help:"Elige la unidad que más se acerque.", kind:"choice", options:[["kg","Kilogramos"],["tonelada","Toneladas"],["costal","Costales"],["caja","Cajas"],["cabeza","Cabezas"],["litro","Litros"],["pieza","Piezas"],["otro","Otra unidad"]] },
      { key:"originMunicipality", label:"¿De qué municipio sale la carga?", help:"Escribe el municipio de salida. No necesitamos una dirección exacta.", kind:"text", placeholder:"Municipio de origen" },
      { key:"destinationMunicipality", label:"¿A qué municipio debe llegar?", help:"Escribe el municipio de destino.", kind:"text", placeholder:"Municipio de destino" },
      { key:"neededOn", label:"¿Para qué día necesitas el transporte?", help:"Puedes elegir la fecha o dejarla pendiente.", kind:"date" },
      { key:"notes", label:"¿Hay algo especial que debamos saber?", help:"Por ejemplo: refrigeración, horario o condiciones de carga. Es opcional.", kind:"textarea", placeholder:"Detalle opcional" }
    ]
  },
  support_request: {
    title: "Necesito ayuda",
    intro: "Dinos qué parte se te está complicando. No hay problema si no sabes cómo se llama.",
    steps: [
      { key:"topic", label:"¿Con qué necesitas ayuda?", help:"Elige la opción que se parezca más a lo que necesitas.", kind:"choice", required:true, options:[["ventas","Vender mi producto"],["produccion","Registrar mi producción"],["transporte","Conseguir transporte"],["uso","Usar NODALTRA"],["otro","Otra cosa"]] },
      { key:"details", label:"Cuéntanos un poco más", help:"Escribe o dicta qué pasó. No compartas contraseñas, datos bancarios ni documentos personales.", kind:"textarea", placeholder:"¿Qué necesitas resolver?" }
    ]
  }
};
const fieldLabels = {
  product:"Producto", quantity:"Cantidad", unit:"Unidad", municipality:"Municipio",
  state:"Estado", notes:"Detalle", observedOn:"Fecha", originMunicipality:"Municipio de salida",
  originState:"Estado de salida", destinationMunicipality:"Municipio de destino",
  destinationState:"Estado de destino", neededOn:"Fecha necesaria", topic:"Tema", details:"Detalle"
};
function today() { const now=new Date(); return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10); }
function notify(message, error=false) {
  const node=$("#field-toast");
  if (!node) return;
  node.textContent=message;
  node.classList.toggle("error",error);
  node.classList.add("visible");
  clearTimeout(state.toastTimer);
  state.toastTimer=setTimeout(()=>node.classList.remove("visible"),4200);
}
async function api(path, options={}, retry=true) {
  const headers=new Headers(options.headers||{});
  if (state.scope) {
    headers.set("x-nodaltra-tenant-id",state.scope.tenantId);
    headers.set("x-nodaltra-location-id",state.scope.locationId);
  }
  if (options.body && !headers.has("content-type")) headers.set("content-type","application/json");
  let response=await fetch(path,{...options,headers,credentials:"same-origin",cache:"no-store"});
  if (response.status===401 && retry && !["/api/auth/refresh","/api/auth/login"].includes(path)) {
    const refreshed=await fetch("/api/auth/refresh",{method:"POST",credentials:"same-origin",cache:"no-store"});
    if (refreshed.ok) response=await fetch(path,{...options,headers,credentials:"same-origin",cache:"no-store"});
  }
  const body=await response.json().catch(()=>({}));
  if (!response.ok) {
    const error=new Error(body.message||body.error||"No se pudo completar. Intenta otra vez.");
    error.status=response.status; error.code=body.error; throw error;
  }
  return body;
}
function pendingInvitation() {
  const params=new URLSearchParams(location.hash.startsWith("#")?location.hash.slice(1):"");
  const token=params.get("token"),tenantId=params.get("tenantId"),locationId=params.get("locationId");
  return token&&tenantId&&locationId?{token,tenantId,locationId}:null;
}
async function acceptPendingInvitation() {
  const invitation=pendingInvitation();
  if (!invitation) return false;
  await api("/api/members/invitations/accept",{method:"POST",body:JSON.stringify(invitation)},false);
  history.replaceState(null,"",location.pathname+location.search);
  return true;
}
function showWelcome(message="") {
  document.title="NODALTRA Acompaña — Ayuda para el campo";
  root.innerHTML=
    '<main class="field-auth"><header class="field-brand"><span class="field-mark">N.</span><span><strong>NODALTRA</strong><small>AYUDA PARA EL CAMPO</small></span></header>'+
    '<section class="field-welcome"><span class="field-kicker">AQUÍ TE ACOMPAÑAMOS</span><h1>Tu trabajo en el campo, con más apoyo.</h1>'+
    '<p>No necesitas saber usar tecnología. Cuéntanos qué necesitas y te guiamos paso a paso.</p>'+
    '<button class="field-button field-button-light" type="button" data-action="about">¿Qué hace NODALTRA?</button></section>'+
    '<section class="field-login"><h2>Entrar a mi espacio</h2><p>'+(pendingInvitation()?"Recibiste una invitación. Entra con el correo al que fue enviada.":"Usa la cuenta que te compartió el equipo de NODALTRA.")+'</p>'+
    (message?'<p class="field-error" role="alert">'+esc(message)+'</p>':'')+
    '<form id="field-login-form"><label for="field-email">Correo electrónico</label><input id="field-email" name="email" type="email" autocomplete="username" inputmode="email" required>'+
    '<label for="field-password">Contraseña</label><input id="field-password" name="password" type="password" autocomplete="current-password" required>'+
    '<button class="field-button field-button-primary" type="submit">Entrar</button></form>'+
    '<p class="field-small">¿Todavía no tienes acceso? Pide una invitación al equipo que te está atendiendo. No compartas tu contraseña con nadie.</p></section>'+
    '<div id="field-toast" class="field-toast" role="status" aria-live="polite"></div></main>';
}
function showNoScope() {
  root.innerHTML=
    '<main class="field-auth"><header class="field-brand"><span class="field-mark">N.</span><span><strong>NODALTRA</strong><small>AYUDA PARA EL CAMPO</small></span></header>'+
    '<section class="field-login"><span class="field-kicker">ACCESO PENDIENTE</span><h1>Tu cuenta todavía no tiene un espacio asignado.</h1>'+
    '<p>Pide al equipo de NODALTRA que te envíe una invitación. No necesitas crear otra cuenta.</p>'+
    '<button class="field-button field-button-secondary" data-action="logout" type="button">Salir</button></section>'+
    '<div id="field-toast" class="field-toast" role="status" aria-live="polite"></div></main>';
}
function scopeOptions() {
  return state.scopes.map((scope,index)=>
    '<button class="field-action-card" data-scope-index="'+index+'" type="button"><strong>'+esc(scope.tenantName)+'</strong><span>'+esc(scope.locationName)+'</span></button>'
  ).join("");
}
function chooseScopeScreen() {
  root.innerHTML=
    '<main class="field-page"><header class="field-top"><a class="field-brand" href="/campo"><span class="field-mark">N.</span><span><strong>NODALTRA</strong><small>AYUDA PARA EL CAMPO</small></span></a></header>'+
    '<section class="field-card"><span class="field-kicker">TU ESPACIO</span><h1>¿En cuál lugar quieres trabajar?</h1><p>Elige el nombre de tu organización o unidad de trabajo.</p><div class="field-actions">'+scopeOptions()+'</div></section>'+
    '<div id="field-toast" class="field-toast" role="status" aria-live="polite"></div></main>';
}
function showNoFieldPermission() {
  root.innerHTML=
    '<main class="field-auth"><header class="field-brand"><span class="field-mark">N.</span><span><strong>NODALTRA</strong><small>AYUDA PARA EL CAMPO</small></span></header>'+
    '<section class="field-login"><span class="field-kicker">ACCESO LIMITADO</span><h1>Tu cuenta todavía no puede enviar solicitudes.</h1>'+
    '<p>Pide al responsable de tu organización que te habilite el acceso para registrar producción y solicitar servicios. No necesitas crear otra cuenta.</p>'+
    '<button class="field-button field-button-secondary" data-action="logout" type="button">Salir</button></section>'+
    '<div id="field-toast" class="field-toast" role="status" aria-live="polite"></div></main>';
}
function setScope(scope) {
  state.scope=scope;
  try { localStorage.setItem("nodaltra-field-scope",JSON.stringify({tenantId:scope.tenantId,locationId:scope.locationId})); } catch {}
  if (!scope.permissions?.includes("field.intake.submit")) return showNoFieldPermission();
  renderHome();
}
function draftKey() {
  return "nodaltra-field-drafts:v1:" + state.user.id + ":" + state.scope.tenantId + ":" + state.scope.locationId;
}
function readDrafts() {
  try {
    const value=JSON.parse(localStorage.getItem(draftKey())||"[]");
    return Array.isArray(value)?value.slice(0,15):[];
  } catch { return []; }
}
function writeDrafts(drafts) {
  try {
    localStorage.setItem(draftKey(),JSON.stringify(drafts.slice(0,15)));
    return true;
  } catch { return false; }
}
function persistDraft() {
  if (!state.flow) return false;
  const draft={id:state.flow.id,type:state.flow.type,stepIndex:state.flow.stepIndex,answers:state.flow.answers,updatedAt:new Date().toISOString()};
  const drafts=readDrafts().filter(item=>item.id!==draft.id);
  drafts.unshift(draft);
  return writeDrafts(drafts);
}
function removeDraft(id) {
  writeDrafts(readDrafts().filter(item=>item.id!==id));
}
function startFlow(type) {
  const definition=FLOW_DEFS[type];
  if (!definition) return;
  state.receipt=null;
  state.flow={id:crypto.randomUUID(),type,stepIndex:0,answers:{}};
  renderStep();
}
function resumeDraft(id) {
  const draft=readDrafts().find(item=>item.id===id);
  if (!draft || !FLOW_DEFS[draft.type]) return;
  state.flow={id:draft.id,type:draft.type,stepIndex:Math.min(Number(draft.stepIndex)||0,FLOW_DEFS[draft.type].steps.length-1),answers:draft.answers||{}};
  renderStep();
}
function renderHome() {
  document.title="NODALTRA Acompaña — Ayuda para el campo";
  const name=(state.user.displayName||state.user.email||"").split(/[ @]/)[0];
  const drafts=readDrafts();
  root.innerHTML=
    '<main class="field-page"><header class="field-top"><a class="field-brand" href="/campo" aria-label="NODALTRA inicio"><span class="field-mark">N.</span><span><strong>NODALTRA</strong><small>AYUDA PARA EL CAMPO</small></span></a>'+
    '<button class="field-icon-button" data-action="about" type="button">¿Qué es?</button></header>'+
    '<section class="field-hello"><span class="field-kicker">ESTAMOS CONTIGO</span><h1>Hola'+(name?', '+esc(name):'')+'. ¿Qué necesitas hacer?</h1><p>Elige una opción. Te iremos diciendo qué hacer en cada paso.</p>'+
    '<div class="field-say"><label for="field-intent">También puedes escribir lo que necesitas</label><div class="field-say-row"><input id="field-intent" type="text" placeholder="Ej. quiero vender mi cosecha"><button class="field-mic" data-action="listen-intent" type="button" aria-label="Hablar con NODALTRA">🎙</button></div><button class="field-button field-button-secondary" data-action="interpret" type="button">Ayúdame con esto</button><p class="field-small">Al usar el micrófono, tu navegador puede procesar la voz. No guardamos una grabación.</p></div></section>'+
    '<section class="field-section"><h2>¿Qué quieres hacer?</h2><div class="field-actions">'+
    '<button class="field-action-card" data-flow="sale_request" type="button"><span class="field-action-icon">🌾</span><strong>Quiero vender</strong><span>Mi cosecha o mis productos.</span></button>'+
    '<button class="field-action-card" data-flow="production_record" type="button"><span class="field-action-icon">🧺</span><strong>Registrar producción</strong><span>Anotar cuánto produje.</span></button>'+
    '<button class="field-action-card" data-flow="transport_request" type="button"><span class="field-action-icon">🚚</span><strong>Necesito transporte</strong><span>Mover mis productos.</span></button>'+
    '<button class="field-action-card" data-flow="support_request" type="button"><span class="field-action-icon">🤝</span><strong>Necesito ayuda</strong><span>Algo no me queda claro.</span></button></div></section>'+
    (drafts.length?'<section class="field-section"><h2>Lo que dejaste pendiente</h2><p class="field-small">Estos borradores están guardados en este teléfono.</p><div class="field-drafts">'+drafts.map(item=>'<article class="field-draft"><div><strong>'+esc(FLOW_DEFS[item.type]?.title||"Borrador")+'</strong><small>Guardado '+new Date(item.updatedAt).toLocaleDateString("es-MX")+'</small></div><button class="field-button field-button-secondary" data-resume="'+esc(item.id)+'" type="button">Continuar</button></article>').join("")+'</div><p class="field-small">En un teléfono compartido, otras personas que puedan abrirlo también podrían ver estos borradores.</p></section>':'')+
    '<footer class="field-footer"><span>'+esc(state.scope.tenantName)+' · '+esc(state.scope.locationName)+'</span><button data-action="logout" type="button">Salir de mi cuenta</button></footer>'+
    '<button class="field-help-fab" data-action="help" type="button">Necesito ayuda</button>'+
    '<div id="field-toast" class="field-toast" role="status" aria-live="polite"></div></main>';
}
function currentStep() {
  const definition=FLOW_DEFS[state.flow.type];
  return definition.steps[state.flow.stepIndex];
}
function renderStep() {
  const definition=FLOW_DEFS[state.flow.type];
  const step=currentStep();
  const current=state.flow.stepIndex+1;
  const progress=Math.round((current/definition.steps.length)*100);
  let control="";
  if (step.kind==="choice") {
    control='<div class="field-choice-list" data-help-id="answer" role="group" aria-label="'+esc(step.label)+'" tabindex="-1">'+step.options.map(option=>
      '<button type="button" class="field-choice" aria-pressed="'+(state.flow.answers[step.key]===option[0]?'true':'false')+'" data-choice="'+esc(option[0])+'">'+
      (state.flow.answers[step.key]===option[0]?'✓ ':'')+esc(option[1])+'</button>'
    ).join("")+'</div>';
  } else if (step.kind==="textarea") {
    control='<textarea id="field-answer" data-help-id="answer" rows="4" maxlength="500" placeholder="'+esc(step.placeholder||"")+'">'+esc(state.flow.answers[step.key]||"")+'</textarea>';
  } else {
    const type=step.kind==="number"?"number":step.kind==="date"?"date":"text";
    const extra=step.kind==="number"?' inputmode="decimal" min="0" step="any"':'';
    control='<input id="field-answer" data-help-id="answer" type="'+type+'"'+extra+' maxlength="120" placeholder="'+esc(step.placeholder||"")+'" value="'+esc(state.flow.answers[step.key]||(step.kind==="date"&&step.key==="observedOn"?today():""))+'">';
  }
  root.innerHTML=
    '<main class="field-page"><header class="field-top"><button class="field-back" data-action="cancel-flow" type="button">← Inicio</button><span class="field-step-label">PASO '+current+' DE '+definition.steps.length+'</span></header>'+
    '<section class="field-card field-flow-card"><div class="field-progress"><span style="width:'+progress+'%"></span></div><span class="field-kicker">'+esc(definition.title)+'</span><h1>'+esc(step.label)+'</h1><p>'+esc(step.help)+'</p>'+
    '<div class="field-control"><label for="field-answer">'+esc(fieldLabels[step.key]||"Tu respuesta")+'</label>'+control+'</div>'+
    '<div class="field-guide-actions"><button class="field-text-action" data-action="speak-step" type="button">🔊 Escuchar explicación</button><button class="field-text-action" data-action="highlight" type="button">◎ Muéstrame dónde tocar</button>'+
    ((step.kind==="text"||step.kind==="textarea")?'<button class="field-text-action" data-action="listen-answer" type="button">🎙 Dictar respuesta</button>':'')+'</div>'+
    '<p class="field-small" id="field-help-note">Puedes pedir que te lo expliquemos otra vez. No tienes que escribir más de lo necesario.</p>'+
    '<div class="field-step-actions"><button class="field-button field-button-primary" data-action="next-step" type="button">Continuar</button>'+
    '<button class="field-button field-button-secondary" data-action="previous-step" type="button" '+(state.flow.stepIndex===0?'disabled':'')+'>Volver</button>'+
    (!step.required?'<button class="field-skip" data-action="skip-step" type="button">No lo sé todavía</button>':'')+'</div>'+
    '<button class="field-save-link" data-action="save-draft" type="button">Guardar y continuar después</button></section>'+
    '<div id="field-toast" class="field-toast" role="status" aria-live="polite"></div></main>';
  const target=$("#field-answer")||$('[data-help-id="answer"]');
  if (target?.focus) target.focus({preventScroll:true});
}
function stepValue() {
  const step=currentStep();
  if (step.kind==="choice") return state.flow.answers[step.key]||"";
  return ($("#field-answer")?.value||"").trim();
}
function persistStepValue() {
  const step=currentStep();
  state.flow.answers[step.key]=stepValue();
}
function nextStep() {
  const step=currentStep();
  const value=stepValue();
  if (step.required && !value) {
    notify("Todavía falta esta respuesta. También puedes dictarla.",true);
    $("#field-answer")?.focus();
    return;
  }
  persistStepValue();
  if (state.flow.stepIndex< FLOW_DEFS[state.flow.type].steps.length-1) {
    state.flow.stepIndex+=1;
    persistDraft();
    renderStep();
  } else {
    persistDraft();
    renderReview();
  }
}
function summaryRows() {
  const answers=state.flow.answers;
  return Object.entries(answers).filter(([,value])=>value!==""&&value!==undefined&&value!==null).map(([key,value])=>
    '<div class="field-summary-row"><span>'+esc(fieldLabels[key]||key)+'</span><strong>'+esc(value)+'</strong></div>'
  ).join("")||'<p class="field-small">Todavía no agregaste detalles.</p>';
}
function renderReview() {
  const definition=FLOW_DEFS[state.flow.type];
  root.innerHTML=
    '<main class="field-page"><header class="field-top"><button class="field-back" data-action="cancel-flow" type="button">← Inicio</button><span class="field-step-label">REVISAR</span></header>'+
    '<section class="field-card"><span class="field-kicker">ANTES DE ENVIAR</span><h1>¿Así está bien?</h1><p>Revisa lo que nos contaste. Puedes volver y cambiar cualquier respuesta.</p>'+
    '<div class="field-summary">'+summaryRows()+'</div>'+
    '<label class="field-consent"><input id="field-consent" type="checkbox"><span>Autorizo enviar la información anterior, junto con el nombre y correo de mi cuenta, al equipo de mi organización en NODALTRA para que pueda dar seguimiento a mi solicitud.</span></label>'+
    '<p class="field-small">No se publicará un producto ni se contratará transporte automáticamente. El equipo debe revisar y confirmar los siguientes pasos contigo.</p>'+
    '<button class="field-button field-button-primary" data-action="submit-intake" type="button">Enviar al equipo NODALTRA</button>'+
    '<button class="field-button field-button-secondary" data-action="previous-step" data-review="true" type="button">Volver a revisar</button>'+
    '<button class="field-save-link" data-action="save-draft" type="button">Guardar sin enviar</button></section>'+
    '<div id="field-toast" class="field-toast" role="status" aria-live="polite"></div></main>';
}
async function submitIntake(button) {
  if (!$("#field-consent")?.checked) {
    notify("Marca la autorización para enviar tu información.",true);
    return;
  }
  if (state.busy) return;
  state.busy=true;
  if (button) { button.disabled=true; button.textContent="Enviando…"; }
  try {
    const body={intakeId:state.flow.id,intakeType:state.flow.type,...state.flow.answers};
    const result=await api("/api/field/intakes",{method:"POST",body:JSON.stringify(body)});
    state.receipt=result.intake;
    removeDraft(state.flow.id);
    state.flow=null;
    renderSuccess();
  } catch(error) {
    notify(error.status===403
      ?"Tu cuenta todavía no tiene permiso para enviar solicitudes. Pide al administrador de tu organización que habilite este acceso."
      :error.message||"No se pudo enviar. Tu información sigue guardada en este teléfono.",true);
    if (button) { button.disabled=false; button.textContent="Intentar enviar otra vez"; }
  } finally { state.busy=false; }
}
function renderSuccess() {
  root.innerHTML=
    '<main class="field-page"><header class="field-top"><span class="field-brand"><span class="field-mark">N.</span><span><strong>NODALTRA</strong><small>AYUDA PARA EL CAMPO</small></span></span></header>'+
    '<section class="field-card field-success"><div class="field-success-mark">✓</div><span class="field-kicker">INFORMACIÓN RECIBIDA</span><h1>Listo. Ya llegó tu solicitud.</h1>'+
    '<p>El equipo de tu organización puede revisar la información y dar seguimiento contigo.</p>'+
    '<div class="field-receipt"><span>Folio de recepción</span><strong>'+esc(String(state.receipt?.intakeId||"").slice(0,8).toUpperCase())+'</strong><small>Estado: Recibido</small></div>'+
    '<p class="field-small">Esto no significa que ya exista un comprador, una venta o un transporte confirmado. Te avisaremos cuando el equipo tenga una respuesta.</p>'+
    '<button class="field-button field-button-primary" data-action="home" type="button">Volver al inicio</button></section>'+
    '<div id="field-toast" class="field-toast" role="status" aria-live="polite"></div></main>';
}
function aboutText() {
  return "NODALTRA ayuda a las personas que trabajan en el campo a organizar su producción, preparar solicitudes de venta, pedir apoyo para transporte y conectar con servicios. No necesitas saber utilizar tecnología: te acompañamos paso a paso. Tú decides qué información compartir y qué operaciones aceptar.";
}
function renderInfo(kind) {
  const isHelp=kind==="help";
  root.innerHTML=
    '<main class="field-page"><header class="field-top"><button class="field-back" data-action="home" type="button">← Volver</button><span class="field-step-label">'+(isHelp?'TE ACOMPAÑAMOS':'CONÓCENOS')+'</span></header>'+
    '<section class="field-card"><span class="field-kicker">NODALTRA</span><h1>'+(isHelp?'No tienes que resolverlo solo.':'¿Qué hace NODALTRA?')+'</h1>'+
    '<p>'+esc(isHelp?'Puedes volver a elegir una tarea, escuchar las instrucciones o guardar un borrador para seguir después. Si no sabes qué opción elegir, selecciona “Necesito ayuda”.':aboutText())+'</p>'+
    '<div class="field-info-list"><div><strong>Organizar</strong><span>Registrar lo que produces y lo que necesitas.</span></div><div><strong>Conectar</strong><span>Preparar solicitudes para compradores y servicios.</span></div><div><strong>Acompañar</strong><span>Explicarte cada paso con palabras sencillas.</span></div></div>'+
    '<button class="field-button field-button-primary" data-action="home" type="button">Entendido</button><button class="field-text-action" data-action="speak-about" type="button">🔊 Escuchar explicación</button></section>'+
    '<div id="field-toast" class="field-toast" role="status" aria-live="polite"></div></main>';
}
function speak(text) {
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
    notify("Este navegador no puede leer el texto en voz alta.",true); return;
  }
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang="es-MX"; utterance.rate=0.9;
  window.speechSynthesis.speak(utterance);
}
function startVoice(targetId) {
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if (!Recognition) {
    notify("La escritura por voz no está disponible en este navegador. Puedes escribir o elegir un botón.",true); return;
  }
  const recognition=new Recognition();
  recognition.lang="es-MX"; recognition.interimResults=false; recognition.maxAlternatives=1;
  recognition.onresult=event=>{
    const transcript=event.results?.[0]?.[0]?.transcript||"";
    const target=targetId?$("#"+targetId):null;
    if (target) {
      target.value=transcript;
      target.dispatchEvent(new Event("input",{bubbles:true}));
      target.focus();
      notify("Tomé tu respuesta. Revísala antes de continuar.");
    } else {
      const input=$("#field-intent");
      if (input) input.value=transcript;
      routeIntent(transcript);
    }
  };
  recognition.onerror=event=>notify(event.error==="not-allowed"?"El micrófono no tiene permiso. Puedes escribir tu respuesta.":"No pude entender el audio. Intenta otra vez o escribe.",true);
  recognition.start();
}
function routeIntent(text) {
  const phrase=String(text||"").toLocaleLowerCase("es-MX");
  if (/(vender|comprador|venta|comercializar|colocar mi|salida para)/.test(phrase)) return startFlow("sale_request");
  if (/(transporte|camion|camión|flete|traslad|mover mi producto)/.test(phrase)) return startFlow("transport_request");
  if (/(produc|cosech|sembr|ganado|animal|registrar)/.test(phrase)) return startFlow("production_record");
  if (/(ayuda|no entiendo|no puedo|no sé|no se|problema)/.test(phrase)) return startFlow("support_request");
  if (/(nodaltra|empresa|quienes son|qué hacen|que hacen)/.test(phrase)) return renderInfo("about");
  notify("Todavía no entendí bien. Elige una de las opciones y te voy guiando.");
}
function highlightAnswer() {
  const target=$("#field-answer")||$('[data-help-id="answer"]');
  if (!target) return;
  target.classList.remove("field-highlight");
  void target.offsetWidth;
  target.classList.add("field-highlight");
  target.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"});
  if (target.focus) target.focus({preventScroll:true});
}
async function afterLogin() {
  const identity=await api("/api/auth/me");
  state.user=identity.user;
  state.scopes=(identity.scopes||[]).filter(scope=>scope.permissions?.includes("field.intake.submit"));
  if (!state.scopes.length) {
    if ((identity.scopes||[]).length) showNoFieldPermission();
    else showNoScope();
    return;
  }
  let saved=null;
  try { saved=JSON.parse(localStorage.getItem("nodaltra-field-scope")||"null"); } catch {}
  state.scope=state.scopes.find(scope=>scope.tenantId===saved?.tenantId&&scope.locationId===saved?.locationId)||null;
  if (!state.scope && state.scopes.length===1) state.scope=state.scopes[0];
  if (!state.scope) { chooseScopeScreen(); return; }
  renderHome();
}
async function start() {
  showWelcome();
  try {
    if (pendingInvitation()) {
      try {
        await api("/api/auth/me",{},false);
        await acceptPendingInvitation();
      } catch(error) {
        if (error.status!==401) throw error;
      }
    }
    await afterLogin();
  } catch(error) {
    if (error.status===401) return showWelcome();
    showWelcome(error.message||"No se pudo conectar. Revisa tu conexión e intenta de nuevo.");
  }
}
root.addEventListener("submit",async event=>{
  if (event.target.id!=="field-login-form") return;
  event.preventDefault();
  const form=event.target;
  const button=form.querySelector("button[type=submit]");
  if (button) { button.disabled=true; button.textContent="Entrando…"; }
  try {
    await api("/api/auth/login",{method:"POST",body:JSON.stringify({
      email:form.elements.email.value.trim(),
      password:form.elements.password.value
    })},false);
    if (pendingInvitation()) await acceptPendingInvitation();
    await afterLogin();
  } catch(error) {
    showWelcome(error.message||"No se pudo iniciar sesión.");
  }
});
root.addEventListener("click",async event=>{
  const button=event.target.closest("button");
  if (!button) return;
  if (button.dataset.flow) return startFlow(button.dataset.flow);
  if (button.dataset.scopeIndex!==undefined) return setScope(state.scopes[Number(button.dataset.scopeIndex)]);
  if (button.dataset.resume) return resumeDraft(button.dataset.resume);
  if (button.dataset.choice!==undefined) {
    const step=currentStep();
    state.flow.answers[step.key]=button.dataset.choice;
    return nextStep();
  }
  const action=button.dataset.action;
  if (!action) return;
  if (action==="about") return renderInfo("about");
  if (action==="help") return renderInfo("help");
  if (action==="home") { state.flow=null; state.receipt=null; return renderHome(); }
  if (action==="logout") {
    try { await api("/api/auth/logout",{method:"POST"},false); } catch {}
    state.user=null; state.scopes=[]; state.scope=null; state.flow=null; return showWelcome();
  }
  if (action==="interpret") return routeIntent($("#field-intent")?.value||"");
  if (action==="listen-intent") return startVoice(null);
  if (action==="listen-answer") return startVoice("field-answer");
  if (action==="speak-step") return speak(currentStep().label+". "+currentStep().help);
  if (action==="speak-about") return speak(aboutText());
  if (action==="highlight") return highlightAnswer();
  if (action==="next-step") return nextStep();
  if (action==="skip-step") {
    const step=currentStep(); state.flow.answers[step.key]="";
    return nextStep();
  }
  if (action==="previous-step") {
    if (!state.flow) return;
    if (button.dataset.review==="true") state.flow.stepIndex=FLOW_DEFS[state.flow.type].steps.length-1;
    else state.flow.stepIndex=Math.max(0,state.flow.stepIndex-1);
    persistDraft(); return renderStep();
  }
  if (action==="cancel-flow") { persistDraft(); state.flow=null; return renderHome(); }
  if (action==="save-draft") {
    const saved=persistDraft(); state.flow=null;
    renderHome();
    notify(saved?"Tu borrador quedó guardado en este teléfono.":"No pude guardar el borrador. Revisa el espacio disponible del teléfono.",!saved);
    return;
  }
  if (action==="submit-intake") return submitIntake(button);
});
root.addEventListener("keydown",event=>{
  if (event.key==="Enter" && event.target.id==="field-intent") {
    event.preventDefault(); routeIntent(event.target.value);
  }
});
void start();
