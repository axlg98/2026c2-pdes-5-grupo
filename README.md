# 2026c2-pdes-grupo-5-

---

### Diagrama de Entidad de Relación

El proyecto usa dos bases de datos independientes. Los diagramas siguientes
muestran las relaciones que existen realmente dentro de cada base. Los IDs que
conectan el backend con Flight API son referencias entre servicios, no claves
foráneas.

#### Base de datos del backend CTV

```mermaid
erDiagram
    USUARIO ||--o| AGENCIA : "tiene"
    AGENCIA ||--o{ PAQUETE : "publica"
    HOTEL ||--o{ PAQUETE : "incluye"
    USUARIO ||--o{ COMPRA : "realiza"
    PAQUETE ||--o{ COMPRA : "se compra en"
    AGENCIA ||--o{ COMPRA : "recibe"
    HOTEL ||--o{ COMPRA : "se reserva en"
    USUARIO ||--o{ FAVORITO : "guarda"
    PAQUETE ||--o{ FAVORITO : "es guardado como"

    USUARIO {
        int id PK
        string nombre
        string email UK
        string password
        string rol
        boolean activo
        timestamp actualizado_en
    }

    AGENCIA {
        int agencia_id PK
        int user_id FK
        string nombre
        string email UK
        text telefono "nullable"
    }

    PAQUETE {
        int paquete_id PK
        int agencia_id FK
        int hotel_id FK
        int vuelo_ida_id "ID de Flight API; sin FK local"
        int vuelo_vuelta_id "ID de Flight API; sin FK local"
        date fecha_ida
        date fecha_vuelta
        text precio
        text descripcion
        string nombre "nullable"
        string origen
        string destino
    }

    HOTEL {
        int hotel_id PK
        string nombre
        string destino
        text foto "nullable"
    }

    FAVORITO {
        int favorito_id PK
        int user_id FK
        int paquete_id FK
        int puntaje "nullable; 0-10"
        string comentario "nullable; max 255"
    }

    COMPRA {
        int compra_id PK
        int user_id FK
        int paquete_id FK
        int agencia_id FK
        int hotel_id FK
        int vuelo_ida_id "ID de Flight API; sin FK local"
        int vuelo_vuelta_id "ID de Flight API; sin FK local"
        int venta_vuelo_ida_id "ID de Flight API; sin FK local"
        int venta_vuelo_vuelta_id "ID de Flight API; sin FK local"
        string nombre_pasajero
        timestamp fecha_compra
        date fecha_ida
        date fecha_vuelta
        decimal precio_pagado
        string estado
        timestamp actualizado_en
        timestamp cancelada_en "nullable"
    }
```

#### Base de datos de Flight API

```mermaid
erDiagram
    AEROLINEA {
        int id PK
        string nombre
        string pais
    }

    VUELO {
        int id PK
        int aerolinea_id FK
        string codigo UK
        date fecha
        time hora
        string origen
        string destino
        int capacidad
        int disponibilidad
    }

    AEROLINEA ||--o{ VUELO : "publica"
    VUELO ||--o{ VENTA_VUELO : "registra"

    VENTA_VUELO {
        int id PK
        int vuelo_id FK
        string nombre_pasajero
        timestamp vendido_en
        boolean reembolsado
        timestamp reembolsado_en "nullable"
    }
```
---
## Variables de configuración


| Variable | Por defecto | Descripción |
|---|---|---|
| `POSTGRES_DB` | `ctv` | Base de datos del backend principal. |
| `POSTGRES_USER` | `ctv_user` | Usuario de la base principal. |
| `POSTGRES_PASSWORD` | `ctv_password` | Contraseña de la base principal |
| `POSTGRES_PORT` | `5432` | Puerto de la base principal publicado en el host. |
| `FLIGHTS_POSTGRES_DB` | `flights` | Base de datos del servicio de vuelos. |
| `FLIGHTS_POSTGRES_USER` | `flights_user` | Usuario de la base de vuelos. |
| `FLIGHTS_POSTGRES_PASSWORD` | `flights_password` | Contraseña de la base de vuelos. |
| `FLIGHTS_POSTGRES_PORT` | `5433` | Puerto de la base de vuelos publicado en el host. |
| `JWT_SECRET` | `replace-this-secret` | Clave compartida para firmar y verificar JWT.|
| `ADMIN_NAME` | `Admin` | Nombre de la cuenta admin|
| `ADMIN_EMAIL` | `admin` | Usuario/email de la cuenta admin. |
| `ADMIN_PASSWORD` | `123456` | Contraseña inicial del administrador. |
| `DEMO_BUYER_PASSWORD` | `123456` | Contraseña de `comprador@ctv.com`. |
| `DEMO_LUCIA_PASSWORD` | `123456` | Contraseña de `lucia@comprador.com`. |
| `DEMO_MARTIN_PASSWORD` | `123456` | Contraseña de `martin@comprador.com`. |
| `DEMO_SOFIA_PASSWORD` | `123456` | Contraseña de `sofia@comprador.com`. |
| `DEMO_AGENCIA_PASSWORD` | `123456` | Contraseña de `agencia@ctv.com`. |
| `DEMO_PATAGONIA_PASSWORD` | `123456` | Contraseña de `patagonia@agencia.com`. |
| `DEMO_SOLYMAR_PASSWORD` | `123456` | Contraseña de `solymar@agencia.com`. |
| `FLIGHT_API_URL` | `http://flights-api:3001` | URL interna de Flight API usada por el backend. |
| `VITE_API_URL` | `http://localhost:3000/api` | URL del backend. |
| `VITE_FLIGHT_API_URL` | `http://localhost:3001` | URL de Flight API que usa el frontend en el navegador. |
| `GRAFANA_USER` | `admin` | Usuario inicial de Grafana. |
| `GRAFANA_PASSWORD` | `admin` | Contraseña inicial de Grafana; cambiala fuera del entorno local. |

---
# Usuarios creados por defecto

| Rol | Email |
|---|---|
| Administrador | `admin` |
| Comprador | `comprador@ctv.com` |
| Comprador | `lucia@comprador.com` |
| Comprador | `martin@comprador.com` |
| Comprador | `sofia@comprador.com` |
| Agencia | `agencia@ctv.com` |
| Agencia | `patagonia@agencia.com` |
| Agencia | `solymar@agencia.com` |

Al iniciar el backend, el seed crea estas cuentas demo con la contraseña
`123456`. Podés personalizarla mediante las variables `DEMO_*` en `.env`
(ignorado por Git). El seed aplica las contraseñas configuradas también a las
cuentas demo que ya existan.

## Cómo levantar el proyecto.

### Levantar los contenedores

Las APIs solo habilitan CORS para los orígenes indicados en `CORS_ORIGINS`
(separados por comas). En desarrollo, el valor predeterminado es
`http://localhost:5173`. En producción, configuralo en `.env` con el origen
exacto del frontend, por ejemplo `CORS_ORIGINS=https://viajes.example.com`;
no uses `*`.

1. Para Windows:
   
```
            docker compose up --build -d
```
2. Para Linux:

```
            sudo docker compose up --build
```

    Esto levanta el backend CTV y sus dependencias configuradas en Docker Compose:

    - **Flight Api** : La api en el puerto 3001
    - **ctv-backend** : backend en el puerto 3000
    - **ctv-postgres** : base CTV en el puerto 5432
    - **flights-postgres** : base de vuelos en el puerto 5433
    - **Prometheus** : métricas en http://localhost:9090
    - **Loki** : logs en http://localhost:3100
    - **Grafana** : paneles en http://localhost:3002

## Monitoreo con Prometheus, Loki y Grafana

El stack expone métricas Prometheus en `/metrics` para el backend CTV y la API
de vuelos. Prometheus consulta ambos servicios cada 15 segundos; se registran
la cantidad de requests y su latencia (histograma con buckets), agrupadas por
servicio, método, ruta y código HTTP. No se cuenta el propio endpoint `/metrics`
y las rutas desconocidas se agrupan como `unmatched`.
El backend también publica los tops de usuarios por compras activas, paquetes
más comprados y favoritos, y destinos con mejor promedio de reseñas; el dashboard
incluye sus paneles Top 5. Las reseñas consideran únicamente favoritos con puntaje.

Promtail recoge los logs de contenedores Docker en formato `json-file` desde
`/var/lib/docker/containers` y los envía a Loki. Grafana ya viene configurado
con ambos orígenes y el dashboard **CTV - Observabilidad**.
En Linux, Promtail necesita leer ese directorio del host y por eso corre como
root dentro del contenedor con el montaje en solo lectura; no necesita acceso
al socket de control de Docker.

1. Levantá o recreá el stack con `docker compose up --build -d`.
2. Abrí Grafana en http://localhost:3002 e iniciá sesión con `admin` / `admin`
   (o los valores configurados en `GRAFANA_USER` y `GRAFANA_PASSWORD`).
3. En **Dashboards → CTV**, abrí **CTV - Observabilidad**. Incluye requests
   por segundo, tasa de errores 5xx, latencia p95, logs y reportes Top 5.
4. En **Explore**, elegí Prometheus para consultar, por ejemplo:
   - `rate(http_requests_total[5m])`
   - `histogram_quantile(0.95, sum by (job, le) (rate(http_request_duration_seconds_bucket[5m])))`
5. En **Explore**, elegí Loki y usá `{job="docker"}`; filtrá mensajes con
   `{job="docker"} |= "error"`. Promtail identifica cada origen con
   `container_id`; podés obtener el ID del backend con
   `docker compose ps -q ctv-backend`.

También podés verificar los targets en http://localhost:9090/targets y consultar
las métricas directamente en http://localhost:3000/metrics y
http://localhost:3001/metrics. Las interfaces de monitoreo se publican solo en
`127.0.0.1`. Promtail requiere acceso de solo lectura al directorio
`/var/lib/docker/containers`, por lo que este montaje está orientado a Docker
en Linux; si Docker está configurado con otro directorio de logs, actualizá el
volumen y `__path__` en `monitoring/promtail.yml`.

### bajar los contenedores

1. Para Windows:
   
```
            docker compose down -v
```
2. Para Linux:

```
            sudo docker compose down -v
```

---
# URL
 ### REGISTRAR
```bash
    http://localhost:5173/registro
```
 ### LOGIN
```bash
    http://localhost:5173/login
```
 ### INICIO -> una vez logueado
1. comprador
   
```bash
    http://localhost:5173/paquetes
```
2. agencia
   
```bash
    http://localhost:5173/agencia
```

3. admin

```bash
    http://localhost:5173/admin/agencias
```

---

### Integrantes

- Manchali, Damian
- Quaglia, Sebastian
- García, Axel
