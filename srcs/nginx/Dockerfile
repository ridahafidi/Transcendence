FROM node:26-alpine3.24 AS build

WORKDIR /app

COPY frontend/package*.json ./
COPY contracts contracts/

RUN npm install --install-links=true

COPY frontend .

RUN npx vite build

FROM nginx:stable-alpine

RUN apk add --no-cache openssl

COPY --from=build /app/dist/ /usr/share/nginx/html/
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/10-self-signed-cert.sh /docker-entrypoint.d/10-self-signed-cert.sh
RUN chmod +x /docker-entrypoint.d/10-self-signed-cert.sh

EXPOSE 80 443
