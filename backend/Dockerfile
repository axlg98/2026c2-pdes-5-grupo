FROM node:24.14.1-alpine

WORKDIR /app

COPY --chown=node:node backend/package.json backend/package-lock.json ./backend/
COPY --chown=node:node shared ./shared

RUN chown node:node /app
USER node

WORKDIR /app/backend
RUN npm ci --ignore-scripts

COPY --chown=node:node backend/app.js backend/index.js backend/fixtures.js backend/drizzle.config.js ./
COPY --chown=node:node backend/constants ./constants
COPY --chown=node:node backend/controllers ./controllers
COPY --chown=node:node backend/db ./db
COPY --chown=node:node backend/docs ./docs
COPY --chown=node:node backend/drizzle ./drizzle
COPY --chown=node:node backend/middlewares ./middlewares
COPY --chown=node:node backend/observability ./observability
COPY --chown=node:node backend/routes ./routes
COPY --chown=node:node backend/services ./services

EXPOSE 3000

CMD ["sh", "-c", "npm run db:migrate && npm start"]