

## Paso a paso en Windows / PowerShell

Desde la raíz del repositorio:

1. Levantá la aplicación:

   ```powershell
   docker compose up --build -d
   ```
2. ir cambiando /scripts/smoke.js a load.js luego stress.js
   ```
   docker run --rm -v "$($PWD.Path)\load-tests:/scripts" -w /scripts grafana/k6 run `
  --env POST_STRESS_ISOLATED=true `
  --env BACKEND_URL=http://host.docker.internal:3000 `
  --env FLIGHT_API_URL=http://host.docker.internal:3001 `
  --env FRONTEND_URL=http://host.docker.internal:5173 `
  /scripts/stress.js


   ```
   `smoke.js` solo consulta datos existentes; no crea compras, favoritos ni
   reseñas, así que no poblará los paneles Top 5 de Grafana. Para generar datos
   de esos reportes, usá el escenario POST descrito abajo únicamente en una base
   de prueba descartable.

3. Cuando termines, detené los servicios sin borrar los datos persistidos:

   ```powershell
   docker compose down
   ```

No uses `docker compose down -v` salvo que quieras eliminar deliberadamente las
bases locales y todos sus datos.

### Ejecutar k6 con Docker, sin instalarlo

Con los servicios de Compose levantados, podés usar la imagen oficial de k6.
Este comando obtiene el nombre real de la red de Compose y ejecuta el smoke test:

```powershell
docker run --rm -v "$($PWD.Path)\load-tests:/scripts" -w /scripts grafana/k6 run --env BACKEND_URL=http://host.docker.internal:3000 --env FLIGHT_API_URL=http://host.docker.internal:3001 --env FRONTEND_URL=http://host.docker.internal:5173 /scripts/smoke.js
```

Para correr otro escenario con este método, reemplazá `/scripts/smoke.js` por
`/scripts/load.js` o `/scripts/stress.js`.

## Escenarios y resultados esperados

| Comando | Qué ejecuta | Resultado esperado |
|---|---|---|
| `npm run k6:smoke` | Un recorrido completo con un usuario virtual y una iteración. | Todos los checks pasan (`checks` cerca de 100 %), sin solicitudes fallidas y con HTTP 200 en salud, frontend, login y consultas. |
| `npm run k6:load` | Sube gradualmente a 5, 10 y 20 usuarios virtuales; tarda 3 minutos. | Menos de 1 % de solicitudes fallidas, más de 99 % de checks correctos y p95 menor a 1 segundo. |
| `POST_STRESS_ISOLATED=true npm run k6:stress` | Sube en etapas hasta 20 usuarios por defecto y ejecuta operaciones POST. | Busca el límite del sistema mientras crea usuarios, compras, favoritos y reseñas. Objetivo de menos de 5 % de errores, más de 95 % de checks correctos y p95 menor a 2 segundos. Usa una base descartable.|
| `POST_STRESS_ISOLATED=true npm run k6:stress:post` | Ejecuta el recorrido de escritura con 5 usuarios virtuales como máximo; tarda unos 50 segundos. | Envía carga a los endpoints POST y al endpoint de reseñas del backend y Flight API; verifica y conserva compras activas, favoritos, puntajes y comentarios para que aparezcan en los cinco reportes del admin. |

Cada recorrido comprueba:

- Frontend React (`GET /`).
- Backend (`GET /health`), paquetes, hoteles y documentación Swagger.
- Login y perfil del comprador, favoritos y compras.
- Login de agencia, datos de su agencia, paquetes y ventas.
- Login de administrador y listado de usuarios.
- Salud de Flight API, aerolíneas, vuelos, filtro por disponibilidad y detalle
  de un vuelo.

Los checks de respuesta confirman HTTP 200 y la forma básica del JSON esperado.
Si falta un fixture, falla el login o no hay vuelos disponibles, el smoke test
lo informa como check fallido en vez de contar la ejecución como exitosa.

El recorrido requiere `BUYER_PASSWORD` y `AGENCY_PASSWORD` configuradas para
las cuentas demo del entorno. Asignales respectivamente los valores de
`DEMO_BUYER_PASSWORD` y `DEMO_AGENCIA_PASSWORD` del `.env` local; los scripts
no contienen esos secretos.

### Stress de endpoints POST

El recorrido POST crea usuarios, agencias, hoteles, aerolíneas, vuelos y paquetes.
En cada iteración, el comprador de cada usuario virtual elige al azar 2 o 3 de
3 paquetes distintos para comprarlos y dejarles una reseña con puntaje y
comentario aleatorios. La cuenta compradora se reutiliza entre iteraciones del
mismo usuario virtual, por lo que acumula compras y puede destacarse en el Top 5.
Estos datos se conservan intencionalmente para que aparezcan en el
panel de reportes de administrador: las compras activas alimentan los tops de
compras/ventas y el puntaje alimenta el ranking de destinos mejor rankeados.
Por eso requiere **bases de datos de prueba descartables**: los registros creados
no se borran automáticamente. La variable obligatoria `POST_STRESS_ISOLATED=true`
actúa como confirmación explícita y evita arrancar el escenario por accidente.
También se deben definir explícitamente `BACKEND_URL` y `FLIGHT_API_URL`; sus
valores por defecto locales no se usan en este escenario. No ejecutes este test
contra desarrollo compartido ni producción. El backend y Flight API de prueba
deben compartir el mismo `JWT_SECRET`.

El recorrido prueba ambos alias de inicialización y venta de vuelos, registro y
login, alta de usuarios y agencias, alta de hoteles y paquetes, guardado de
favoritos, compras aleatorias de varios paquetes distintos por iteración y
reseñas con puntaje/comentario aleatorios. La compra se envía mediante
`POST /api/compras`; el puntaje y el comentario se guardan mediante
`PUT /api/favoritos/:favorito_id` porque esa es la ruta de actualización que
ofrece actualmente la API. No se cancelan las compras ni se eliminan los
favoritos/reseñas al terminar una iteración, para que las compras sigan activas
y los datos aparezcan en el panel mientras corre la prueba. Las ventas de vuelos
individuales que se ejecutan como escenarios separados sí se reembolsan; los
vuelos asociados a compras activas no. Todos los registros del recorrido quedan
en la base descartable.

Variables opcionales:

- `BACKEND_URL`, `FLIGHT_API_URL`: URLs del entorno aislado.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`: credenciales admin de ese entorno.
- `MAX_VUS`: máximo de usuarios virtuales (por defecto 4; mínimo 2).
- `POST_STRESS_THINK_TIME_SECONDS`: pausa al final de cada iteración (por defecto 0,1).

Ejemplo desde la raíz:

```sh
POST_STRESS_ISOLATED=true \
BACKEND_URL=http://localhost:13000 \
FLIGHT_API_URL=http://localhost:13001 \
ADMIN_EMAIL=admin \
ADMIN_PASSWORD=123456 \
npm run k6:stress:post
```

En PowerShell, definí esas mismas variables con `$env:NOMBRE = "valor"` antes
de correr `npm run k6:stress:post`. Los puertos de ejemplo deben corresponder a
los servicios descartables que prepares para la prueba.

Si ejecutás k6 desde Docker, usá `/scripts/post-stress.js` y pasá las variables
de confirmación, las dos URLs (con `host.docker.internal`) y las credenciales
admin mediante `--env`; apuntalas a los puertos de las bases y servicios
descartables, no a los servicios de desarrollo compartidos.

Ejemplo para el entorno actual de Docker Compose:

```powershell
docker run --rm -v "$($PWD.Path)\load-tests:/scripts" -w /scripts `
  grafana/k6 run `
  --env POST_STRESS_ISOLATED=true `
  --env BACKEND_URL=http://host.docker.internal:3000 `
  --env FLIGHT_API_URL=http://host.docker.internal:3001 `
  --env FRONTEND_URL=http://host.docker.internal:5173 `
  --env ADMIN_EMAIL=admin `
  --env ADMIN_PASSWORD=123456 `
  --env MAX_VUS=4 `
  /scripts/post-stress.js
```

`stress.js` ahora ejecuta el mismo recorrido de escritura. Para correrlo desde
Docker con el entorno actual:

```powershell
docker run --rm -v "$($PWD.Path)\load-tests:/scripts" -w /scripts `
  grafana/k6 run `
  --env POST_STRESS_ISOLATED=true `
  --env BACKEND_URL=http://host.docker.internal:3000 `
  --env FLIGHT_API_URL=http://host.docker.internal:3001 `
  --env ADMIN_EMAIL=admin `
  --env ADMIN_PASSWORD=123456 `
  --env MAX_VUS=20 `
  /scripts/stress.js
```
