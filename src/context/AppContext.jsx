import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/apiService';
import { logError } from '../services/loggerService';

import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

// localStorage helper SOLO para datos no sensibles (ui_settings)
const storage = {
  get: (key) => {
    try {
      const val = localStorage.getItem(key);
      return val ? JSON.parse(val) : null;
    } catch { return null; }
  },
  set: (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  },
  remove: (key) => { localStorage.removeItem(key); },
};

// Business Settings (backend con fallback a valores por defecto)
const BUSINESS_SETTINGS_DEFAULT = {
  nombreRestaurante: 'Soda La Tica',
  razonSocial: 'Soda La Tica S.A.',
  cedulaJuridica: '3-101-123456',
  telefono: '2222-3333',
  correo: 'contacto@sodalatica.cr',
  moneda: 'CRC',
  tasaImpuesto: 13,
  tasaCambio: 520,
  consecutivoFactura: 1,
  prefijoFactura: 'F-',
  longitudCerosFactura: 6,
  // Régimen Tributación Simplificada (RTS):
  // true  → los precios del menú son precios finales al consumidor; no se extrae IVA.
  //          El servicio del 10% (Ley 9116) se calcula sobre el subtotal de productos.
  // false → régimen tradicional; los precios son netos y se suma IVA al cobrar.
  regimenSimplificado: true,
};

// UI Settings (localStorage solo para UI como tema)
const UI_SETTINGS_DEFAULT = {
  tema: 'dark',
};

// Aplicar tema guardado inmediatamente en el documentElement para evitar flash o tema incorrecto
try {
  const savedUi = storage.get('ui_settings') || UI_SETTINGS_DEFAULT;
  const initialTheme = savedUi.tema || 'dark';
  document.documentElement.setAttribute('data-theme', initialTheme);
} catch (e) {}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const { user } = useAuth();
  const [mesas, setMesas] = useState([]);
  const [barras, setBarras] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [productos, setProductos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [detallePedidos, setDetallePedidos] = useState([]);
  const [metodosPago, setMetodosPago] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [settings, setSettingsState] = useState(() => {
    const uiSettings = storage.get('ui_settings') || UI_SETTINGS_DEFAULT;
    return { ...BUSINESS_SETTINGS_DEFAULT, ...uiSettings };
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const settingsLoadedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const syncInFlightRef = useRef(false);

  // Carga datos estáticos (usuarios, configuración) que solo necesita el Admin una vez al iniciar sesión.
  const loadStaticData = useCallback(async (userRutas) => {
    const rutas = userRutas || [];
    try {
      const [cfg, usr] = await Promise.all([
        rutas.includes('/configuracion') ? api.get('/configuracion').catch(() => null) : Promise.resolve(null),
        rutas.includes('/usuarios')      ? api.get('/usuarios').catch(() => null)      : Promise.resolve(null),
      ]);

      if (usr) setUsuarios(usr);

      if (cfg) {
        // Configuración de negocio de la base de datos con fallback a valores por defecto
        const mergedSettings = { ...BUSINESS_SETTINGS_DEFAULT, ...cfg };
        const uiSettings = storage.get('ui_settings') || UI_SETTINGS_DEFAULT;
        setSettingsState({ ...mergedSettings, ...uiSettings });
        setSettingsLoaded(true);
        settingsLoadedRef.current = true;
      }
    } catch (err) {
      logError(err, { context: 'AppContext_reloadStatic' });
    }
  }, []);

  // Sincronización ligera de datos operativos en tiempo real (mesas, barras, pedidos y detalles activos)
  const syncOperationalData = useCallback(async () => {
    if (!user || syncInFlightRef.current) return null;
    syncInFlightRef.current = true;
    try {
      const [m, b, ped] = await Promise.all([
        api.get('/mesas'),
        api.get('/barras'),
        api.get('/pedidos'),
      ]);
      setMesas(m);
      setBarras(b);
      setPedidos(ped);

      const activePedidos = ped.filter(p => ['Abierto', 'Preparando', 'Servido'].includes(p.estado));
      if (activePedidos.length > 0) {
        const detallesResults = await Promise.all(
          activePedidos.map(pedido => api.get(`/pedidos/${pedido.id}/detalles`))
        );
        setDetallePedidos(detallesResults.flat());
      } else {
        setDetallePedidos([]);
      }
      if (!settingsLoadedRef.current && user?.rutas?.includes('/configuracion')) {
        loadStaticData(user.rutas);
      }
      return { mesas: m, barras: b, pedidos: ped };
    } catch (err) {
      logError(err, { context: 'AppContext_syncOperationalData' });
      return null;
    } finally {
      syncInFlightRef.current = false;
    }
  }, [user, loadStaticData]);

  // Carga los datos operativos que se refrescan periódicamente (pedidos, mesas, etc.)
  // NO incluye usuarios ni configuración — esos se cargan por separado al iniciar sesión.
  const reload = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      const [m, b, c, p, cli, ped, mp, stats] = await Promise.all([
        api.get('/mesas'),
        api.get('/barras'),
        api.get('/categorias'),
        api.get('/productos'),
        api.get('/clientes'),
        api.get('/pedidos'),
        api.get('/metodos-pago'),
        api.get('/stats/dashboard'),
      ]);
      setMesas(m);
      setBarras(b);
      setCategorias(c);
      setProductos(p);
      setClientes(cli);
      setPedidos(ped);
      setMetodosPago(mp);
      setDashboardStats(stats);

      // Cargar detalles únicamente de pedidos activos para evitar llamadas N+1
      const activePedidos = ped.filter(p => ['Abierto', 'Preparando', 'Servido'].includes(p.estado));
      if (activePedidos.length > 0) {
        const detallesPromises = activePedidos.map(pedido => api.get(`/pedidos/${pedido.id}/detalles`));
        const detallesResults = await Promise.all(detallesPromises);
        setDetallePedidos(detallesResults.flat());
      } else {
        setDetallePedidos([]);
      }

    } catch (err) {
      logError(err, { context: 'AppContext_reload' });
      if (user) {
        toast.error('Error al cargar datos del servidor. Verifica tu conexión.');
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!storage.get('ui_settings')) storage.set('ui_settings', UI_SETTINGS_DEFAULT);
    if (user) {
      // Cargar datos operativos y datos estáticos en paralelo al iniciar sesión
      reload();
      loadStaticData(user.rutas);
    } else {
      setMesas([]);
      setBarras([]);
      setCategorias([]);
      setProductos([]);
      setClientes([]);
      setPedidos([]);
      setDetallePedidos([]);
      setMetodosPago([]);
      setUsuarios([]);
      setDashboardStats(null);
      setSettingsLoaded(false);
      settingsLoadedRef.current = false;
      const uiSettings = storage.get('ui_settings') || UI_SETTINGS_DEFAULT;
      setSettingsState({ ...BUSINESS_SETTINGS_DEFAULT, ...uiSettings });
      setLoading(false);
    }
  }, [user, reload, loadStaticData]);

  // Sincronización automática entre dispositivos (polling cada 10s + al enfocar/volver a la pestaña)
  useEffect(() => {
    if (!user) return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncOperationalData();
      }
    };

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncOperationalData();
      }
    }, 10000);

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [user, syncOperationalData]);

  // Settings
  const updateSettings = async (changes) => {
    // Separar cambios de UI vs negocio
    const uiChanges = {};
    const businessChanges = {};

    Object.keys(changes).forEach(key => {
      if (key === 'tema') {
        uiChanges[key] = changes[key];
      } else {
        businessChanges[key] = changes[key];
      }
    });

    // Actualizar UI settings inmediatamente (localStorage solo para tema)
    if (Object.keys(uiChanges).length > 0) {
      const currentUiSettings = storage.get('ui_settings') || UI_SETTINGS_DEFAULT;
      const newUiSettings = { ...currentUiSettings, ...uiChanges };
      storage.set('ui_settings', newUiSettings);
      setSettingsState(prev => ({ ...prev, ...uiChanges }));
      if (uiChanges.tema) {
        document.documentElement.setAttribute('data-theme', uiChanges.tema);
      }
    }

    // Enviar cambios de negocio al backend (sin localStorage)
    if (Object.keys(businessChanges).length > 0) {
      try {
        const updatedCfg = await api.put('/configuracion', businessChanges);
        if (updatedCfg) {
          const currentUi = storage.get('ui_settings') || UI_SETTINGS_DEFAULT;
          setSettingsState(prev => ({ ...prev, ...updatedCfg, ...currentUi }));
          toast.success('Configuración guardada correctamente');
        }
      } catch (err) {
        logError(err, { context: 'AppContext_saveSettings' });
        toast.error(err.message || 'Error al guardar configuración');
        throw err;
      }
    }
  };

  useEffect(() => {
    const activeTheme = settings.tema || 'dark';
    document.documentElement.setAttribute('data-theme', activeTheme);
  }, [settings.tema]);


  // ── MESAS ──
  const addMesa = async (data) => { await api.post('/mesas', data); await reload(); };
  const updateMesa = async (id, data) => { await api.put(`/mesas/${id}`, data); await reload(); };
  const deleteMesa = async (id) => { await api.delete(`/mesas/${id}`); await reload(); };
  const setMesaEstado = async (id, estado) => { await api.put(`/mesas/${id}`, { estado }); await reload(); };

  // ── BARRAS ──
  const addBarra = async (data) => { await api.post('/barras', data); await reload(); };
  const updateBarra = async (id, data) => { await api.put(`/barras/${id}`, data); await reload(); };
  const deleteBarra = async (id) => { await api.delete(`/barras/${id}`); await reload(); };
  const setBarraEstado = async (id, estado) => { await api.put(`/barras/${id}`, { estado }); await reload(); };

  // ── CATEGORIAS ──
  const addCategoria = async (data) => { await api.post('/categorias', data); await reload(); };
  const updateCategoria = async (id, data) => { await api.put(`/categorias/${id}`, data); await reload(); };
  const deleteCategoria = async (id) => { await api.delete(`/categorias/${id}`); await reload(); };

  // ── PRODUCTOS ──
  const addProducto = async (data) => { await api.post('/productos', data); await reload(); };
  const updateProducto = async (id, data) => { await api.put(`/productos/${id}`, data); await reload(); };
  const deleteProducto = async (id) => { await api.delete(`/productos/${id}`); await reload(); };

  // ── CLIENTES ──
  const addCliente = async (data) => { const item = await api.post('/clientes', data); await reload(); return item; };
  const updateCliente = async (id, data) => { await api.put(`/clientes/${id}`, data); await reload(); };
  const deleteCliente = async (id) => { await api.delete(`/clientes/${id}`); await reload(); };

  // ── METODOS DE PAGO ──
  const addMetodoPago = async (data) => { await api.post('/metodos-pago', data); await reload(); };
  const updateMetodoPago = async (id, data) => { await api.put(`/metodos-pago/${id}`, data); await reload(); };
  const deleteMetodoPago = async (id) => { await api.delete(`/metodos-pago/${id}`); await reload(); };

  // ── PEDIDOS ──
  const crearPedido = async (mesaId, usuarioId, clienteId, tipoPedido = 'Local') => {
    const pedido = await api.post('/pedidos', {
      mesaId: tipoPedido === 'Barra' ? null : (tipoPedido === 'Delivery' ? null : mesaId),
      barraId: tipoPedido === 'Barra' ? mesaId : null,
      usuarioId,
      clienteId,
      tipoPedido
    });
    await syncOperationalData();
    return pedido;
  };

  const updatePedido = async (id, data) => {
    await api.put(`/pedidos/${id}`, data);
    await reload();
  };

  const cancelarPedido = async (id) => {
    await api.put(`/pedidos/${id}`, { estado: 'Cancelado' });
    await reload();
  };

  // ── DETALLE PEDIDO ──
  const addDetalle = async (pedidoId, productoId, cantidad, notas = '') => {
    const ped = pedidos.find(p => p.id === Number(pedidoId));
    const isServido = ped?.estado === 'Servido';

    const prod = productos.find(pr => Number(pr.id) === Number(productoId));
    const vaACocina = prod && prod.enviarCocina !== 0 && prod.enviarCocina !== false;

    // Si el pedido ya estaba como Servido y el producto va a cocina, no fusionar para que aparezca claramente como producto nuevo en cocina
    const existingLine = (!isServido || !vaACocina) ? detallePedidos.find(
      d => d.pedidoId === Number(pedidoId) &&
           d.productoId === Number(productoId) &&
           !d.notas &&
           !notas &&
           (!d.cantidadFacturada || d.cantidadFacturada === 0)
    ) : null;

    let item;
    if (existingLine) {
      // Update existing line quantity
      await api.put(`/pedidos/detalles/${existingLine.id}`, { cantidad: existingLine.cantidad + Number(cantidad) });
      item = { ...existingLine, cantidad: existingLine.cantidad + Number(cantidad) };
    } else {
      // Create new line
      item = await api.post(`/pedidos/${pedidoId}/detalles`, { productoId, cantidad, notas });
    }

    if (ped && vaACocina) {
      if (ped.estado === 'Abierto') {
        await api.put(`/pedidos/${pedidoId}`, { estado: 'Preparando', notificarCocina: true });
      } else if (ped.estado === 'Preparando') {
        await api.put(`/pedidos/${pedidoId}`, { notificarCocina: true });
      } else if (ped.estado === 'Servido') {
        await api.put(`/pedidos/${pedidoId}`, { estado: 'Servido', notificarCocina: true });
      }
    }
    await reload();
    return item;
  };

  const updateDetalle = async (id, data) => {
    await api.put(`/pedidos/detalles/${id}`, data);
    const det = detallePedidos.find(d => d.id === id);
    if (det) {
      const ped = pedidos.find(p => p.id === det.pedidoId);
      if (ped && ['Preparando', 'Servido'].includes(ped.estado)) {
        await api.put(`/pedidos/${det.pedidoId}`, { notificarCocina: true });
      }
    }
    await reload();
  };

  const deleteDetalle = async (id) => {
    const det = detallePedidos.find(d => d.id === id);
    await api.delete(`/pedidos/detalles/${id}`);
    if (det) {
      const ped = pedidos.find(p => p.id === det.pedidoId);
      if (ped && ['Preparando', 'Servido'].includes(ped.estado)) {
        await api.put(`/pedidos/${det.pedidoId}`, { notificarCocina: true });
      }
    }
    await reload();
  };

  // ── FACTURACION ──
  const emitirFactura = async (pedidoId, metodoPagoId, itemsAFacturar = null, incluirServicio = false, clienteId = null) => {
    const detalles = detallePedidos.filter(d => Number(d.pedidoId) === Number(pedidoId));
    let totalProductos = 0;
    const detallesFacturados = [];

    if (itemsAFacturar && itemsAFacturar.length > 0) {
      for (const item of itemsAFacturar) {
        if (item.cantidad > 0) {
          const det = detalles.find(d => String(d.id) === String(item.detalleId));
          if (det) {
            totalProductos += det.precioMomento * item.cantidad;
            const nuevaCantFacturada = (det.cantidadFacturada || 0) + item.cantidad;
            await api.put(`/pedidos/detalles/${det.id}`, { cantidadFacturada: nuevaCantFacturada });
            detallesFacturados.push({
              detallePedidoId: det.id,
              productoId: det.productoId,
              cantidad: item.cantidad,
              precioMomento: det.precioMomento
            });
          }
        }
      }
    } else {
      for (const d of detalles) {
        const pending = d.cantidad - (d.cantidadFacturada || 0);
        if (pending > 0) {
          totalProductos += d.precioMomento * pending;
          await api.put(`/pedidos/detalles/${d.id}`, { cantidadFacturada: d.cantidad });
          detallesFacturados.push({
            detallePedidoId: d.id,
            productoId: d.productoId,
            cantidad: pending,
            precioMomento: d.precioMomento
          });
        }
      }
    }

    // Cálculo de montos según régimen tributario configurado.
    //
    // RTS (Régimen Tributación Simplificada):
    //   • Los precios del menú son precios FINALES al consumidor.
    //   • El subtotal es la suma directa de productos (sin extraer IVA).
    //   • El IVA se liquida trimestralmente sobre las compras del negocio,
    //     no se cobra como cargo adicional al cliente.
    //   • El 10% de servicio (Ley 9116) se calcula sobre el subtotal de productos.
    //
    // Régimen Tradicional (regimenSimplificado: false):
    //   • Los precios del menú son precios NETOS (sin IVA).
    //   • El IVA se calcula y suma al cobrar.
    const esRTS = settings?.regimenSimplificado !== false; // true por defecto
    const subtotal = totalProductos; // subtotal = suma real de productos (siempre)
    let impuestos = 0;
    let total;

    if (esRTS) {
      // En RTS: el IVA está implícito en el precio final; no se agrega como cargo extra.
      // Se guarda como desglose informativo solamente (no suma al total).
      const tasaIVA = (settings?.tasaImpuesto || 13) / 100;
      const baseNeta = Math.round(totalProductos / (1 + tasaIVA));
      impuestos = totalProductos - baseNeta; // solo informativo
    } else {
      // Régimen Tradicional: IVA sí es un cargo adicional al precio neto.
      const tasaIVA = (settings?.tasaImpuesto || 13) / 100;
      impuestos = Math.round(totalProductos * tasaIVA);
    }

    // Servicio 10% (Ley 9116): se calcula sobre el subtotal de productos.
    // Aplica solo en servicio en mesa; no en delivery ni barra (según MEIC).
    const servicio = incluirServicio ? Math.round(totalProductos * 0.10) : 0;

    // Total a cobrar:
    // RTS:         subtotal (precio final) + servicio
    // Tradicional: subtotal (neto) + impuestos + servicio
    total = esRTS
      ? totalProductos + servicio
      : totalProductos + impuestos + servicio;

    const factura = await api.post('/facturas', {
      pedidoId: Number(pedidoId),
      metodoPagoId: Number(metodoPagoId),
      clienteId: clienteId ? Number(clienteId) : null,
      subtotal,
      impuestos,
      servicio,
      total,
      detalles: detallesFacturados
    });

    // Re-fetch details to see if fully billed
    const updatedDetalles = await api.get(`/pedidos/${pedidoId}/detalles`);
    const allBilled = updatedDetalles && updatedDetalles.length > 0 && updatedDetalles.every(d => (d.cantidadFacturada || 0) >= d.cantidad);
    const parsedClienteId = clienteId ? Number(clienteId) : null;

    if (allBilled) {
      await api.put(`/pedidos/${pedidoId}`, {
        estado: 'Pagado',
        ...(parsedClienteId ? { clienteId: parsedClienteId } : {})
      });
      const pedido = pedidos.find(p => Number(p.id) === Number(pedidoId));
      if (pedido) {
        if (pedido.tipoPedido === 'Barra' && pedido.barraId) {
          await setBarraEstado(pedido.barraId, 'Libre');
        } else if (pedido.tipoPedido === 'Local' && pedido.mesaId) {
          await setMesaEstado(pedido.mesaId, 'Libre');
        }
      }
    } else if (parsedClienteId) {
      const pedido = pedidos.find(p => Number(p.id) === Number(pedidoId));
      if (!pedido || Number(pedido.clienteId) !== parsedClienteId) {
        await api.put(`/pedidos/${pedidoId}`, { clienteId: parsedClienteId });
      }
    }
    
    await reload();
    
    return {
      ...factura,
      clienteId: clienteId ? Number(clienteId) : factura.clienteId,
      totalProductos,
      subtotal,
      impuestos,
      servicio,
      total,
      numeroFactura: factura.numeroFactura,
      fechaEmision: factura.fechaEmision || new Date().toISOString(),
      detalles: detallesFacturados
    };
  };

  // ── AUDITORÍA DE ACCIONES ──
  const logAuditAction = async (accion, detalles) => {
    try {
      const session = JSON.parse(localStorage.getItem('session') || 'null');
      await api.post('/auditoria', {
        usuarioId: session?.id || null,
        usuarioNombre: session?.nombre || 'Sistema',
        accion,
        detalles
      });
    } catch (err) {
      logError(err, { context: 'AppContext_logAuditoria' });
    }
  };

  // ── USUARIOS ──
  const getUsuarios = () => usuarios;

  const addUsuario = async (data) => {
    try {
      await api.post('/usuarios', data);
      await loadStaticData(['/usuarios']);
      logAuditAction('CREAR_USUARIO', `Creación de usuario: ${data.nombre} (@${data.username})`);
      toast.success('Usuario creado correctamente');
    } catch (err) {
      logError(err, { context: 'AppContext_crearUsuario' });
      toast.error(err.message || 'Error al crear usuario');
      throw err;
    }
  };

  const updateUsuario = async (id, changes) => {
    try {
      await api.put(`/usuarios/${id}`, changes);
      await loadStaticData(['/usuarios']);
      logAuditAction('ACTUALIZAR_USUARIO', `Actualización de usuario ID: ${id}`);
      toast.success('Usuario actualizado correctamente');
    } catch (err) {
      logError(err, { context: 'AppContext_actualizarUsuario' });
      toast.error(err.message || 'Error al actualizar usuario');
      throw err;
    }
  };

  const deleteUsuario = async (id) => {
    try {
      await api.delete(`/usuarios/${id}`);
      await loadStaticData(['/usuarios']);
      logAuditAction('DESACTIVAR_USUARIO', `Desactivación / remoción de usuario ID: ${id}`);
      toast.success('Usuario removido correctamente');
    } catch (err) {
      logError(err, { context: 'AppContext_eliminarUsuario' });
      toast.error(err.message || 'Error al remover usuario');
      throw err;
    }
  };

  return (
    <AppContext.Provider value={{
      mesas, barras, categorias, productos, clientes, pedidos,
      detallePedidos, metodosPago, usuarios, settings, settingsLoaded, loading,
      dashboardStats,
      addMesa, updateMesa, deleteMesa, setMesaEstado,
      addBarra, updateBarra, deleteBarra, setBarraEstado,
      addCategoria, updateCategoria, deleteCategoria,
      addProducto, updateProducto, deleteProducto,
      addCliente, updateCliente, deleteCliente,
      crearPedido, updatePedido, cancelarPedido,
      addDetalle, updateDetalle, deleteDetalle,
      emitirFactura,
      addMetodoPago, updateMetodoPago, deleteMetodoPago,
      getUsuarios, addUsuario, updateUsuario, deleteUsuario,
      updateSettings, logAuditAction,
      reload, syncOperationalData, loadStaticData,
    }}>
      {children}
    </AppContext.Provider>
  );

}

export function useApp() { return useContext(AppContext); }
