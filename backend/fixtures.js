export const fixtureUsers = [
  { nombre: 'Comprador Demo', email: 'comprador@ctv.com', passwordEnv: 'DEMO_BUYER_PASSWORD', rol: 'comprador' },
  { nombre: 'Lucia Fernandez', email: 'lucia@comprador.com', passwordEnv: 'DEMO_LUCIA_PASSWORD', rol: 'comprador' },
  { nombre: 'Martin Rojas', email: 'martin@comprador.com', passwordEnv: 'DEMO_MARTIN_PASSWORD', rol: 'comprador' },
  { nombre: 'Sofia Alvarez', email: 'sofia@comprador.com', passwordEnv: 'DEMO_SOFIA_PASSWORD', rol: 'comprador' },
  { nombre: 'Agencia Andes', email: 'agencia@ctv.com', passwordEnv: 'DEMO_AGENCIA_PASSWORD', rol: 'agencia' },
  { nombre: 'Viajes Patagonia', email: 'patagonia@agencia.com', passwordEnv: 'DEMO_PATAGONIA_PASSWORD', rol: 'agencia' },
  { nombre: 'Sol & Mar', email: 'solymar@agencia.com', passwordEnv: 'DEMO_SOLYMAR_PASSWORD', rol: 'agencia' }
];

export const getFixtureUsers = (environment = process.env) => fixtureUsers.map((user) => {
  const { passwordEnv, ...fixture } = user;
  const password = environment[passwordEnv];
  if (!password) {
    throw new Error(`Falta configurar ${passwordEnv} para el usuario demo ${user.email}.`);
  }
  return { ...fixture, password };
});

export const fixtureHotels = [
  { nombre: 'Hotel Catedral', destino: 'Bariloche', foto: 'https://images.unsplash.com/photo-1566073771259-6a8506099945' },
  { nombre: 'Hotel Mendoza Plaza', destino: 'Mendoza', foto: 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=800&q=80' },
  { nombre: 'Hotel Puerto Madero', destino: 'Buenos Aires', foto: 'https://images.unsplash.com/photo-1564501049412-61c2a3083791' }
];
