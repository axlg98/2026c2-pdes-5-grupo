import { Given, When, Then, Before } from '@cucumber/cucumber';
import assert from 'node:assert';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { agencia, hoteles } from '../../../db/schema.js';

process.env.JWT_SECRET ||= 'secreto-de-test';

const createDatabase = () => ({
  select() {
    return {
      from(table) {
        const query = {
          innerJoin() {
            return query;
          },
          where: async () => table === agencia
            ? [{ agencia_id: 1, user_id: 1 }]
            : table === hoteles
              ? [{ id: 1, nombre: 'Hotel Cucumber', destino: 'Bariloche' }]
              : [{
                paquete_id: 1,
                agencia_id: 1,
                nombre: 'Paquete Cucumber',
                descripcion: 'Paquete de prueba',
                origen: 'Buenos Aires',
                destino: 'Bariloche',
                precio: '10500',
                hotel_id: 1,
                hotel: 'Hotel Cucumber',
                hotelFoto: 'https://example.com/hotel.jpg',
                vuelo_ida_id: 10,
                vuelo_vuelta_id: 11,
                fecha_ida: '2027-01-15',
                fecha_vuelta: '2027-01-22'
              }]
        };
        return query;
      }
    };
  },
  insert() {
    return {
      values(values) {
        return {
          returning: () => Promise.resolve([{ id: 2, ...values }])
        };
      }
    };
  }
});

let app;
const flightApiClient = {
  getFlight: async (id) => id === 10 ? {
    id: 10,
    origen: 'Buenos Aires',
    destino: 'Bariloche',
    fecha: '2027-01-15',
    disponibilidad: 100
  } : {
    id: 11,
    origen: 'Bariloche',
    destino: 'Buenos Aires',
    fecha: '2027-01-22',
    disponibilidad: 100
  }
};

Before(function () {
  app = createApp({
    database: createDatabase(),
    healthCheck: async () => {},
    flightApiClient
  });
  this.response = null;
  this.token = jwt.sign({ id: 1, rol: 'agencia' }, process.env.JWT_SECRET);
});

Given('Que la API de agencias está disponible', async function () {
  const res = await request(app).get('/health');
  assert.strictEqual(res.status, 200);
});

When('Consulto los paquetes', async function () {
  this.response = await request(app)
    .get('/api/agencia/paquetes')
    .set('Authorization', `Bearer ${this.token}`);
});

When('Creo un paquete llamado {string} con destino {string}', async function (nombre, destino) {
  this.response = await request(app)
    .post('/api/agencia/paquetes')
    .set('Authorization', `Bearer ${this.token}`)
    .send({
      nombre, destino,
      origen: 'Buenos Aires',
      descripcion: 'Paquete de prueba',
      precio: 10500,
      hotel_id: 1,
      vuelo_ida_id: 10,
      vuelo_vuelta_id: 11,
      fecha_ida: '2027-01-15',
      fecha_vuelta: '2027-01-22'
    });
});

Then('la respuesta contiene el paquete {string}', function (nombre) {
  const nombres = this.response.body.paquetes.map(p => p.nombre);
  assert.ok(nombres.includes(nombre), `No se encontró "${nombre}" entre: ${JSON.stringify(nombres)}`);
});

Then('el paquete creado se llama {string}', function (nombre) {
  assert.strictEqual(this.response.body.paquete.nombre, nombre);
});