# เริ่มจาก image ที่มี Node.js 22 ติดมาแล้ว
FROM node:22-alpine
WORKDIR /app

# ลง dependency ก่อน แยกจากโค้ด เพื่อให้ build ครั้งต่อไปเร็วขึ้น (ใช้ cache)
COPY package.json ./
RUN npm install --omit=dev

COPY index.js ./
EXPOSE 3000
CMD ["node", "index.js"]
