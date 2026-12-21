
FROM node:26-alpine3.24

ENV NODE_ENV production

WORKDIR /app

COPY backend/package*.json ./
COPY contracts ./contracts/

RUN npm install --install-links=true

COPY backend/src ./src/
COPY backend/tsconfig.json ./tsconfig.json

EXPOSE 3000

CMD ["npm", "run", "start:docker"]
