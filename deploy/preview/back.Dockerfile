# Lab preview image of the backend (not the product deploy). Build context: back/
#   docker build -f deploy/preview/back.Dockerfile -t withu-lab-back back
# Dev dependencies stay in the image: the one-off setup container runs the Prisma CLI
# (`prisma db execute` + `prisma db push`) and the seed from the same image.
FROM node:24.22.2-trixie-slim

# Prisma's schema engine needs OpenSSL.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=development PORT=3000
WORKDIR /app
RUN chown node:node /app
USER node

# postinstall runs `prisma generate` (needs the schema and prisma.config.ts).
COPY --chown=node:node package.json package-lock.json .npmrc prisma.config.ts ./
COPY --chown=node:node prisma ./prisma
RUN npm ci --no-audit --no-fund

COPY --chown=node:node . .
RUN npm run build && mkdir -p storage/uploads storage/translations

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/main"]
