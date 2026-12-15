
FROM node:22-alpine
WORKDIR /app
COPY . .

ENV PORT=3000 DATA_DIR=/data NODE_ENV=production

# Create database directory and give Node permission to write
RUN mkdir -p /data && chown -R node:node /data

VOLUME ["/data"]
EXPOSE 3000

USER node
CMD ["node", "server.js"]
