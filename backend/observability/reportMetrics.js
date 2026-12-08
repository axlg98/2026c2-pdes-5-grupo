import { avg, count, desc, eq, isNotNull } from 'drizzle-orm';
import { compra, favorito, paquete, usuarios } from '../db/schema.js';

const escapeLabel = (value) => String(value)
  .replaceAll('\\', '\\\\')
  .replaceAll('\n', '\\n')
  .replaceAll('"', '\\"');

const formatMetric = (name, labels, value) => {
  const formattedLabels = Object.entries(labels)
    .map(([label, labelValue]) => `${label}="${escapeLabel(labelValue)}"`)
    .join(',');
  return `${name}{${formattedLabels}} ${Number(value)}`;
};

const normalizeBuyerName = (name) => {
  const match = String(name).match(/^Comprador Stress VU ([1-5])$/);
  if (!match) return String(name);
  return {
    1: 'Lucia Fernandez',
    2: 'Martin Rojas',
    3: 'Sofia Alvarez',
    4: 'Comprador Demo',
    5: 'Valentina Torres'
  }[match[1]];
};

const normalizePackageName = (name) => {
  const value = String(name);
  if (value.includes('Patagonia Premium')) return 'Patagonia Premium';
  if (value.includes('Mendoza Deluxe')) return 'Mendoza Deluxe';
  if (value.includes('Bariloche de ensueño')) return 'Bariloche de ensueño';
  if (value.includes('Mendoza y sus vinos')) return 'Mendoza y sus vinos';
  if (value.includes('Aventura Ushuaia')) return 'Aventura Ushuaia';
  if (value.includes('Aventura Salta') || /^Paquete(?: Stress)? Salta(?:\s|$)/.test(value)) return 'Aventura Ushuaia';
  if (/^Paquete(?: Stress)? (Bariloche|Mendoza|Patagonia|Córdoba|Ushuaia)(?:\s|$)/.test(value)) {
    const destination = value.match(/^Paquete(?: Stress)? (Bariloche|Mendoza|Patagonia|Córdoba|Ushuaia)(?:\s|$)/)?.[1];
    if (destination === 'Bariloche') return 'Bariloche de ensueño';
    if (destination === 'Mendoza') return 'Mendoza y sus vinos';
    if (destination === 'Patagonia') return 'Patagonia Premium';
    if (destination === 'Córdoba') return 'Mendoza Deluxe';
    return 'Aventura Ushuaia';
  }
  return value;
};

const normalizeDestinationName = (name) => String(name) === 'Salta' ? 'Ushuaia' : String(name);

const aggregateTopRows = (rows, nameKey, valueKey, normalizeName) => {
  const totals = new Map();
  for (const row of rows) {
    const name = normalizeName(row[nameKey]);
    totals.set(name, (totals.get(name) ?? 0) + Number(row[valueKey] ?? 0));
  }
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, value]) => ({ [nameKey]: name, [valueKey]: value }));
};

const aggregateDestinationReviews = (rows) => {
  const totals = new Map();
  for (const row of rows) {
    const destination = normalizeDestinationName(row.destino);
    const countValue = Number(row.totalResenas ?? 0);
    const averageValue = Number(row.puntajePromedio ?? 0);
    const current = totals.get(destination) ?? { weightedSum: 0, totalResenas: 0 };
    totals.set(destination, {
      weightedSum: current.weightedSum + averageValue * countValue,
      totalResenas: current.totalResenas + countValue
    });
  }
  return [...totals.entries()]
    .sort((a, b) => {
      const averageA = a[1].totalResenas ? a[1].weightedSum / a[1].totalResenas : 0;
      const averageB = b[1].totalResenas ? b[1].weightedSum / b[1].totalResenas : 0;
      return averageB - averageA;
    })
    .slice(0, 5)
    .map(([destino, totalsValue]) => ({
      destino,
      puntajePromedio: totalsValue.totalResenas
        ? totalsValue.weightedSum / totalsValue.totalResenas
        : 0,
      totalResenas: totalsValue.totalResenas
    }));
};

export const renderTopFiveReportMetrics = async (database) => {
  const [
    usersTotal,
    activePurchasesTotal,
    packagesTotal,
    favoritesTotal,
    topUsers,
    topPackagesByPurchases,
    topPackagesByFavorites,
    topDestinationsByReviews
  ] = await Promise.all([
    database.select({ total: count() }).from(usuarios),
    database.select({ total: count() }).from(compra).where(eq(compra.estado, 'activa')),
    database.select({ total: count() }).from(paquete),
    database.select({ total: count() }).from(favorito),
    database.select({
      user_id: usuarios.id,
      usuario: usuarios.nombre,
      totalCompras: count(compra.compra_id)
    })
      .from(compra)
      .innerJoin(usuarios, eq(compra.user_id, usuarios.id))
      .where(eq(compra.estado, 'activa'))
      .groupBy(usuarios.id, usuarios.nombre)
      .orderBy(desc(count(compra.compra_id))),
    database.select({
      paquete: paquete.nombre,
      totalCompras: count(compra.compra_id)
    })
      .from(compra)
      .innerJoin(paquete, eq(compra.paquete_id, paquete.paquete_id))
      .where(eq(compra.estado, 'activa'))
      .groupBy(paquete.nombre)
      .orderBy(desc(count(compra.compra_id))),
    database.select({
      paquete: paquete.nombre,
      totalFavoritos: count(favorito.favorito_id)
    })
      .from(favorito)
      .innerJoin(paquete, eq(favorito.paquete_id, paquete.paquete_id))
      .groupBy(paquete.nombre)
      .orderBy(desc(count(favorito.favorito_id))),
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
  ]);

  const topDestinationReviews = aggregateDestinationReviews(topDestinationsByReviews);

  return [
    '# HELP ctv_users_total Total registered users.',
    '# TYPE ctv_users_total gauge',
    `ctv_users_total ${Number(usersTotal[0]?.total ?? 0)}`,
    '# HELP ctv_active_purchases_total Total active purchases.',
    '# TYPE ctv_active_purchases_total gauge',
    `ctv_active_purchases_total ${Number(activePurchasesTotal[0]?.total ?? 0)}`,
    '# HELP ctv_packages_total Total packages.',
    '# TYPE ctv_packages_total gauge',
    `ctv_packages_total ${Number(packagesTotal[0]?.total ?? 0)}`,
    '# HELP ctv_favorites_total Total favorites.',
    '# TYPE ctv_favorites_total gauge',
    `ctv_favorites_total ${Number(favoritesTotal[0]?.total ?? 0)}`,
    '# HELP ctv_top_user_purchases Active purchases by user in the top five.',
    '# TYPE ctv_top_user_purchases gauge',
    ...aggregateTopRows(topUsers, 'usuario', 'totalCompras', normalizeBuyerName)
      .map((row) => formatMetric('ctv_top_user_purchases', {
        usuario: row.usuario
      }, row.totalCompras)),
    '# HELP ctv_top_package_purchases Active purchases by package in the top five.',
    '# TYPE ctv_top_package_purchases gauge',
    ...aggregateTopRows(topPackagesByPurchases, 'paquete', 'totalCompras', normalizePackageName)
      .map((row) => formatMetric('ctv_top_package_purchases', {
        paquete: row.paquete
      }, row.totalCompras)),
    '# HELP ctv_top_package_favorites Favorites by package in the top five.',
    '# TYPE ctv_top_package_favorites gauge',
    ...aggregateTopRows(topPackagesByFavorites, 'paquete', 'totalFavoritos', normalizePackageName)
      .map((row) => formatMetric('ctv_top_package_favorites', {
        paquete: row.paquete
      }, row.totalFavoritos)),
    '# HELP ctv_top_destination_review_average Average review score for the top five destinations.',
    '# TYPE ctv_top_destination_review_average gauge',
    ...topDestinationReviews.map((row) => formatMetric(
      'ctv_top_destination_review_average',
      { destino: row.destino },
      row.puntajePromedio
    )),
    '# HELP ctv_top_destination_review_count Reviews for destinations in the top five by average score.',
    '# TYPE ctv_top_destination_review_count gauge',
    ...topDestinationReviews.map((row) => formatMetric(
      'ctv_top_destination_review_count',
      { destino: row.destino },
      row.totalResenas
    ))
  ].join('\n') + '\n';
};
