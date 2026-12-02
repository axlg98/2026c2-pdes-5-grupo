import { avg, count, desc, eq, isNotNull } from 'drizzle-orm';
import { agencia, compra, favorito, paquete, usuarios } from '../db/schema.js';

export const createAdminReportController = (database) => ({
  obtenerReportes: async (_req, res) => {
    try {
      const [
        usuariosTotal,
        comprasTotal,
        paquetesTotal,
        favoritosTotal,
        usuariosMasCompras,
        destinosMejorRankeados,
        agenciasMasVentas,
        destinosMasVendidos
      ] = await Promise.all([
        database.select({ total: count() }).from(usuarios),
        database.select({ total: count() }).from(compra).where(eq(compra.estado, 'activa')),
        database.select({ total: count() }).from(paquete),
        database.select({ total: count() }).from(favorito),
        database.select({
          user_id: usuarios.id,
          usuario: usuarios.nombre,
          email: usuarios.email,
          totalCompras: count(compra.compra_id)
        })
          .from(compra)
          .innerJoin(usuarios, eq(compra.user_id, usuarios.id))
          .where(eq(compra.estado, 'activa'))
          .groupBy(usuarios.id, usuarios.nombre, usuarios.email)
          .orderBy(desc(count(compra.compra_id)))
          .limit(5),
        database.select({
          destino: paquete.destino,
          puntajePromedio: avg(favorito.puntaje),
          totalResenas: count(favorito.favorito_id)
        })
          .from(favorito)
          .innerJoin(paquete, eq(favorito.paquete_id, paquete.paquete_id))
          .where(isNotNull(favorito.puntaje))
          .groupBy(paquete.destino)
          .orderBy(desc(avg(favorito.puntaje)))
          .limit(5),
        database.select({
          agencia_id: agencia.agencia_id,
          agencia: agencia.nombre,
          totalVentas: count(compra.compra_id)
        })
          .from(compra)
          .innerJoin(agencia, eq(compra.agencia_id, agencia.agencia_id))
          .where(eq(compra.estado, 'activa'))
          .groupBy(agencia.agencia_id, agencia.nombre)
          .orderBy(desc(count(compra.compra_id)))
          .limit(5),
        database.select({
          destino: paquete.destino,
          totalVentas: count(compra.compra_id)
        })
          .from(compra)
          .innerJoin(paquete, eq(compra.paquete_id, paquete.paquete_id))
          .where(eq(compra.estado, 'activa'))
          .groupBy(paquete.destino)
          .orderBy(desc(count(compra.compra_id)))
          .limit(5)
      ]);

      return res.status(200).json({
        resumen: {
          usuarios: Number(usuariosTotal[0]?.total ?? 0),
          comprasActivas: Number(comprasTotal[0]?.total ?? 0),
          paquetes: Number(paquetesTotal[0]?.total ?? 0),
          favoritos: Number(favoritosTotal[0]?.total ?? 0)
        },
        usuariosMasCompras,
        destinosMejorRankeados,
        agenciasMasVentas,
        destinosMasVendidos
      });
    } catch (error) {
      console.error('Error loading admin utilization reports:', error);
      return res.status(500).json({ error: 'No se pudieron consultar los reportes.' });
    }
  }
});
