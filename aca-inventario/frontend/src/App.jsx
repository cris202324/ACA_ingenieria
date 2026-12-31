import { useEffect, useMemo, useRef, useState } from 'react';
import {
  categoriasApi,
  movimientosApi,
  productosApi,
  ventasApi,
} from './services/api';
import './App.css';

const MONEY = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

function extractErrorMessage(err, fallback = 'Ocurrió un error inesperado.') {
  const data = err?.response?.data;
  if (data?.errors) {
    return Object.values(data.errors).flat().join(' ');
  }
  return data?.message || err?.message || fallback;
}

function getFechaVenta(venta) {
  const raw = venta?.created_at || venta?.fecha_venta || venta?.fecha;
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toLocalDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfWeekMonday(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = dom, 1 = lun ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveImageUrl(url) {
  if (!url) return null;
  const isHttpsPage =
    typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isLoopback = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(url);
  if (isHttpsPage && isLoopback) return null;
  return url;
}

const fieldLabelStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 12,
  fontWeight: 600,
};

export default function App() {
  const [tab, setTab] = useState('productos');
  const [categorias, setCategorias] = useState([]);
  const [productos, setProductos] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [ventas, setVentas] = useState([]);
  const [buscar, setBuscar] = useState('');
  const [buscarPos, setBuscarPos] = useState('');
  const [filtroMetodo, setFiltroMetodo] = useState('');
  const [filtroPeriodo, setFiltroPeriodo] = useState('todos'); // 'todos' | 'hoy' | 'semana' | 'fecha'
  const [fechaFiltro, setFechaFiltro] = useState(''); // 'YYYY-MM-DD'
  const [feedback, setFeedback] = useState(null);

  const [catForm, setCatForm] = useState({ nombre: '', descripcion: '' });

  const [prodForm, setProdForm] = useState({
    categoria_id: '',
    sku: '',
    nombre: '',
    valor_por_mayor: '',
    valor_final: '',
    stock_actual: 0,
    stock_minimo: 0,
    imagen: null,
  });
  const [previewUrl, setPreviewUrl] = useState(null);

  const [movForm, setMovForm] = useState({
    producto_id: '',
    tipo: 'entrada',
    cantidad: 1,
    referencia: '',
    motivo: '',
  });

  // Estado del carrito POS
  const [carrito, setCarrito] = useState([]); // [{ producto, cantidad }]
  const [ventaForm, setVentaForm] = useState({
    metodo_pago: 'efectivo',
    referencia: '',
  });
  const [submittingVenta, setSubmittingVenta] = useState(false);

  const didMountRef = useRef(false);
  const prodRequestIdRef = useRef(0);
  const ventasRequestIdRef = useRef(0);

  const sincronizarCarrito = (prodsData) => {
    setCarrito((prev) =>
      prev
        .map((item) => {
          const fresh = prodsData.find((p) => p.id === item.producto.id);
          if (!fresh || fresh.stock_actual <= 0) return null;
          return {
            producto: fresh,
            cantidad: Math.min(item.cantidad, fresh.stock_actual),
          };
        })
        .filter(Boolean)
    );
  };

  const loadProductos = async (searchText = buscar) => {
    const reqId = ++prodRequestIdRef.current;
    try {
      const res = await productosApi.list(searchText.trim() ? { buscar: searchText.trim() } : {});
      if (reqId !== prodRequestIdRef.current) return;

      const prodsData = Array.isArray(res.data) ? res.data : res.data?.data ?? [];
      setProductos(prodsData);
      sincronizarCarrito(prodsData);
      setMovForm((prev) => ({
        ...prev,
        producto_id: prev.producto_id || prodsData[0]?.id || '',
      }));
    } catch (err) {
      if (reqId !== prodRequestIdRef.current) return;
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'No se pudieron cargar los productos.'),
      });
    }
  };

  const loadVentas = async (metodo = filtroMetodo) => {
    const reqId = ++ventasRequestIdRef.current;
    try {
      const res = await ventasApi.list(metodo ? { metodo_pago: metodo } : {});
      if (reqId !== ventasRequestIdRef.current) return;
      const ventasData = Array.isArray(res.data) ? res.data : res.data?.data ?? [];
      setVentas(ventasData);
    } catch (err) {
      if (reqId !== ventasRequestIdRef.current) return;
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'No se pudo cargar el historial de ventas.'),
      });
    }
  };

  const loadAll = async (searchText = buscar, metodo = filtroMetodo) => {
    const reqId = ++prodRequestIdRef.current;
    const ventasReqId = ++ventasRequestIdRef.current;
    try {
      const [catsRes, prodsRes, movsRes, ventasRes] = await Promise.all([
        categoriasApi.list(),
        productosApi.list(searchText.trim() ? { buscar: searchText.trim() } : {}),
        movimientosApi.list(),
        ventasApi.list(metodo ? { metodo_pago: metodo } : {}),
      ]);

      const catsData = Array.isArray(catsRes.data) ? catsRes.data : catsRes.data?.data ?? [];
      const prodsData = Array.isArray(prodsRes.data) ? prodsRes.data : prodsRes.data?.data ?? [];
      const movsData = Array.isArray(movsRes.data) ? movsRes.data : movsRes.data?.data ?? [];
      const ventasData = Array.isArray(ventasRes.data) ? ventasRes.data : ventasRes.data?.data ?? [];

      setCategorias(catsData);
      if (reqId === prodRequestIdRef.current) {
        setProductos(prodsData);
        sincronizarCarrito(prodsData);
        setMovForm((prev) => ({
          ...prev,
          producto_id: prev.producto_id || prodsData[0]?.id || '',
        }));
      }
      setMovimientos(movsData);
      if (ventasReqId === ventasRequestIdRef.current) {
        setVentas(ventasData);
      }

      setProdForm((prev) => ({
        ...prev,
        categoria_id: prev.categoria_id || catsData[0]?.id || '',
      }));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractErrorMessage(err, 'No se pudo cargar la API.'),
      });
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      loadProductos(buscar);
    }, 250);

    return () => clearTimeout(timer);
  }, [buscar]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const productosPos = useMemo(() => {
    const q = buscarPos.trim().toLowerCase();
    if (!q) return productos;
    return productos.filter((p) => {
      const nombre = String(p.nombre ?? '').toLowerCase();
      const sku = String(p.sku ?? '').toLowerCase();
      const categoria = String(p.categoria?.nombre ?? '').toLowerCase();
      return nombre.includes(q) || sku.includes(q) || categoria.includes(q);
    });
  }, [productos, buscarPos]);

  const ventasFiltradas = useMemo(() => {
    const now = new Date();
    const hoyKey = toLocalDateKey(now);
    const inicioSemana = startOfWeekMonday(now);
    const finSemana = new Date(inicioSemana);
    finSemana.setDate(inicioSemana.getDate() + 7);

    return ventas.filter((v) => {
      const fecha = getFechaVenta(v);
      if (filtroPeriodo === 'hoy') {
        return fecha ? toLocalDateKey(fecha) === hoyKey : false;
      }
      if (filtroPeriodo === 'semana') {
        return fecha ? fecha >= inicioSemana && fecha < finSemana : false;
      }
      if (filtroPeriodo === 'fecha' && fechaFiltro) {
        return fecha ? toLocalDateKey(fecha) === fechaFiltro : false;
      }
      return true;
    });
  }, [ventas, filtroPeriodo, fechaFiltro]);

  const totalVentasFiltradas = useMemo(
    () => ventasFiltradas.reduce((acc, v) => acc + Number(v.total ?? 0), 0),
    [ventasFiltradas]
  );

  const obtenerEtiquetaPeriodo = () => {
    if (filtroPeriodo === 'hoy') return `Hoy (${toLocalDateKey(new Date())})`;
    if (filtroPeriodo === 'semana') return 'Esta semana (Lun-Dom)';
    if (filtroPeriodo === 'fecha' && fechaFiltro) return `Día ${fechaFiltro}`;
    return 'Todo el historial';
  };

  const handleDescargarCsv = () => {
    if (ventasFiltradas.length === 0) return;

    const periodo = obtenerEtiquetaPeriodo();
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const encabezados = ['Código', 'Fecha', 'Método', 'Referencia', 'Detalle', 'Total'];
    const filas = ventasFiltradas.map((v) => {
      const fecha = getFechaVenta(v);
      const detalle = (v.detalles || [])
        .map((d) => `${d.producto?.nombre || `Prod #${d.producto_id}`} x${d.cantidad}`)
        .join(' | ');
      return [
        v.codigo || `#${v.id}`,
        fecha ? fecha.toLocaleString('es-CO') : '-',
        v.metodo_pago || '-',
        v.referencia || '-',
        detalle || '-',
        Number(v.total ?? 0),
      ]
        .map(escapeCsv)
        .join(';');
    });

    const resumen = [
      ['', '', '', '', 'TOTAL', totalVentasFiltradas].map(escapeCsv).join(';'),
    ];

    const csvContent =
      '\uFEFF' +
      [
        escapeCsv(`Reporte de ventas - ${periodo}`),
        encabezados.map(escapeCsv).join(';'),
        ...filas,
        ...resumen,
      ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = filtroPeriodo === 'fecha' && fechaFiltro ? fechaFiltro : filtroPeriodo;
    link.download = `reporte-ventas-${slug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImprimirReporte = () => {
    if (ventasFiltradas.length === 0) return;

    const periodo = obtenerEtiquetaPeriodo();
    const porMetodo = ventasFiltradas.reduce((acc, v) => {
      const m = v.metodo_pago || 'otro';
      acc[m] = (acc[m] || 0) + Number(v.total ?? 0);
      return acc;
    }, {});

    const filasHtml = ventasFiltradas
      .map((v) => {
        const fecha = getFechaVenta(v);
        const detalle = (v.detalles || [])
          .map((d) => `${d.producto?.nombre || `Prod #${d.producto_id}`} x${d.cantidad}`)
          .join(', ');
        return `
          <tr>
            <td>${escapeHtml(v.codigo || `#${v.id}`)}</td>
            <td>${escapeHtml(fecha ? fecha.toLocaleString('es-CO') : '-')}</td>
            <td>${escapeHtml(v.metodo_pago || '-')}</td>
            <td>${escapeHtml(v.referencia || '-')}</td>
            <td>${escapeHtml(detalle || '-')}</td>
            <td style="text-align:right">${escapeHtml(MONEY.format(Number(v.total ?? 0)))}</td>
          </tr>`;
      })
      .join('');

    const resumenMetodosHtml = Object.entries(porMetodo)
      .map(([m, total]) => `<li><strong>${escapeHtml(m)}:</strong> ${escapeHtml(MONEY.format(total))}</li>`)
      .join('');

    const win = window.open('', '_blank', 'width=900,height=650');
    if (!win) {
      setFeedback({
        type: 'error',
        text: 'El navegador bloqueó la ventana de impresión. Permite ventanas emergentes para este sitio.',
      });
      return;
    }

    win.document.write(`
      <!doctype html>
      <html lang="es">
        <head>
          <meta charset="utf-8" />
          <title>Reporte de ventas - ${escapeHtml(periodo)}</title>
          <style>
            body { font-family: system-ui, sans-serif; color: #1f2421; margin: 24px; }
            h1 { margin: 0 0 4px; font-size: 20px; }
            p { margin: 0 0 12px; color: #555; font-size: 13px; }
            ul { margin: 0 0 16px; padding-left: 18px; font-size: 13px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
            th { background: #f3f5f2; }
            .total { margin-top: 14px; text-align: right; font-size: 16px; font-weight: 700; }
          </style>
        </head>
        <body>
          <h1>Reporte de Ventas — Inventario ACA</h1>
          <p>Periodo: <strong>${escapeHtml(periodo)}</strong> · Método: <strong>${escapeHtml(filtroMetodo || 'Todos')}</strong> · Ventas: <strong>${ventasFiltradas.length}</strong></p>
          <ul>${resumenMetodosHtml}</ul>
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Fecha</th>
                <th>Método</th>
                <th>Referencia</th>
                <th>Detalle</th>
                <th style="text-align:right">Total</th>
              </tr>
            </thead>
            <tbody>${filasHtml}</tbody>
          </table>
          <div class="total">Total del periodo: ${escapeHtml(MONEY.format(totalVentasFiltradas))}</div>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  const handleImagenChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setProdForm((prev) => ({ ...prev, imagen: file }));
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
  };

  const handleCreateCategoria = async (e) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await categoriasApi.create(catForm);
      setCatForm({ nombre: '', descripcion: '' });
      setFeedback({ type: 'ok', text: 'Categoría creada.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: extractErrorMessage(err) });
    }
  };

  const handleDeleteCategoria = async (id) => {
    setFeedback(null);
    try {
      await categoriasApi.remove(id);
      setFeedback({ type: 'ok', text: 'Categoría eliminada.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: extractErrorMessage(err) });
    }
  };

  const handleCreateProducto = async (e) => {
    e.preventDefault();
    setFeedback(null);

    const categoriaId = Number(prodForm.categoria_id);
    if (!categoriaId) {
      setFeedback({ type: 'error', text: 'Selecciona una categoría válida antes de registrar el producto.' });
      return;
    }

    try {
      const valorFinal = Number(prodForm.valor_final);
      const valorMayor = Number(prodForm.valor_por_mayor);

      const fd = new FormData();
      fd.append('categoria_id', String(categoriaId));
      if (prodForm.sku.trim()) fd.append('sku', prodForm.sku.trim());
      fd.append('nombre', prodForm.nombre.trim());
      fd.append('valor_por_mayor', String(valorMayor));
      fd.append('valor_final', String(valorFinal));
      fd.append('precio_unitario', String(valorFinal));
      fd.append('stock_actual', String(Number(prodForm.stock_actual)));
      fd.append('stock_minimo', String(Number(prodForm.stock_minimo)));
      if (prodForm.imagen) {
        fd.append('imagen', prodForm.imagen);
      }

      await productosApi.create(fd);

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setProdForm((prev) => ({
        ...prev,
        sku: '',
        nombre: '',
        valor_por_mayor: '',
        valor_final: '',
        stock_actual: 0,
        stock_minimo: 0,
        imagen: null,
      }));
      setFeedback({ type: 'ok', text: 'Producto registrado.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: extractErrorMessage(err) });
    }
  };

  const handleCreateMovimiento = async (e) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await movimientosApi.create({
        ...movForm,
        producto_id: Number(movForm.producto_id),
        cantidad: Number(movForm.cantidad),
      });
      setMovForm((prev) => ({ ...prev, cantidad: 1, referencia: '', motivo: '' }));
      setFeedback({ type: 'ok', text: 'Movimiento aplicado y stock actualizado.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: extractErrorMessage(err) });
    }
  };

  // Carrito POS
  const agregarAlCarrito = (producto) => {
    setFeedback(null);
    if (producto.stock_actual <= 0) {
      setFeedback({ type: 'error', text: `${producto.nombre} no tiene stock disponible.` });
      return;
    }
    setCarrito((prev) => {
      const idx = prev.findIndex((i) => i.producto.id === producto.id);
      if (idx === -1) return [...prev, { producto, cantidad: 1 }];
      const actual = prev[idx];
      if (actual.cantidad >= producto.stock_actual) {
        setFeedback({
          type: 'error',
          text: `Stock máximo para ${producto.nombre}: ${producto.stock_actual}.`,
        });
        return prev;
      }
      const next = [...prev];
      next[idx] = { ...actual, cantidad: actual.cantidad + 1 };
      return next;
    });
  };

  const cambiarCantidad = (productoId, delta) => {
    setCarrito((prev) =>
      prev
        .map((item) => {
          if (item.producto.id !== productoId) return item;
          const nueva = item.cantidad + delta;
          if (nueva <= 0) return null;
          return { ...item, cantidad: Math.min(nueva, item.producto.stock_actual) };
        })
        .filter(Boolean)
    );
  };

  const totalCarrito = useMemo(
    () =>
      carrito.reduce((acc, item) => {
        const precio = Number(item.producto.valor_final ?? item.producto.precio_unitario ?? 0);
        return acc + precio * item.cantidad;
      }, 0),
    [carrito]
  );

  const handleCreateVenta = async (e) => {
    e.preventDefault();
    if (!carrito.length) return;
    setFeedback(null);
    setSubmittingVenta(true);
    try {
      const res = await ventasApi.create({
        metodo_pago: ventaForm.metodo_pago,
        referencia: ventaForm.referencia.trim() || undefined,
        items: carrito.map((item) => ({
          producto_id: item.producto.id,
          cantidad: item.cantidad,
        })),
      });
      const codigo = res.data?.codigo ? ` (${res.data.codigo})` : '';
      setCarrito([]);
      setVentaForm((prev) => ({ ...prev, referencia: '' }));
      setFeedback({ type: 'ok', text: `Venta registrada${codigo} y stock descontado.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setSubmittingVenta(false);
    }
  };

  const totalItemsCarrito = carrito.reduce((acc, i) => acc + i.cantidad, 0);

  return (
    <main className="app-main">
      <h1>Inventario ACA (Laravel 12 + React)</h1>

      <nav className="app-nav">
        <button type="button" onClick={() => setTab('productos')} disabled={tab === 'productos'}>
          PRODUCTOS
        </button>
        <button type="button" onClick={() => setTab('ventas')} disabled={tab === 'ventas'}>
          POS / VENTAS ({totalItemsCarrito})
        </button>
        <button type="button" onClick={() => setTab('historial')} disabled={tab === 'historial'}>
          HISTORIAL VENTAS
        </button>
        <button type="button" onClick={() => setTab('categorias')} disabled={tab === 'categorias'}>
          CATEGORÍAS
        </button>
        <button type="button" onClick={() => setTab('movimientos')} disabled={tab === 'movimientos'}>
          MOVIMIENTOS
        </button>
      </nav>

      {feedback && (
        <div
          style={{
            padding: 10,
            marginBottom: 16,
            border: '1px solid',
            borderColor: feedback.type === 'error' ? '#c62828' : '#2e7d32',
            background: feedback.type === 'error' ? '#ffebee' : '#e8f5e9',
            color: '#1b1b1b',
            borderRadius: 8,
          }}
        >
          {feedback.text}
        </div>
      )}

      {tab === 'categorias' && (
        <section>
          <form onSubmit={handleCreateCategoria} className="form-row-responsive">
            <input
              placeholder="Nombre"
              value={catForm.nombre}
              onChange={(e) => setCatForm({ ...catForm, nombre: e.target.value })}
              required
            />
            <input
              placeholder="Descripción"
              value={catForm.descripcion}
              onChange={(e) => setCatForm({ ...catForm, descripcion: e.target.value })}
            />
            <button type="submit">Crear categoría</button>
          </form>

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Descripción</th>
                  <th>Productos</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {categorias.map((c) => (
                  <tr key={c.id}>
                    <td>{c.nombre}</td>
                    <td>{c.descripcion || '-'}</td>
                    <td>{c.productos_count ?? 0}</td>
                    <td>
                      <button type="button" onClick={() => handleDeleteCategoria(c.id)}>
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'productos' && (
        <section>
          <form onSubmit={handleCreateProducto} className="form-row-responsive">
            <label style={fieldLabelStyle}>
              Categoría
              <select
                value={prodForm.categoria_id}
                onChange={(e) => setProdForm({ ...prodForm, categoria_id: e.target.value })}
                required
              >
                <option value="">Categoría...</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label style={fieldLabelStyle}>
              SKU (opcional)
              <input
                placeholder="SKU (opcional)"
                value={prodForm.sku}
                onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
              />
            </label>
            <label style={fieldLabelStyle}>
              Nombre
              <input
                placeholder="Nombre"
                value={prodForm.nombre}
                onChange={(e) => setProdForm({ ...prodForm, nombre: e.target.value })}
                required
              />
            </label>
            <label style={fieldLabelStyle}>
              Valor por mayor
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Valor por mayor"
                value={prodForm.valor_por_mayor}
                onChange={(e) => setProdForm({ ...prodForm, valor_por_mayor: e.target.value })}
                required
              />
            </label>
            <label style={fieldLabelStyle}>
              Valor final
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Valor final"
                value={prodForm.valor_final}
                onChange={(e) => setProdForm({ ...prodForm, valor_final: e.target.value })}
                required
              />
            </label>
            <label style={fieldLabelStyle}>
              Stock inicial
              <input
                type="number"
                min="0"
                aria-label="Stock inicial"
                value={prodForm.stock_actual}
                onChange={(e) => setProdForm({ ...prodForm, stock_actual: e.target.value })}
              />
            </label>
            <label style={fieldLabelStyle}>
              Stock límite (mínimo)
              <input
                type="number"
                min="0"
                aria-label="Stock límite (mínimo)"
                value={prodForm.stock_minimo}
                onChange={(e) => setProdForm({ ...prodForm, stock_minimo: e.target.value })}
              />
            </label>
            <label style={fieldLabelStyle}>
              Foto
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImagenChange}
              />
            </label>
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Vista previa"
                style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 4 }}
              />
            )}
            <button type="submit">Crear producto</button>
          </form>

          <div className="pos-search-bar">
            <input
              placeholder="Buscar por nombre o SKU..."
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
              style={{ flex: 1 }}
            />
            {buscar && (
              <button type="button" onClick={() => setBuscar('')}>
                Limpiar
              </button>
            )}
          </div>

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Foto</th>
                  <th>SKU</th>
                  <th>Nombre</th>
                  <th>Categoría</th>
                  <th>Mayor</th>
                  <th>Final</th>
                  <th>Stock</th>
                  <th>Límite / Mín.</th>
                  <th>POS</th>
                </tr>
              </thead>
              <tbody>
                {productos.map((p) => {
                  const bajo = p.stock_actual <= p.stock_minimo;
                  const finalPrice = Number(p.valor_final ?? p.precio_unitario ?? 0);
                  const imgSrc = resolveImageUrl(p.imagen_url);
                  return (
                    <tr key={p.id} style={{ background: bajo ? '#fff3e0' : 'transparent' }}>
                      <td>
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={p.nombre}
                            style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 4 }}
                          />
                        ) : (
                          '-'
                        )}
                      </td>
                      <td>{p.sku}</td>
                      <td>{p.nombre}</td>
                      <td>{p.categoria?.nombre || '-'}</td>
                      <td>{MONEY.format(Number(p.valor_por_mayor ?? 0))}</td>
                      <td>{MONEY.format(finalPrice)}</td>
                      <td>{p.stock_actual}</td>
                      <td>{p.stock_minimo}</td>
                      <td>
                        <button
                          type="button"
                          disabled={p.stock_actual <= 0}
                          onClick={() => agregarAlCarrito(p)}
                        >
                          + Carrito
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mobile-cards">
            {productos.map((p) => {
              const bajo = p.stock_actual <= p.stock_minimo;
              const finalPrice = Number(p.valor_final ?? p.precio_unitario ?? 0);
              const imgSrc = resolveImageUrl(p.imagen_url);
              return (
                <article
                  key={p.id}
                  className="mobile-card"
                  style={{ background: bajo ? '#fff3e0' : 'var(--surface)' }}
                >
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
                    {imgSrc && (
                      <img
                        src={imgSrc}
                        alt={p.nombre}
                        style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 6 }}
                      />
                    )}
                    <div>
                      <strong>{p.nombre}</strong>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        SKU: {p.sku || '-'} · {p.categoria?.nombre || '-'}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: 13, marginBottom: 8 }}>
                    Mayor: {MONEY.format(Number(p.valor_por_mayor ?? 0))} · Final: {MONEY.format(finalPrice)} · Stock: {p.stock_actual} (mín. {p.stock_minimo})
                  </div>
                  <button
                    type="button"
                    disabled={p.stock_actual <= 0}
                    onClick={() => agregarAlCarrito(p)}
                    style={{ width: '100%' }}
                  >
                    + Carrito
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'ventas' && (
        <section className="pos-layout">
          <div>
            <div className="pos-search-bar">
              <h3 style={{ margin: 0 }}>Catálogo</h3>
              <input
                placeholder="Buscar en POS por SKU o nombre..."
                value={buscarPos}
                onChange={(e) => setBuscarPos(e.target.value)}
                style={{ flex: 1 }}
              />
              {buscarPos && (
                <button type="button" onClick={() => setBuscarPos('')}>
                  Limpiar
                </button>
              )}
            </div>

            {productosPos.length === 0 ? (
              <p style={{ color: '#666' }}>No hay productos que coincidan con "{buscarPos}".</p>
            ) : (
              <div className="pos-catalog-grid">
                {productosPos.map((p) => {
                  const imgSrc = resolveImageUrl(p.imagen_url);
                  return (
                    <div key={p.id} style={{ border: '1px solid #ccc', padding: 8, borderRadius: 6 }}>
                      {imgSrc && (
                        <img
                          src={imgSrc}
                          alt={p.nombre}
                          style={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 4, marginBottom: 6 }}
                        />
                      )}
                      <strong>{p.nombre}</strong>
                      <div style={{ fontSize: 12, color: '#555' }}>SKU: {p.sku || '-'}</div>
                      <div style={{ fontSize: 13 }}>Final: {MONEY.format(Number(p.valor_final ?? p.precio_unitario ?? 0))}</div>
                      <div style={{ fontSize: 12, color: '#666', marginBottom: 6 }}>
                        Mayor: {MONEY.format(Number(p.valor_por_mayor ?? 0))} · Stock: {p.stock_actual}
                      </div>
                      <button
                        type="button"
                        disabled={p.stock_actual <= 0}
                        onClick={() => agregarAlCarrito(p)}
                        style={{ width: '100%' }}
                      >
                        {p.stock_actual > 0 ? 'Agregar' : 'Agotado'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <form onSubmit={handleCreateVenta} style={{ border: '1px solid #ccc', padding: 12, borderRadius: 6 }}>
            <h3>Carrito de venta</h3>
            {carrito.length === 0 ? (
              <p>No hay productos en el carrito.</p>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 12px' }}>
                {carrito.map(({ producto, cantidad }) => (
                  <li
                    key={producto.id}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}
                  >
                    <div>
                      <div><strong>{producto.nombre}</strong></div>
                      <small>{MONEY.format(Number(producto.valor_final ?? producto.precio_unitario ?? 0))} c/u</small>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <button type="button" onClick={() => cambiarCantidad(producto.id, -1)}>-</button>
                      <span>{cantidad}</span>
                      <button type="button" onClick={() => cambiarCantidad(producto.id, 1)}>+</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div style={{ marginBottom: 10 }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Método de pago</label>
              <select
                value={ventaForm.metodo_pago}
                onChange={(e) => setVentaForm({ ...ventaForm, metodo_pago: e.target.value })}
                style={{ width: '100%', padding: 6 }}
              >
                <option value="efectivo">efectivo</option>
                <option value="nequi">nequi</option>
                <option value="tarjeta">tarjeta</option>
              </select>
            </div>

            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', marginBottom: 4 }}>Referencia (opcional)</label>
              <input
                placeholder="Comprobante / voucher"
                value={ventaForm.referencia}
                onChange={(e) => setVentaForm({ ...ventaForm, referencia: e.target.value })}
                style={{ width: '100%', padding: 6 }}
              />
            </div>

            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>
              Total: {MONEY.format(totalCarrito)}
            </div>

            <button type="submit" disabled={submittingVenta || carrito.length === 0} style={{ width: '100%', padding: 8 }}>
              {submittingVenta ? 'Registrando...' : 'Confirmar venta'}
            </button>
          </form>
        </section>
      )}

      {tab === 'historial' && (
        <section>
          <div className="form-row-responsive" style={{ alignItems: 'center' }}>
            <select
              value={filtroMetodo}
              onChange={(e) => {
                const val = e.target.value;
                setFiltroMetodo(val);
                loadVentas(val);
              }}
            >
              <option value="">Todos los métodos</option>
              <option value="efectivo">efectivo</option>
              <option value="nequi">nequi</option>
              <option value="tarjeta">tarjeta</option>
            </select>

            <select
              value={filtroPeriodo}
              onChange={(e) => setFiltroPeriodo(e.target.value)}
            >
              <option value="todos">Todo el historial</option>
              <option value="hoy">Hoy (día actual)</option>
              <option value="semana">Esta semana (Lun–Dom)</option>
              <option value="fecha">Día específico...</option>
            </select>

            {filtroPeriodo === 'fecha' && (
              <input
                type="date"
                value={fechaFiltro}
                onChange={(e) => setFechaFiltro(e.target.value)}
              />
            )}

            {(filtroPeriodo !== 'todos' || fechaFiltro) && (
              <button
                type="button"
                onClick={() => {
                  setFiltroPeriodo('todos');
                  setFechaFiltro('');
                }}
              >
                Limpiar fecha
              </button>
            )}

            <button
              type="button"
              onClick={handleDescargarCsv}
              disabled={ventasFiltradas.length === 0}
            >
              Descargar CSV (Excel)
            </button>

            <button
              type="button"
              onClick={handleImprimirReporte}
              disabled={ventasFiltradas.length === 0}
            >
              Imprimir / PDF
            </button>

            <span style={{ marginLeft: 'auto', fontWeight: 600 }}>
              {ventasFiltradas.length} ventas · Total: {MONEY.format(totalVentasFiltradas)}
            </span>
          </div>

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Fecha</th>
                  <th>Método</th>
                  <th>Referencia</th>
                  <th>Detalle</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {ventasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', color: '#666' }}>
                      No hay ventas para el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  ventasFiltradas.map((v) => {
                    const fecha = getFechaVenta(v);
                    return (
                      <tr key={v.id}>
                        <td>{v.codigo || `#${v.id}`}</td>
                        <td>{fecha ? fecha.toLocaleString('es-CO') : '-'}</td>
                        <td>{v.metodo_pago}</td>
                        <td>{v.referencia || '-'}</td>
                        <td>
                          {(v.detalles || [])
                            .map((d) => `${d.producto?.nombre || `Prod #${d.producto_id}`} x${d.cantidad}`)
                            .join(', ') || '-'}
                        </td>
                        <td>{MONEY.format(Number(v.total ?? 0))}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'movimientos' && (
        <section>
          <form onSubmit={handleCreateMovimiento} className="form-row-responsive">
            <select
              value={movForm.producto_id}
              onChange={(e) => setMovForm({ ...movForm, producto_id: e.target.value })}
              required
            >
              <option value="">Producto...</option>
              {productos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} - {p.nombre} (Stock: {p.stock_actual})
                </option>
              ))}
            </select>
            <select
              value={movForm.tipo}
              onChange={(e) => setMovForm({ ...movForm, tipo: e.target.value })}
            >
              <option value="entrada">Entrada</option>
              <option value="salida">Salida</option>
              <option value="ajuste">Ajuste</option>
            </select>
            <input
              type="number"
              min="1"
              value={movForm.cantidad}
              onChange={(e) => setMovForm({ ...movForm, cantidad: e.target.value })}
              required
            />
            <input
              placeholder="Referencia"
              value={movForm.referencia}
              onChange={(e) => setMovForm({ ...movForm, referencia: e.target.value })}
            />
            <input
              placeholder="Motivo"
              value={movForm.motivo}
              onChange={(e) => setMovForm({ ...movForm, motivo: e.target.value })}
            />
            <button type="submit">Registrar movimiento</button>
          </form>

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Producto</th>
                  <th>Tipo</th>
                  <th>Cantidad</th>
                  <th>Referencia</th>
                  <th>Motivo</th>
                </tr>
              </thead>
              <tbody>
                {movimientos.map((m) => (
                  <tr key={m.id}>
                    <td>{m.fecha_movimiento ? new Date(m.fecha_movimiento).toLocaleString('es-CO') : '-'}</td>
                    <td>{m.producto?.nombre || '-'}</td>
                    <td>{m.tipo}</td>
                    <td>{m.cantidad}</td>
                    <td>{m.referencia || '-'}</td>
                    <td>{m.motivo || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
