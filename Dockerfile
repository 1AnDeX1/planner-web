# Stage 1: build the Angular application.
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# Stage 2: serve it with nginx. nginx substitutes ${API_UPSTREAM} in the template at start-up.
FROM nginx:1.29-alpine
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY nginx-security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist/planner-web/browser /usr/share/nginx/html
ENV API_UPSTREAM=http://host.docker.internal:5080
EXPOSE 80
