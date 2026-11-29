# Stage 1: Build React production bundle
FROM node:20-alpine AS build

WORKDIR /app

# Optional build-time API base URL (defaults to dynamic browser resolution)
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

# Install node dependencies
COPY package*.json ./
RUN npm ci || npm install

# Copy frontend source and build static bundle
COPY . .
RUN npm run build

# Stage 2: Serve production bundle with Nginx
FROM nginx:alpine

# Install curl for container healthcheck
RUN apk add --no-cache curl

# Copy built distribution files to Nginx web root
COPY --from=build /app/dist /usr/share/nginx/html

# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
