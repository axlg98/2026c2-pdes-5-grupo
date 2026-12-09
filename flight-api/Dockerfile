FROM node:24.14.1-alpine

WORKDIR /app

COPY --chown=node:node flight-api/package.json flight-api/package-lock.json ./flight-api/
COPY --chown=node:node shared ./shared

RUN chown node:node /app
USER node

WORKDIR /app/flight-api
RUN npm ci --ignore-scripts

COPY --chown=node:node flight-api/app.js flight-api/index.js flight-api/fixtures.js flight-api/drizzle.config.js flight-api/routes.js ./
COPY --chown=node:node flight-api/controllers ./controllers
COPY --chown=node:node flight-api/db ./db
COPY --chown=node:node flight-api/drizzle ./drizzle
COPY --chown=node:node flight-api/middleware ./middleware
COPY --chown=node:node flight-api/observability ./observability

EXPOSE 3001

CMD ["sh", "-c", "npm run db:migrate && npm start"]