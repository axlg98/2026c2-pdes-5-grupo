import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { obtenerPaquetesService } from '../../services/paquetesService';
import { guardarFavoritosService } from '../../services/favoritosService';
import { comprarPaqueteService } from '../../services/comprasService';
import { getUser } from '../../services/storage';

const filtrosIniciales = {
  palabraClave: '',
  destino: '',
  origen: '',
  precioMin: '',
  precioMax: ''
};

export default function CatalogoPaquetes() {
  const [paquetes, setPaquetes] = useState([]);
  const [filtros, setFiltros] = useState(filtrosIniciales);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [notificacion, setNotificacion] = useState(null);
  const [paqueteCompra, setPaqueteCompra] = useState(null);
  const [nombrePasajero, setNombrePasajero] = useState('');
  const [comprando, setComprando] = useState(false);
  const user = getUser();

  const cargar = useCallback(async (values = filtrosIniciales) => {
    setCargando(true);
    setError('');
    try {
      const data = await obtenerPaquetesService(values);
      setPaquetes(data.paquetes ?? []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void cargar(filtrosIniciales);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [cargar]);

  const handleChange = (event) => {
    setFiltros((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const buscar = (event) => {
    event.preventDefault();
    void cargar(filtros);
  };

  const guardarFavorito = async (paquete) => {
    if (!user) {
      setError('Iniciá sesión para guardar paquetes como favoritos.');
      return;
    }
    setError('');
    setNotificacion(null);
    try {
      await guardarFavoritosService({ paquete_id: paquete.paquete_id });
      setNotificacion({
        titulo: '¡Paquete guardado!',
        detalle: `${paquete.nombre} ya está en tu lista de favoritos.`
      });
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const comprar = async (event) => {
    event.preventDefault();
    setComprando(true);
    setError('');
    setNotificacion(null);
    try {
      await comprarPaqueteService(paqueteCompra.paquete_id, nombrePasajero);
      setNotificacion({
        titulo: '¡Paquete comprado con éxito!',
        detalle: `Tu viaje a ${paqueteCompra.destino} ya está confirmado.`
      });
      setPaqueteCompra(null);
      setNombrePasajero('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setComprando(false);
    }
  };

  return (
    <main className="catalog-page">
      <section className="catalog-heading">
        <p className="eyebrow">Compra tu Viaje</p>
        <h1>Encontrá tu próxima aventura</h1>
        <p>Paquetes reales con hotel y vuelos de ida y vuelta publicados por nuestras agencias.</p>
      </section>

      <form className="package-search" onSubmit={buscar}>
        <label>
          Palabra clave
          <input name="palabraClave" value={filtros.palabraClave} onChange={handleChange} placeholder="Bariloche, playa..." />
        </label>
        <label>
          Origen
          <input name="origen" value={filtros.origen} onChange={handleChange} placeholder="Buenos Aires" />
        </label>
        <label>
          Destino
          <input name="destino" value={filtros.destino} onChange={handleChange} placeholder="Mendoza" />
        </label>
        <label>
          Precio mínimo
          <input name="precioMin" type="number" min="0" value={filtros.precioMin} onChange={handleChange} />
        </label>
        <label>
          Precio máximo
          <input name="precioMax" type="number" min="0" value={filtros.precioMax} onChange={handleChange} />
        </label>
        <button type="submit" className="primary-button">Buscar</button>
      </form>

      {error && <p className="inline-error" role="alert">{error}</p>}
      {notificacion && (
        <div className="action-notice" role="status">
          <span className="action-notice-icon" aria-hidden="true">✓</span>
          <div className="action-notice-copy">
            <strong>{notificacion.titulo}</strong>
            <p>{notificacion.detalle}</p>
          </div>
          <button
            type="button"
            className="action-notice-close"
            aria-label="Cerrar aviso"
            onClick={() => setNotificacion(null)}
          >
            ×
          </button>
        </div>
      )}

      {cargando ? (
        <p className="catalog-status">Cargando paquetes...</p>
      ) : paquetes.length === 0 ? (
        <p className="catalog-status">No se encontraron paquetes.</p>
      ) : (
        <section className="package-grid" aria-label="Paquetes disponibles">
          {paquetes.map((paquete) => (
            <article className="package-card" key={paquete.paquete_id}>
              {paquete.hotelFoto && (
                <img src={paquete.hotelFoto} alt={paquete.hotel} className="package-image" />
              )}
              <div className="package-card-body">
                <p className="package-agency">{paquete.agencia}</p>
                <h2>{paquete.nombre}</h2>
                <p>{paquete.descripcion}</p>
                <dl>
                  <div><dt>Ruta</dt><dd>{paquete.origen} → {paquete.destino}</dd></div>
                  <div><dt>Hotel</dt><dd>{paquete.hotel}</dd></div>
                  <div><dt>Salida</dt><dd>{paquete.fecha_ida}</dd></div>
                  <div><dt>Regreso</dt><dd>{paquete.fecha_vuelta}</dd></div>
                  <div><dt>Vuelos</dt><dd>#{paquete.vuelo_ida_id} / #{paquete.vuelo_vuelta_id}</dd></div>
                </dl>
                <div className="package-card-footer">
                  <strong>${Number(paquete.precio).toLocaleString('es-AR')}</strong>
                  {user?.rol === 'comprador' || user?.rol === 'admin' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => guardarFavorito(paquete)}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setNotificacion(null);
                          setPaqueteCompra(paquete);
                        }}
                      >
                        Comprar
                      </button>
                    </>
                  ) : (
                    <Link to="/login">Iniciar sesión</Link>
                  )}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {paqueteCompra && (
        <div className="modal-backdrop" role="presentation">
          <section className="purchase-modal" role="dialog" aria-modal="true" aria-labelledby="purchase-title">
            <h2 id="purchase-title">Confirmar compra</h2>
            <p><strong>{paqueteCompra.nombre}</strong></p>
            <p>{paqueteCompra.origen} → {paqueteCompra.destino}</p>
            <p>Hotel: {paqueteCompra.hotel}</p>
            <p>Salida: {paqueteCompra.fecha_ida}</p>
            <p>Regreso: {paqueteCompra.fecha_vuelta}</p>
            <p className="purchase-price">${Number(paqueteCompra.precio).toLocaleString('es-AR')}</p>
            <form onSubmit={comprar}>
              <label>
                Nombre del pasajero
                <input
                  value={nombrePasajero}
                  onChange={(event) => setNombrePasajero(event.target.value)}
                  required
                  minLength="3"
                  autoFocus
                />
              </label>
              <div className="modal-actions">
                <button type="button" onClick={() => setPaqueteCompra(null)} disabled={comprando}>Cancelar</button>
                <button type="submit" className="primary-button" disabled={comprando}>
                  {comprando ? 'Procesando...' : 'Confirmar compra'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
