FROM node:24.14.1-alpine

WORKDIR /app

COPY package.json package-lock.json ./

RUN chown node:node /app
USER node
RUN npm ci --ignore-scripts

COPY --chown=node:node app.js index.js fixtures.js drizzle.config.js routes.js ./
COPY --chown=node:node controllers ./controllers
COPY --chown=node:node db ./db
COPY --chown=node:node drizzle ./drizzle
COPY --chown=node:node middleware ./middleware
COPY --chown=node:node observability ./observability

EXPOSE 3001

CMD ["sh", "-c", "npm run db:migrate && npm start"]