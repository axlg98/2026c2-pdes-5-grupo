import { useEffect, useState } from 'react';
import { obtenerResenasAdminService } from '../../services/adminReportsService';

export default function ResenasAdmin() {
  const [resenas, setResenas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const cargar = async () => {
      try {
        const data = await obtenerResenasAdminService();
        setResenas(data.resenas ?? []);
      } catch (requestError) {
        setError(requestError.message);
      } finally {
        setCargando(false);
      }
    };
    void cargar();
  }, []);

  return (
    <main className="review-admin-page">
      <p className="eyebrow">Opiniones de la comunidad</p>
      <h1>Puntajes y observaciones</h1>
      <p className="review-admin-intro">Reseñas y calificaciones que dejaron los usuarios en sus paquetes favoritos.</p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {cargando ? (
        <p className="catalog-status" role="status">Cargando reseñas...</p>
      ) : resenas.length === 0 ? (
        <p className="agency-packages-empty">Todavía no hay puntajes ni observaciones.</p>
      ) : (
        <section className="review-admin-grid" aria-label="Reseñas de usuarios">
          {resenas.map((resena) => (
            <article className="review-admin-card" key={resena.favorito_id}>
              <div className="review-admin-card-heading">
                <div>
                  <h2>{resena.paquete}</h2>
                  <p>{resena.destino}</p>
                </div>
                {resena.puntaje != null && (
                  <span className="review-admin-score" aria-label={`Puntaje ${resena.puntaje} de 10`}>
                    ★ {resena.puntaje}/10
                  </span>
                )}
              </div>
              <p className="review-admin-user">{resena.usuario} · {resena.email}</p>
              <blockquote>{resena.comentario || 'Sin observación escrita.'}</blockquote>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
