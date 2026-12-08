import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDate } from '../utils/formatters';
import { Receipt, Printer, Eye, Calendar, X, Plus, Search, Loader2, User, CreditCard, Mail, Download, ChevronLeft, ChevronRight, Banknote, Smartphone, Coins, ChevronDown, ChevronUp } from 'lucide-react';
import Modal from '../components/ui/Modal';
import SearchableSelect from '../components/ui/SearchableSelect';
import toast from 'react-hot-toast';
import { consultarClienteHacienda } from '../services/haciendaService';
import { api } from '../services/apiService';
import DatePicker from '../components/ui/DatePicker';
import './Facturacion.css';

const getTodayStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getLocalDateStr = (dateObj) => {
  if (!dateObj) return '';
  const d = new Date(dateObj);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const EMPTY_CLIENT = { nombre: '', identificacionFiscal: '', telefono: '', email: '' };

export default function Facturacion() {
  const { pedidos, detallePedidos, mesas, barras, clientes, metodosPago, emitirFactura, addCliente, updatePedido, productos, settings } = useApp();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const fmt = (v) => formatCurrency(v, settings.moneda, settings.tasaCambio);

  const [modal, setModal] = useState(null); // 'facturar' | 'ver'
  const [selectedPedido, setSelectedPedido] = useState(null);
  const [selectedFactura, setSelectedFactura] = useState(null);
  const [metodoPagoId, setMetodoPagoId] = useState('');
  const [cantidadesAFacturar, setCantidadesAFacturar] = useState({});
  const [incluirServicio, setIncluirServicio] = useState(() => settings?.cargar_servicio_mesa || false);
  const [fechaDesde, setFechaDesde] = useState(getTodayStr());
  const [fechaHasta, setFechaHasta] = useState(getTodayStr());

  // Calculadora de vuelto y desglose
  const [montoEntregado, setMontoEntregado] = useState('');
  const [showDesglose, setShowDesglose] = useState(false);

  // Historial paginado desde la API
  const [historial, setHistorial] = useState({ data: [], total: 0, page: 1, totalPages: 1, limit: 10 });
  const [loadingHistorial, setLoadingHistorial] = useState(false);

  // Cliente en facturación
  const [selectedClienteId, setSelectedClienteId] = useState('');
  const [showQuickClientModal, setShowQuickClientModal] = useState(false);
  const [quickClientForm, setQuickClientForm] = useState(EMPTY_CLIENT);
  const [loadingQuickHacienda, setLoadingQuickHacienda] = useState(false);

  // Buscadores
  const [searchQueryPendientes, setSearchQueryPendientes] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);


  const getMetodoIcon = (nombre) => {
    const n = (nombre || '').toLowerCase();
    if (n.includes('efectivo') || n.includes('cash')) return <Banknote size={15} />;
    if (n.includes('tarjeta') || n.includes('card') || n.includes('pos')) return <CreditCard size={15} />;
    if (n.includes('sinpe') || n.includes('movil') || n.includes('móvil') || n.includes('transferencia')) return <Smartphone size={15} />;
    return <Coins size={15} />;
  };

  const getBilletesSugeridos = (total) => {
    if (total <= 0) return [10000, 20000];
    const billetes = [];
    const estandares = [1000, 2000, 5000, 10000, 20000, 50000];
    for (const b of estandares) {
      if (b >= total && !billetes.includes(b)) {
        billetes.push(b);
      }
      if (billetes.length >= 2) break;
    }
    if (billetes.length < 2) {
      const prox5k = Math.ceil((total + 1) / 5000) * 5000;
      if (!billetes.includes(prox5k)) billetes.push(prox5k);
      const prox10k = Math.ceil((total + 1) / 10000) * 10000;
      if (!billetes.includes(prox10k)) billetes.push(prox10k);
    }
    return billetes.slice(0, 2);
  };

  useEffect(() => {
    if (!metodoPagoId && metodosPago.length > 0) {
      const primerActivo = metodosPago.find(m => m.activo);
      if (primerActivo) {
        setMetodoPagoId(primerActivo.id);
      }
    }
  }, [metodosPago, metodoPagoId]);

  const getDetalles = useCallback((pedidoId) => detallePedidos.filter(d => Number(d.pedidoId) === Number(pedidoId)), [detallePedidos]);

  const openFacturar = useCallback((ped) => {
    setSelectedPedido(ped);
    setSelectedClienteId(ped.clienteId || clientes[0]?.id || '');
    const dets = detallePedidos.filter(d => Number(d.pedidoId) === Number(ped.id));
    const initialCantidades = {};
    dets.forEach(d => {
      const pending = d.cantidad - (d.cantidadFacturada || 0);
      if (pending > 0) initialCantidades[d.id] = 0;
    });
    setCantidadesAFacturar(initialCantidades);
    setMontoEntregado('');
    setShowDesglose(false);
    // Pre-marcar el servicio según configuración del negocio, solo para pedidos en mesa
    const esLocal = ped.tipoPedido === 'Local' || (!ped.tipoPedido && !ped.barraId);
    setIncluirServicio(esLocal && (settings?.cargar_servicio_mesa || false));
    setModal('facturar');
  }, [clientes, detallePedidos, settings]);

  const handleCloseModal = () => {
    setModal(null);
    setSelectedPedido(null);
    setMontoEntregado('');
    setShowDesglose(false);
    if (searchParams.get('pedidoId')) {
      navigate(window.location.pathname, { replace: true });
    }
  };

  const handledPidRef = useRef(null);
  useEffect(() => {
    const pid = searchParams.get('pedidoId');
    if (pid && handledPidRef.current !== pid) {
      const p = pedidos.find(x => Number(x.id) === Number(pid));
      if (p && pedidos.length > 0) {
        const pDets = detallePedidos.filter(d => Number(d.pedidoId) === Number(pid));
        const pendingDets = pDets.filter(d => (d.cantidad - (d.cantidadFacturada || 0)) > 0);
        handledPidRef.current = pid;
        if (pDets.length === 0) {
          toast.error('No se puede facturar un pedido sin productos');
        } else if (pendingDets.length === 0) {
          toast.error('Todos los productos de este pedido ya han sido facturados');
        } else {
          openFacturar(p);
        }
      }
    }
  }, [searchParams, pedidos, detallePedidos, openFacturar]);

  // Filtrado de Pendientes:
  // Considera pedidos activos ('Abierto', 'Preparando', 'Servido') con al menos un producto pendiente por facturar
  const pedidosActivos = pedidos.filter(p => ['Abierto', 'Preparando', 'Servido'].includes(p.estado));
  let pendientes = pedidosActivos.filter(p => {
    const dets = detallePedidos.filter(d => Number(d.pedidoId) === Number(p.id));
    return dets.some(d => (d.cantidad - (d.cantidadFacturada || 0)) > 0);
  });

  if (searchQueryPendientes.trim()) {
    const q = searchQueryPendientes.toLowerCase().trim();
    pendientes = pendientes.filter(p => {
      const mesa = mesas.find(m => Number(m.id) === Number(p.mesaId));
      const barra = (barras || []).find(b => Number(b.id) === Number(p.barraId));
      const cliente = clientes.find(c => Number(c.id) === Number(p.clienteId));
      const clientName = (cliente?.nombre || 'General').toLowerCase();
      const clientId = (cliente?.identificacionFiscal || '').toLowerCase();
      const locationLabel = p.tipoPedido === 'Delivery'
        ? 'delivery'
        : p.tipoPedido === 'Barra'
          ? `barra ${barra?.numeroBarra || ''}`
          : `mesa ${mesa?.numeroMesa || ''}`;
      return clientName.includes(q) || clientId.includes(q) || locationLabel.includes(q);
    });
  }


  // ── HISTORIAL PAGINADO ──
  const fetchHistorial = useCallback(async (page = 1) => {
    setLoadingHistorial(true);
    try {
      const params = new URLSearchParams();
      params.set('page', page);
      params.set('limit', 10);
      if (fechaDesde) params.set('fechaDesde', fechaDesde);
      if (fechaHasta) params.set('fechaHasta', fechaHasta);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const result = await api.get(`/facturas?${params.toString()}`);
      setHistorial(result || { data: [], total: 0, page: 1, totalPages: 1 });
    } catch (err) {
      console.error('Error cargando historial de facturas:', err);
    } finally {
      setLoadingHistorial(false);
    }
  }, [fechaDesde, fechaHasta, searchQuery]);

  useEffect(() => {
    fetchHistorial(1);
  }, [fechaDesde, fechaHasta, searchQuery]);


  const handleClienteChange = async (newId) => {
    setSelectedClienteId(newId);
    if (selectedPedido) {
      try {
        await updatePedido(selectedPedido.id, { clienteId: Number(newId) || newId });
      } catch (err) {
        console.error('Error al actualizar cliente del pedido:', err);
      }
    }
  };

  const handleQuickConsultarHacienda = async (idToSearch) => {
    const targetId = idToSearch !== undefined ? idToSearch : quickClientForm.identificacionFiscal;
    const cleanId = String(targetId).replace(/\D/g, '').trim();

    if (!cleanId || cleanId.length < 9) {
      if (idToSearch === undefined) {
        toast.error('Ingresá al menos 9 dígitos de cédula');
      }
      return;
    }

    setLoadingQuickHacienda(true);
    const res = await consultarClienteHacienda(cleanId);
    setLoadingQuickHacienda(false);

    if (res && res.nombre) {
      setQuickClientForm(p => ({ ...p, nombre: res.nombre }));
    } else if (res && res.error) {
      if (idToSearch === undefined) toast.error(res.error);
    } else {
      if (idToSearch === undefined) toast.error('No se encontró el contribuyente');
    }
  };

  const handleQuickCedulaChange = (e) => {
    const val = e.target.value;
    setQuickClientForm(p => ({ ...p, identificacionFiscal: val }));
    const clean = val.replace(/\D/g, '');
    if (clean.length === 9 || clean.length === 10 || clean.length === 12) {
      handleQuickConsultarHacienda(val);
    }
  };

  const handleSaveQuickClient = async () => {
    if (!quickClientForm.nombre.trim()) return toast.error('El nombre es requerido');
    try {
      const created = await addCliente({ ...quickClientForm });
      if (created && created.id) {
        setSelectedClienteId(created.id);
        if (selectedPedido) {
          await updatePedido(selectedPedido.id, { clienteId: created.id });
        }
      }
      toast.success('Cliente registrado y asignado al pedido');
      setShowQuickClientModal(false);
      setQuickClientForm(EMPTY_CLIENT);
    } catch (err) {
      console.error('Error al crear cliente:', err);
      toast.error('Error al registrar cliente');
    }
  };

  const handleEmitir = async () => {
    if (!metodoPagoId) return toast.error('Seleccioná el método de pago');

    const items = Object.entries(cantidadesAFacturar).map(([detalleId, cantidad]) => ({ detalleId, cantidad }));
    const totalSelected = items.reduce((sum, item) => sum + item.cantidad, 0);
    if (totalSelected === 0) return toast.error('Debes seleccionar al menos un producto para facturar');

    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      const targetClienteId = selectedClienteId || selectedPedido.clienteId;
      const factura = await emitirFactura(selectedPedido.id, metodoPagoId, items, incluirServicio, targetClienteId);

      // Validar si tras esta factura aún quedan productos pendientes de cobrar en la mesa
      const dets = getDetalles(selectedPedido.id);
      const quedanPendientes = dets.some(d => {
        const aCobrar = cantidadesAFacturar[d.id] || 0;
        const totalFacturadoDespues = (d.cantidadFacturada || 0) + aCobrar;
        return totalFacturadoDespues < d.cantidad;
      });

      if (quedanPendientes) {
        toast.success(`Factura ${factura.numeroFactura} emitida. Aún quedan productos pendientes por facturar en esta mesa.`, { duration: 5000 });
      } else {
        toast.success(`Factura ${factura.numeroFactura} emitida. Pedido pagado en su totalidad y mesa liberada.`);
      }

      setSelectedFactura(factura);
      setModal('ver');
      fetchHistorial(1); // Refrescar historial paginado
    } catch (err) {
      console.error('Error al emitir factura', err);
      toast.error('Error al emitir la factura');
    } finally {
      setIsSubmitting(false);
    }
  };

  const downloadFacturaPDF = async (factura) => {
    const toastId = toast.loading('Descargando factura...');
    try {
      const response = await api.get(`/email/invoice-pdf/${factura.id}`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data || response], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Factura_${factura.numeroFactura}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('PDF descargado con éxito', { id: toastId });
    } catch (err) {
      console.error('Error al descargar PDF:', err);
      toast.error('No se pudo descargar el PDF de la factura', { id: toastId });
    }
  };

  const sendFacturaByEmail = async (factura) => {
    const pedido = pedidos.find(p => Number(p.id) === Number(factura.pedidoId));
    const cliente = clientes.find(c => Number(c.id) === Number(factura.clienteId))
      || clientes.find(c => Number(c.id) === Number(pedido?.clienteId));
    const email = cliente?.email || '';

    if (!email) {
      toast.error('El cliente no tiene un correo registrado');
      return;
    }

    const toastId = toast.loading('Enviando factura por correo...');

    try {
      const asunto = `Comprobante de Venta ${factura.numeroFactura} — ${settings.nombreRestaurante || 'Sistema de Comandas'}`;

      await api.post('/email/send-invoice', {
        facturaId: factura.id,
        email: email,
        asunto: asunto
      }, { timeout: 30000 });

      toast.success(`Factura enviada a ${email}`, { id: toastId });
    } catch (err) {
      console.error('Error al enviar factura por email:', err);
      toast.error(err.originalMessage || err.message || 'Error al enviar el email. Por favor intenta nuevamente.', { id: toastId });
    }
  };

  const calcTotal = (detalles) => {
    const totalProductos = detalles.reduce((s, d) => {
      const pending = d.cantidad - (d.cantidadFacturada || 0);
      return s + (d.precioMomento * Math.max(0, pending));
    }, 0);
    return { total: totalProductos };
  };

  return (
    <div className="page-container animate-fade">
      <div className="page-header">
        <h1>Facturación</h1>
        <p>Pedidos listos para facturar e historial de transacciones</p>
      </div>

      {/* Pendientes */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-title-row" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div className="card-title">Pedidos Pendientes de Pago</div>
          {pedidosActivos.length > 0 && (
            <div className="search-bar" style={{ minWidth: 260 }}>
              <Search size={14} className="search-icon" />
              <input
                type="text"
                className="form-input"
                placeholder="Buscar pendiente por cliente o mesa..."
                value={searchQueryPendientes}
                onChange={e => setSearchQueryPendientes(e.target.value)}
                style={{ paddingRight: searchQueryPendientes ? 32 : 12 }}
              />
              {searchQueryPendientes && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => setSearchQueryPendientes('')}
                  title="Limpiar búsqueda"
                  style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', width: 20, height: 20, padding: 0 }}
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}
        </div>
        {pendientes.length === 0 ? (
          <div className="empty-state">
            <p>{searchQueryPendientes ? 'No se encontraron pedidos pendientes con la búsqueda.' : 'No hay pedidos pendientes de pago para facturar.'}</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Pedido / Origen</th>
                  <th>Estado</th>
                  <th>Cliente</th>
                  <th>Fecha</th>
                  <th>Items Pendientes</th>
                  <th>Total Pendiente</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {pendientes.map(p => {
                  const mesa = mesas.find(m => Number(m.id) === Number(p.mesaId));
                  const barra = (barras || []).find(b => Number(b.id) === Number(p.barraId));
                  const cliente = clientes.find(c => Number(c.id) === Number(p.clienteId));
                  const dets = getDetalles(p.id);
                  const pendingDets = dets.filter(d => (d.cantidad - (d.cantidadFacturada || 0)) > 0);
                  const facturadosDets = dets.filter(d => (d.cantidadFacturada || 0) > 0);
                  const { total } = calcTotal(dets);
                  const label = p.tipoPedido === 'Delivery' ? 'Delivery' : p.tipoPedido === 'Barra' ? `Barra ${barra?.numeroBarra || '—'}` : `Mesa ${mesa?.numeroMesa || '—'}`;
                  const totalCantPendiente = pendingDets.reduce((sum, d) => sum + (d.cantidad - (d.cantidadFacturada || 0)), 0);
                  const hasCobroParcial = facturadosDets.length > 0;

                  return (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 600 }}>
                        <div>{label}</div>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.tipoPedido}</span>
                      </td>
                      <td>
                        <span className={`badge ${
                          p.estado === 'Servido' ? 'badge-purple' :
                          p.estado === 'Preparando' ? 'badge-warning' :
                          'badge-info'
                        }`}>
                          {p.estado}
                        </span>
                      </td>
                      <td>{cliente?.nombre || 'General'}</td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{formatDate(p.fechaApertura)}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="badge badge-warning">{totalCantPendiente} item(s) por pagar</span>
                          {hasCobroParcial && (
                            <span className="badge badge-success" style={{ fontSize: '0.72rem' }} title="Este pedido ya tiene cobros parciales de otros productos">
                              Cuenta dividida
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ fontWeight: 700, color: 'var(--accent)' }}>{fmt(total)}</td>
                      <td>
                        <button className="btn btn-primary btn-sm" onClick={() => openFacturar(p)}>
                          <Receipt size={14}/> Facturar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Historial */}
      <div className="card">
        <div className="card-title-row" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div className="card-title">Historial de Facturas</div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2 }}>
              {historial?.total || 0} factura(s) encontrada(s) {(fechaDesde || fechaHasta) ? `para el rango seleccionado` : '(todas las fechas)'}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {/* Buscador por cliente / cédula / número de factura */}
            <div className="search-bar" style={{ minWidth: 280 }}>
              <Search size={14} className="search-icon" />
              <input
                type="text"
                className="form-input"
                placeholder="Cliente, cédula o N° factura..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ paddingRight: searchQuery ? 32 : 12 }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => setSearchQuery('')}
                  title="Limpiar búsqueda"
                  style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', width: 22, height: 22, padding: 0 }}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Filtro de fecha */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Desde:</span>
              <DatePicker
                value={fechaDesde}
                onChange={e => setFechaDesde(e.target.value)}
              />
              <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Hasta:</span>
              <DatePicker
                value={fechaHasta}
                onChange={e => setFechaHasta(e.target.value)}
              />
              {(fechaDesde || fechaHasta) && (
                <button
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => { setFechaDesde(''); setFechaHasta(''); }}
                  title="Limpiar filtro de fechas (Ver todas)"
                  style={{ width: 22, height: 22, padding: 0 }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        </div>

        {loadingHistorial ? (
          <div className="empty-state">
            <Loader2 size={28} className="animate-spin" style={{ color: 'var(--accent)' }} />
            <p style={{ marginTop: 8 }}>Cargando facturas...</p>
          </div>
        ) : !historial?.data || historial.data.length === 0 ? (
          <div className="empty-state">
            <p>{searchQuery || (fechaDesde || fechaHasta) ? 'No se encontraron facturas con el filtro aplicado.' : 'No hay facturas emitidas aún.'}</p>
            {searchQuery && (fechaDesde || fechaHasta) && (
              <button
                className="btn btn-secondary btn-sm"
                style={{ marginTop: 10 }}
                onClick={() => { setFechaDesde(''); setFechaHasta(''); }}
              >
                Buscar "{searchQuery}" en todas las fechas
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Factura</th>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Subtotal</th>
                  <th>IVA</th>
                  <th>Total</th>
                  <th>Método Pago</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {historial.data.map(f => {
                  const clienteNombre = f.clienteNombre || 'Cliente General';
                  const clienteIden = f.clienteIden;
                  const metodo = metodosPago.find(m => Number(m.id) === Number(f.metodoPagoId));
                  const client = clientes.find(c => Number(c.id) === Number(f.clienteId));

                  return (
                    <tr key={f.id}>
                      <td style={{ fontWeight: 600, fontFamily: 'monospace' }}>{f.numeroFactura}</td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{formatDate(f.fechaEmision)}</td>
                      <td>
                        <span style={{ fontWeight: 600 }}>{clienteNombre}</span>
                        {clienteIden && <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{clienteIden}</span>}
                      </td>
                      <td>{fmt(f.subtotal)}</td>
                      <td>{fmt(f.impuestos)}</td>
                      <td style={{ fontWeight: 700, color: 'var(--accent)' }}>{fmt(f.total)}</td>
                      <td><span className="badge badge-muted">{metodo?.nombre || '—'}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn btn-ghost btn-icon btn-sm" title="Ver / Reimprimir Comprobante" onClick={() => { setSelectedFactura(f); setModal('ver'); }}>
                            <Eye size={14}/>
                          </button>
                          <button
                            className="btn btn-ghost btn-icon btn-sm"
                            title="Descargar Factura Oficial PDF"
                            onClick={() => downloadFacturaPDF(f)}
                          >
                            <Download size={14}/>
                          </button>
                          <button
                            className="btn btn-ghost btn-icon btn-sm"
                            title={client?.email ? `Enviar a ${client.email}` : 'Cliente sin email registrado'}
                            style={{ color: client?.email ? 'var(--accent)' : 'var(--text-muted)', opacity: client?.email ? 1 : 0.45, cursor: client?.email ? 'pointer' : 'not-allowed' }}
                            onClick={() => sendFacturaByEmail(f)}
                          >
                            <Mail size={14}/>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            
            {/* Paginación */}
            {historial.totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={historial.page <= 1 || loadingHistorial}
                  onClick={() => fetchHistorial(historial.page - 1)}
                  style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  <ChevronLeft size={14} /> Anterior
                </button>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', minWidth: 120, textAlign: 'center' }}>
                  Página {historial.page} de {historial.totalPages}
                </span>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={historial.page >= historial.totalPages || loadingHistorial}
                  onClick={() => fetchHistorial(historial.page + 1)}
                  style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  Siguiente <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal facturar */}
      {modal === 'facturar' && selectedPedido && (() => {
        const dets = getDetalles(selectedPedido.id);
        const mesa = mesas.find(m => Number(m.id) === Number(selectedPedido.mesaId));
        const barra = (barras || []).find(b => Number(b.id) === Number(selectedPedido.barraId));
        const isDelivery = selectedPedido.tipoPedido === 'Delivery';

        let totalProductos = 0;
        dets.forEach(d => {
          const qty = cantidadesAFacturar[d.id] || 0;
          totalProductos += d.precioMomento * qty;
        });

        // Cálculo según régimen tributario configurado.
        // RTS: precios finales → subtotal = suma de productos; IVA solo informativo.
        // Tradicional: precios netos → IVA se suma al total.
        const esRTS = settings?.regimenSimplificado !== false;
        const tasaIVA = (settings?.tasaImpuesto || 13) / 100;
        const baseNeta = Math.round(totalProductos / (1 + tasaIVA));
        const montoIVA = totalProductos - baseNeta; // informativo en RTS
        const montoServicio = (incluirServicio && !isDelivery && selectedPedido.tipoPedido !== 'Barra') ? Math.round(totalProductos * 0.10) : 0;
        // En RTS el IVA ya está incluido en el precio; no se suma al total.
        const totalCobrar = esRTS
          ? totalProductos + montoServicio
          : totalProductos + Math.round(totalProductos * tasaIVA) + montoServicio;
        const selectedMetodoObj = metodosPago.find(m => Number(m.id) === Number(metodoPagoId));
        const isEfectivo = !selectedMetodoObj || selectedMetodoObj.nombre.toLowerCase().includes('efectivo') || selectedMetodoObj.nombre.toLowerCase().includes('cash');
        const entregadoNum = Number(montoEntregado) || 0;
        const vueltoNum = montoEntregado !== '' ? (entregadoNum - totalCobrar) : 0;
        const clienteActual = clientes.find(c => Number(c.id) === Number(selectedClienteId));

        return (
          <Modal title="Emitir Factura" onClose={handleCloseModal} size="xl"
            footer={<>
              <button className="btn btn-secondary" onClick={handleCloseModal} disabled={isSubmitting}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleEmitir} disabled={isSubmitting}>
                {isSubmitting ? 'Procesando...' : <><Receipt size={15}/> Emitir Factura ({fmt(totalCobrar)})</>}
              </button>
            </>}>
            
            {/* PANEL SUPERIOR DESTACADO: TOTAL A DECIR / COBRAR + VOZ + MÉTODOS DE PAGO + VUELTO */}
            <div className="cobro-header-panel">
              <div className="cobro-header-top">
                {/* 1. Tarjeta Total a Decir / Cobrar */}
                <div className="cobro-total-box">
                  <div className="cobro-total-box-label">Total a Decir / Cobrar</div>
                  <div className="cobro-total-box-amount">{fmt(totalCobrar)}</div>
                </div>

                {/* 2. Área de información contextual, voz, métodos y desglose */}
                <div className="cobro-info-area">
                  {/* Fila superior: Origen/Cliente y Pastillas de Pago */}
                  <div className="cobro-meta-row">
                    <div className="cobro-order-tag">
                      <span>{isDelivery ? 'Delivery' : selectedPedido.tipoPedido === 'Barra' ? (barra ? `Barra ${barra.numeroBarra}` : 'Barra') : (mesa ? `Mesa ${mesa.numeroMesa}` : 'Local')}</span>
                      <span style={{ color: 'var(--text-muted)' }}>·</span>
                      <span style={{ color: 'var(--text-primary)' }}>
                        {clienteActual?.nombre ? clienteActual.nombre.toUpperCase() : 'CLIENTE GENERAL'}
                      </span>
                    </div>

                    {/* Pastillas de Selección Rápida de Método de Pago */}
                    <div className="cobro-payment-pills">
                      <span className="cobro-payment-pills-label">Pago:</span>
                      {metodosPago.filter(m => m.activo).map(m => {
                        const isSelected = String(metodoPagoId) === String(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            className={`cobro-pill-btn ${isSelected ? 'active' : ''}`}
                            onClick={() => setMetodoPagoId(m.id)}
                          >
                            {getMetodoIcon(m.nombre)}
                            <span>{m.nombre}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Fila de desglose con toggle */}
                  <div>
                    <div className="cobro-desglose-line">
                      <span>Desglose: Consumo {fmt(totalProductos)}{!esRTS && montoIVA > 0 ? ` | IVA ${fmt(montoIVA)}` : ''}{montoServicio > 0 ? ` | Serv. ${fmt(montoServicio)}` : ''}</span>
                      <button
                        type="button"
                        className="cobro-desglose-toggle"
                        onClick={() => setShowDesglose(v => !v)}
                        title="Ver desglose completo de impuestos"
                      >
                        {showDesglose ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    </div>
                    {showDesglose && (
                      <div className="cobro-desglose-box">
                        <div><strong>Total Productos:</strong> {fmt(totalProductos)}</div>
                        {!esRTS && (
                          <div><strong>IVA {settings?.tasaImpuesto || 13}%:</strong> {fmt(Math.round(totalProductos * tasaIVA))}</div>
                        )}
                        {montoServicio > 0 && <div><strong>Servicio 10% (Ley 9116):</strong> {fmt(montoServicio)}</div>}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Barra de Calculadora de Vuelto (cuando el método es Efectivo) */}
              {isEfectivo && (
                <div className="cobro-vuelto-bar">
                  <div className="cobro-vuelto-left">
                    <span className="cobro-vuelto-label">Entregado:</span>
                    <div className="cobro-vuelto-input-wrapper">
                      <span className="cobro-vuelto-currency-symbol">₡</span>
                      <input
                        type="number"
                        className="cobro-vuelto-input"
                        placeholder="0"
                        value={montoEntregado}
                        onChange={e => setMontoEntregado(e.target.value)}
                      />
                    </div>
                    <div className="cobro-billete-pills">
                      {getBilletesSugeridos(totalCobrar).map((billete) => (
                        <button
                          key={billete}
                          type="button"
                          className="cobro-billete-btn"
                          onClick={() => setMontoEntregado(String(billete))}
                        >
                          {fmt(billete)}
                        </button>
                      ))}
                      {totalCobrar > 0 && (
                        <button
                          type="button"
                          className="cobro-billete-btn"
                          onClick={() => setMontoEntregado(String(totalCobrar))}
                          title="Pagar con monto exacto"
                        >
                          Exacto
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="cobro-vuelto-right">
                    <span className="cobro-vuelto-title" style={{ color: 'var(--text-secondary)' }}>
                      {vueltoNum >= 0 ? 'Vuelto al Cliente:' : 'Falta por Cobrar:'}
                    </span>
                    <div className={vueltoNum >= 0 ? 'cobro-vuelto-badge-success' : 'cobro-vuelto-badge-warning'}>
                      {fmt(Math.abs(vueltoNum))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* SECCIÓN CLIENTE DE LA FACTURA */}
            <div style={{
              padding: '12px 16px',
              background: 'var(--bg-card)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)',
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 260 }}>
                <label className="form-label" style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                  Cliente Factura:
                </label>
                <div style={{ flex: 1 }}>
                  <SearchableSelect
                    options={clientes.map(c => ({
                      value: c.id,
                      label: c.identificacionFiscal ? `${c.nombre} (${c.identificacionFiscal})` : c.nombre
                    }))}
                    value={selectedClienteId}
                    onChange={handleClienteChange}
                    placeholder="-- Seleccioná o buscá un cliente --"
                  />
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { setQuickClientForm(EMPTY_CLIENT); setShowQuickClientModal(true); }}
                style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6, height: 36 }}
                title="Registrar nuevo cliente"
              >
                <Plus size={15} />
                <span>Nuevo Cliente</span>
              </button>
            </div>

            {/* TABLA DE PRODUCTOS A FACTURAR */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Productos a cobrar en esta factura
                </span>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginLeft: 8 }}>
                  (Ajustá las cantidades si desean pagar por separado)
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.78rem', padding: '3px 8px' }}
                  onClick={() => {
                    const all = {};
                    dets.forEach(d => {
                      const pending = d.cantidad - (d.cantidadFacturada || 0);
                      if (pending > 0) all[d.id] = pending;
                    });
                    setCantidadesAFacturar(all);
                  }}
                  title="Marcar todos los productos pendientes para cobrar juntos"
                >
                  Seleccionar Todos
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.78rem', padding: '3px 8px' }}
                  onClick={() => {
                    const none = {};
                    dets.forEach(d => {
                      const pending = d.cantidad - (d.cantidadFacturada || 0);
                      if (pending > 0) none[d.id] = 0;
                    });
                    setCantidadesAFacturar(none);
                  }}
                  title="Poner todos en 0 para elegir solo los productos de una persona"
                >
                  Limpiar Selección
                </button>
              </div>
            </div>

            <div className="table-wrapper" style={{ marginBottom: 16 }}>
              <table>
                <thead><tr><th>Producto</th><th>Pendiente</th><th>A Facturar</th><th>P. Unit. (IVA incl.)</th><th>Subtotal</th></tr></thead>
                <tbody>
                  {dets.map(d => {
                    const prod = productos.find(p => Number(p.id) === Number(d.productoId));
                    const pending = d.cantidad - (d.cantidadFacturada || 0);
                    if (pending <= 0) return null;
                    const currentQty = cantidadesAFacturar[d.id] || 0;

                    return (
                      <tr key={d.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{prod?.nombre || 'Producto'}</div>
                        </td>
                        <td>{pending}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <button className="btn btn-sm btn-secondary" style={{ padding: '0 8px' }} onClick={() => setCantidadesAFacturar(prev => ({ ...prev, [d.id]: Math.max(0, currentQty - 1) }))}>-</button>
                            <span style={{ minWidth: 20, textAlign: 'center', fontWeight: 700 }}>{currentQty}</span>
                            <button className="btn btn-sm btn-secondary" style={{ padding: '0 8px' }} onClick={() => setCantidadesAFacturar(prev => ({ ...prev, [d.id]: Math.min(pending, currentQty + 1) }))}>+</button>
                          </div>
                        </td>
                        <td>{fmt(d.precioMomento)}</td>
                        <td style={{ fontWeight: 600 }}>{fmt(d.precioMomento * currentQty)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Resumen de productos ya facturados previamente en este pedido */}
            {dets.some(d => (d.cantidadFacturada || 0) > 0) && (
              <div style={{
                marginBottom: 16,
                padding: '10px 14px',
                background: 'var(--bg-hover)',
                borderRadius: 'var(--radius-sm)',
                border: '1px dashed var(--border)',
                fontSize: '0.82rem'
              }}>
                <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  ✓ Productos ya facturados por separado en esta mesa:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {dets.filter(d => (d.cantidadFacturada || 0) > 0).map(d => {
                    const prod = productos.find(p => Number(p.id) === Number(d.productoId));
                    return (
                      <span key={`prev-${d.id}`} className="badge badge-muted" style={{ padding: '2px 8px' }}>
                        {d.cantidadFacturada}x {prod?.nombre || 'Producto'} (Cobrado)
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Checkbox de 10% de Servicio — solo visible para pedidos en mesa (tipoPedido === 'Local') */}
            {!isDelivery && selectedPedido.tipoPedido !== 'Barra' && (
            <div style={{
              margin: '16px 0',
              padding: '14px 16px',
              background: 'var(--bg-hover)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)'
            }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 12, cursor: 'pointer', margin: 0 }}>
                <input
                  type="checkbox"
                  checked={incluirServicio}
                  onChange={e => setIncluirServicio(e.target.checked)}
                  style={{ width: 18, height: 18, marginTop: 2, cursor: 'pointer' }}
                />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                    Incluir 10% por concepto de servicio (+{fmt(Math.round(totalProductos * 0.10))})
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                    Opcional para consumo en el local (desmarcado por defecto).
                  </div>
                </div>
              </label>
            </div>
            )}
          </Modal>
        );
      })()}

      {/* Modal Quick Nuevo Cliente desde Facturación */}
      {showQuickClientModal && (
        <Modal
          title="Nuevo Cliente"
          onClose={() => setShowQuickClientModal(false)}
          size="md"
          footer={<>
            <button className="btn btn-secondary" onClick={() => setShowQuickClientModal(false)}>Cancelar</button>
            <button className="btn btn-primary" onClick={handleSaveQuickClient}>Guardar y Asignar</button>
          </>}
        >
          {/* 1. Cédula primero */}
          <div className="form-group">
            <label className="form-label">Cédula / NIT / DNI</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="form-input"
                value={quickClientForm.identificacionFiscal}
                onChange={handleQuickCedulaChange}
                placeholder="Ej: 3-101-195015 o 1-1234-5678"
                autoFocus
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleQuickConsultarHacienda()}
                disabled={loadingQuickHacienda}
                title="Consultar nombre en Hacienda"
                style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6 }}
              >
                {loadingQuickHacienda ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                <span>{loadingQuickHacienda ? 'Buscando...' : 'Buscar'}</span>
              </button>
            </div>
          </div>

          {/* 2. Nombre Completo */}
          <div className="form-group">
            <label className="form-label">Nombre completo *</label>
            <input
              className="form-input"
              value={quickClientForm.nombre}
              onChange={e => setQuickClientForm(f => ({ ...f, nombre: e.target.value }))}
              placeholder="Ej: Juan Pérez o Razón Social"
            />
          </div>

          {/* 3 y 4. Teléfono y Email */}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Teléfono</label>
              <input
                className="form-input"
                value={quickClientForm.telefono}
                onChange={e => setQuickClientForm(f => ({ ...f, telefono: e.target.value }))}
                placeholder="Ej: 8888-1234"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                className="form-input"
                type="email"
                value={quickClientForm.email}
                onChange={e => setQuickClientForm(f => ({ ...f, email: e.target.value }))}
                placeholder="correo@ejemplo.com"
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Modal ver factura */}
      {modal === 'ver' && selectedFactura && (() => {
        const pedido = pedidos.find(p => Number(p.id) === Number(selectedFactura.pedidoId));
        const cliente = clientes.find(c => Number(c.id) === Number(selectedFactura.clienteId)) || clientes.find(c => Number(c.id) === Number(pedido?.clienteId));
        const mesa = mesas.find(m => Number(m.id) === Number(pedido?.mesaId));
        const barra = (barras || []).find(b => Number(b.id) === Number(pedido?.barraId));
        const metodoNombre = metodosPago.find(m => Number(m.id) === Number(selectedFactura.metodoPagoId))?.nombre || 'Efectivo';

        // En RTS el subtotal guardado en BD ya es el precio final de productos.
        // Para facturas históricas que guardaron subtotalSinIVA, hacemos fallback
        // al total (que siempre fue correcto) como aproximación conservadora.
        const esRTSVer = settings?.regimenSimplificado !== false;
        const subtotalBase = selectedFactura.subtotal || selectedFactura.total || 0;
        const impuestosIVA = selectedFactura.impuestos || 0;
        const montoServicio = selectedFactura.servicio || 0;
        const totalFinal = selectedFactura.total || 0;

        let itemsCobrados = [];
        if (selectedFactura.detalles && selectedFactura.detalles.length > 0) {
          itemsCobrados = selectedFactura.detalles;
        } else if (selectedFactura.pedidoId) {
          itemsCobrados = detallePedidos
            .filter(d => Number(d.pedidoId) === Number(selectedFactura.pedidoId))
            .map(d => ({
              ...d,
              cantidad: d.cantidadFacturada || d.cantidad
            }));
        }

        return (
          <Modal title={`Comprobante — Factura ${selectedFactura.numeroFactura}`} onClose={handleCloseModal} size="lg"
            footer={<>
              <button className="btn btn-secondary" onClick={handleCloseModal}>Cerrar</button>
              <button className="btn btn-secondary" onClick={() => downloadFacturaPDF(selectedFactura)}>
                <Download size={14}/> Descargar PDF Oficial
              </button>
              <button className="btn btn-primary" onClick={() => window.print()}>
                <Printer size={14}/> Reimprimir Comprobante
              </button>
            </>}>

            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 12,
              padding: '12px 16px',
              background: 'var(--bg-hover)',
              borderRadius: 'var(--radius-sm)',
              marginBottom: 16
            }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Cliente</div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{cliente?.nombre || 'Cliente General'}</div>
                {cliente?.identificacionFiscal && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>ID: {cliente.identificacionFiscal}</div>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Origen / Atendido en</div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  {pedido?.tipoPedido === 'Delivery' ? 'Delivery / Para Llevar' : pedido?.tipoPedido === 'Barra' ? (barra ? `Barra ${barra.numeroBarra}` : 'Barra') : (mesa ? `Mesa ${mesa.numeroMesa}` : 'Consumo en Local')}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{formatDate(selectedFactura.fechaEmision)}</div>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: 8, color: 'var(--text-primary)' }}>
                Detalle de Productos Cobrados ({itemsCobrados.length})
              </div>
              {itemsCobrados.length === 0 ? (
                <div style={{ padding: 12, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  No se encontraron los ítems individuales de esta factura.
                </div>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th>Cant.</th>
                        <th>P. Unit. (IVA incl.)</th>
                        <th>Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {itemsCobrados.map((d, i) => {
                        const prod = productos.find(p => Number(p.id) === Number(d.productoId));
                        const cant = d.cantidad || 1;
                        const precio = d.precioMomento || (prod?.precioUnitario || 0);
                        return (
                          <tr key={i}>
                            <td style={{ fontWeight: 600 }}>{prod?.nombre || 'Producto'}</td>
                            <td>{cant}</td>
                            <td>{fmt(precio)}</td>
                            <td style={{ fontWeight: 600, color: 'var(--accent)' }}>{fmt(precio * cant)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  <strong>Método de Pago:</strong> <span className="badge badge-muted">{metodoNombre}</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  Nro. Factura: <code style={{ fontWeight: 700 }}>{selectedFactura.numeroFactura}</code>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                  <span>Subtotal consumo:</span>
                  <span>{fmt(subtotalBase)}</span>
                </div>
                {!esRTSVer && impuestosIVA > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    <span>{`IVA ${settings?.tasaImpuesto || 13}%:`}</span>
                    <span>{`+${fmt(impuestosIVA)}`}</span>
                  </div>
                )}
                {montoServicio > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', color: 'var(--warning)', fontWeight: 600 }}>
                    <span>Servicio 10% (Salón):</span>
                    <span>+{fmt(montoServicio)}</span>
                  </div>
                )}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '1.15rem',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  borderTop: '1px solid var(--border)',
                  paddingTop: 6,
                  marginTop: 4
                }}>
                  <span>TOTAL COBRADO:</span>
                  <span style={{ color: 'var(--accent)' }}>{fmt(totalFinal)}</span>
                </div>
              </div>
            </div>

          </Modal>
        );
      })()}
    </div>
  );
}
