import { useEffect, useState } from 'react';
import { obtenerVentasAgenciaService } from '../../services/comprasService';
import { obtenerReportesAdminService } from '../../services/adminReportsService';
import { getUser } from '../../services/storage';

export default function VentasAgencia() {
  const [ventas, setVentas] = useState([]);
  const [reportes, setReportes] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const user = getUser();

  useEffect(() => {
    const cargar = async () => {
      setCargando(true);
      setError('');
      try {
        if (user?.rol === 'admin') {
          setReportes(await obtenerReportesAdminService());
        } else {
          const data = await obtenerVentasAgenciaService();
          setVentas(data.compras ?? []);
        }
      } catch (requestError) {
        setError(requestError.message);
      } finally {
        setCargando(false);
      }
    };
    void cargar();
  }, [user?.rol]);

  if (user?.rol === 'admin') {
    const tops = [
      {
        titulo: 'Usuarios con más compras',
        filas: reportes?.usuariosMasCompras ?? [],
        etiqueta: (fila) => `${fila.usuario} (${fila.email})`,
        valor: (fila) => `${Number(fila.totalCompras)} compras`
      },
      {
        titulo: 'Destinos mejor rankeados',
        filas: reportes?.destinosMejorRankeados ?? [],
        etiqueta: (fila) => fila.destino,
        valor: (fila) => `${Number(fila.puntajePromedio).toFixed(1)}/10 · ${fila.totalResenas} reseñas`
      },
      {
        titulo: 'Agencias con más ventas',
        filas: reportes?.agenciasMasVentas ?? [],
        etiqueta: (fila) => fila.agencia,
        valor: (fila) => `${Number(fila.totalVentas)} ventas`
      },
      {
        titulo: 'Destinos más vendidos',
        filas: reportes?.destinosMasVendidos ?? [],
        etiqueta: (fila) => fila.destino,
        valor: (fila) => `${Number(fila.totalVentas)} ventas`
      }
    ];

    return (
      <main className="sales-page admin-reports-page">
        <p className="eyebrow">Utilización del sistema</p>
        <h1>Reportes de ventas</h1>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {cargando ? (
          <p className="catalog-status" role="status">Cargando reportes...</p>
        ) : reportes && (
          <>
            <section className="report-summary" aria-label="Resumen del sistema">
              <article><span>Usuarios</span><strong>{reportes.resumen.usuarios}</strong></article>
              <article><span>Compras activas</span><strong>{reportes.resumen.comprasActivas}</strong></article>
              <article><span>Paquetes</span><strong>{reportes.resumen.paquetes}</strong></article>
              <article><span>Favoritos</span><strong>{reportes.resumen.favoritos}</strong></article>
            </section>
            <section className="report-top-grid" aria-label="Principales indicadores">
              {tops.map((top) => (
                <article className="report-top-card" key={top.titulo}>
                  <h2>{top.titulo} <span>Top 5</span></h2>
                  {top.filas.length === 0 ? (
                    <p className="report-empty">Todavía no hay datos para mostrar.</p>
                  ) : (
                    <ol>
                      {top.filas.map((fila, index) => (
                        <li key={`${top.titulo}-${fila.destino ?? fila.agencia_id ?? fila.user_id}`}>
                          <span className="report-rank">{index + 1}</span>
                          <span className="report-label">{top.etiqueta(fila)}</span>
                          <strong>{top.valor(fila)}</strong>
                        </li>
                      ))}
                    </ol>
                  )}
                </article>
              ))}
            </section>
            <p className="report-footnote">Los reportes se calculan con compras activas y reseñas guardadas en el sistema.</p>
          </>
        )}
      </main>
    );
  }

  return (
    <main className="sales-page">
      <h1>Historial de ventas</h1>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {cargando ? <p role="status">Cargando ventas...</p> : ventas.length === 0 ? <p>No hay ventas registradas.</p> : (
        <div className="sales-table-wrap">
          <table className="sales-table">
            <thead>
              <tr>
                <th>Compra</th><th>Cliente</th><th>Pasajero</th><th>Paquete</th>
                <th>Hotel</th><th>Vuelos</th><th>Precio</th><th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {ventas.map((venta) => (
                <tr key={venta.compra_id}>
                  <td>#{venta.compra_id}</td>
                  <td>Usuario #{venta.user_id}</td>
                  <td>{venta.nombre_pasajero}</td>
                  <td>#{venta.paquete_id}</td>
                  <td>#{venta.hotel_id}</td>
                  <td>#{venta.vuelo_ida_id} / #{venta.vuelo_vuelta_id}</td>
                  <td>${Number(venta.precio_pagado).toLocaleString('es-AR')}</td>
                  <td>{venta.estado ?? 'activa'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
