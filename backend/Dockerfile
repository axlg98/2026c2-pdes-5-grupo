FROM node:24.14.1-alpine

WORKDIR /app

COPY package.json package-lock.json ./

RUN chown node:node /app
USER node
RUN npm ci --ignore-scripts

COPY --chown=node:node app.js index.js fixtures.js drizzle.config.js ./
COPY --chown=node:node constants ./constants
COPY --chown=node:node controllers ./controllers
COPY --chown=node:node db ./db
COPY --chown=node:node docs ./docs
COPY --chown=node:node drizzle ./drizzle
COPY --chown=node:node middlewares ./middlewares
COPY --chown=node:node observability ./observability
COPY --chown=node:node routes ./routes
COPY --chown=node:node services ./services

EXPOSE 3000

CMD ["sh", "-c", "npm run db:migrate && npm start"]