const jsonRequest = async (url, options = {}) => {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || body.error || 'No se pudo completar la solicitud.');
  return body;
};

const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));

function renderGate(title, description, formMarkup = '') {
  let gate = document.querySelector('.auth-gate');
  if (!gate) {
    gate = document.createElement('div');
    gate.className = 'auth-gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'auth-title');
    document.body.append(gate);
  }
  gate.innerHTML = `
    <section class="auth-card">
      <div class="auth-brand"><span class="auth-brand-mark">K.</span><span><strong>KOFFEIN</strong><small>CONTROL / IDENTITY</small></span></div>
      <span class="auth-eyebrow">ACCESO OPERATIVO</span>
      <h1 id="auth-title">${escape(title)}</h1>
      <p class="auth-description">${escape(description)}</p>
      <div class="auth-form-slot">${formMarkup}</div>
      <p class="auth-footnote">Sesión local protegida · Los permisos se validan en el servidor.</p>
    </section>`;
  return gate;
}

function setIdentity(user) {
  const profile = document.querySelector('.profile-button');
  if (profile) {
    const strong = profile.querySelector('strong');
    const small = profile.querySelector('small');
    const avatar = profile.querySelector('.avatar');
    if (strong) strong.textContent = user.displayName;
    if (small) small.textContent = user.email;
    if (avatar) avatar.textContent = user.displayName.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  }
}

function activateScope(scope, user) {
  window.KOFFEIN_AUTH_HEADERS = {
    'x-tenant-id': scope.tenantId,
    'x-location-id': scope.locationId
  };
  try { sessionStorage.setItem('koffein-auth-scope', JSON.stringify({ tenantId: scope.tenantId, locationId: scope.locationId })); } catch {}
  setIdentity(user);
  document.querySelector('.auth-gate')?.remove();
  if (!document.querySelector('.auth-logout')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'auth-logout';
    button.textContent = 'Cerrar sesión';
    button.addEventListener('click', async () => {
      try { await jsonRequest('/api/auth/logout', { method: 'POST' }); } finally {
        try { sessionStorage.removeItem('koffein-auth-scope'); } catch {}
        window.KOFFEIN_AUTH_HEADERS = {};
        window.location.reload();
      }
    });
    document.querySelector('.topbar-actions')?.append(button);
  }
}

function chooseScope(scopes, user, resolve, reject) {
  const branchId = document.body.dataset.controlBranchId || 'branch-queretaro-demo';
  scopes = Array.isArray(scopes) ? scopes.filter(scope => branchId === '*' || scope.locationId === `location-${branchId}`) : [];
  if (!Array.isArray(scopes) || scopes.length === 0) {
    const gate = renderGate('Sin sucursales asignadas', 'Tu usuario no tiene acceso a la sucursal activa de esta pantalla. Pide a un propietario que asigne un rol en esa ubicación.', '<button class="auth-submit" id="auth-reload" type="button">Actualizar accesos</button>');
    gate.querySelector('#auth-reload').addEventListener('click', () => window.location.reload());
    return;
  }
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('koffein-auth-scope') || 'null'); } catch {}
  const selected = scopes.find(scope => scope.tenantId === saved?.tenantId && scope.locationId === saved?.locationId);
  if (selected) {
    activateScope(selected, user);
    resolve();
    return;
  }
  if (scopes.length === 1) {
    activateScope(scopes[0], user);
    resolve();
    return;
  }
  const gate = renderGate('Selecciona tu espacio', 'Elige la organización y sucursal en la que vas a trabajar.', `
    <form id="auth-scope-form" class="auth-form">
      <label for="auth-scope">Sucursal autorizada</label>
      <select id="auth-scope" name="scope" required>
        ${scopes.map((scope, index) => `<option value="${index}">${escape(scope.locationName)} · ${escape(scope.tenantId)}</option>`).join('')}
      </select>
      <button class="auth-submit" type="submit">Entrar a Control</button>
    </form>`);
  gate.querySelector('#auth-scope-form').addEventListener('submit', event => {
    event.preventDefault();
    const scope = scopes[Number(new FormData(event.currentTarget).get('scope'))];
    if (!scope) return;
    activateScope(scope, user);
    resolve();
  });
}

export async function initializeAuth() {
  const status = await jsonRequest('/api/auth/bootstrap-status');
  if (!status.authRequired) return;
  let identity = null;
  try { identity = await jsonRequest('/api/auth/me'); } catch {}
  if (identity?.user) {
    return new Promise((resolve, reject) => chooseScope(identity.scopes, identity.user, resolve, reject));
  }

  return new Promise((resolve, reject) => {
    const showError = message => {
      const node = document.querySelector('.auth-error');
      if (node) { node.textContent = message; node.hidden = false; }
    };
    const showLogin = () => {
      const gate = renderGate('Inicia sesión', 'Accede con la cuenta de tu organización para abrir el panel operativo.', `
        <form id="auth-login-form" class="auth-form">
          <label for="auth-email">Correo</label>
          <input id="auth-email" name="email" type="email" autocomplete="username" maxlength="254" required />
          <label for="auth-password">Contraseña</label>
          <input id="auth-password" name="password" type="password" autocomplete="current-password" maxlength="256" required />
          <p class="auth-error" role="alert" hidden></p>
          <button class="auth-submit" type="submit">Entrar a Control</button>
        </form>`);
      gate.querySelector('#auth-login-form').addEventListener('submit', async event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const button = event.currentTarget.querySelector('button');
        button.disabled = true;
        try {
          const result = await jsonRequest('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: form.get('email'), password: form.get('password') }) });
          chooseScope(result.scopes, result.user, resolve, reject);
        } catch (error) { showError(error.message); button.disabled = false; }
      });
    };

    if (status.required && status.available) {
      const gate = renderGate('Configura al propietario', 'Este entorno todavía no tiene usuarios. El alta inicial solo se permite una vez y requiere el secreto configurado en el servidor.', `
        <form id="auth-bootstrap-form" class="auth-form">
          <label for="auth-bootstrap-token">Secreto de alta inicial</label>
          <input id="auth-bootstrap-token" name="bootstrapToken" type="password" autocomplete="off" required />
          <label for="auth-name">Nombre completo</label>
          <input id="auth-name" name="displayName" autocomplete="name" maxlength="120" required />
          <label for="auth-bootstrap-email">Correo</label>
          <input id="auth-bootstrap-email" name="email" type="email" autocomplete="email" maxlength="254" required />
          <label for="auth-bootstrap-password">Contraseña (12–128 caracteres)</label>
          <input id="auth-bootstrap-password" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required />
          <p class="auth-error" role="alert" hidden></p>
          <button class="auth-submit" type="submit">Crear propietario</button>
        </form>`);
      gate.querySelector('#auth-bootstrap-form').addEventListener('submit', async event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const button = event.currentTarget.querySelector('button');
        button.disabled = true;
        try {
          await jsonRequest('/api/auth/bootstrap', { method: 'POST', body: JSON.stringify(Object.fromEntries(form.entries())) });
          const result = await jsonRequest('/api/auth/me');
          chooseScope(result.scopes, result.user, resolve, reject);
        } catch (error) { showError(error.message); button.disabled = false; }
      });
    } else if (status.required && !status.configured) {
      const gate = renderGate('Falta configurar el alta', 'El servidor no tiene un secreto de bootstrap válido o una sucursal activa configurada. Define KOFFEIN_BOOTSTRAP_TOKEN y KOFFEIN_BOOTSTRAP_LOCATION_ID en el entorno local del servidor y vuelve a cargar.', '<button class="auth-submit" id="auth-reload" type="button">Volver a comprobar</button>');
      gate.querySelector('#auth-reload').addEventListener('click', () => window.location.reload());
    } else {
      showLogin();
    }
  });
}
