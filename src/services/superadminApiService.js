const superadminApi = {
  login: async (email, password) => {
    const res = await fetch('/api/superadmin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password })
    });
    return res.json();
  },

  logout: async () => {
    const res = await fetch('/api/superadmin/logout', {
      method: 'POST',
      credentials: 'include'
    });
    return res.json();
  },

  getStats: async () => {
    const res = await fetch('/api/superadmin/stats', { credentials: 'include' });
    return res.json();
  },

  getTenants: async () => {
    const res = await fetch('/api/superadmin/tenants', { credentials: 'include' });
    return res.json();
  },

  getTenant: async (slug) => {
    const res = await fetch(`/api/superadmin/tenants/${slug}`, { credentials: 'include' });
    return res.json();
  },

  createTenant: async (tenantData) => {
    const res = await fetch('/api/superadmin/tenants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(tenantData)
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await res.json()
      : { error: await res.text() };
    if (!res.ok && !data?.error) {
      return { error: 'Error al crear tenant' };
    }
    return data;
  },

  updateTenant: async (slug, updates) => {
    const res = await fetch(`/api/superadmin/tenants/${slug}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(updates)
    });
    return res.json();
  },

  disableTenant: async (slug) => {
    const res = await fetch(`/api/superadmin/tenants/${slug}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    return res.json();
  },

  enableTenant: async (slug) => {
    const res = await fetch(`/api/superadmin/tenants/${slug}/enable`, {
      method: 'PUT',
      credentials: 'include'
    });
    return res.json();
  },

  getTenantUsers: async (slug) => {
    const res = await fetch(`/api/superadmin/tenants/${slug}/users`, { credentials: 'include' });
    return res.json();
  },

  createTenantUser: async (slug, userData) => {
    const res = await fetch(`/api/superadmin/tenants/${slug}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(userData)
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await res.json()
      : { error: await res.text() };
    if (!res.ok && !data?.error) {
      return { error: 'Error al crear usuario' };
    }
    return data;
  },

  disableUser: async (slug, userId) => {
    const res = await fetch(`/api/superadmin/tenants/${slug}/users/${userId}`, {
      method: 'DELETE',
      credentials: 'include'
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await res.json()
      : { error: await res.text() };
    if (!res.ok && !data?.error) {
      return { error: 'Error al deshabilitar usuario' };
    }
    return data;
  }
};

export default superadminApi;
