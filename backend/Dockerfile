# Backend image. Build context is the typeahead/ root so we can copy data/ too.
FROM node:20-alpine
WORKDIR /app

# Install dependencies first (better layer caching).
COPY backend/package*.json ./
RUN npm install --omit=dev

# App code + the dataset (so the image is self-contained and can auto-seed).
COPY backend/ ./
COPY data/ ./data/

EXPOSE 8080
CMD ["node", "src/server.js"]
