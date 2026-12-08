# Workshop: ลง PostgreSQL ด้วย Docker Compose + ต่อ Backend + ดูข้อมูลด้วย DBeaver

ทำตามทีละขั้น ใช้เวลาประมาณ 45–60 นาที จบแล้วจะเข้าใจว่า
**image / container / compose / volume / network** คืออะไร จากการลงมือทำจริง

**ภาพรวมของสิ่งที่จะสร้าง**

![ภาพรวม: DBeaver, Browser และ api (Node) อยู่ในเครื่องเรา ต่อเข้า PostgreSQL ใน Docker ผ่าน localhost:5432](docs/images/architecture-dev.png)

- **Docker ใช้รันแค่ฐานข้อมูล** (PostgreSQL) ไม่ต้องลง Postgres ลงเครื่อง
- **backend (Node.js) รันในเครื่องเราตามปกติ** ด้วย `npm run dev` แก้โค้ดแล้ว restart ให้เอง
- DBeaver และ backend ต่อเข้า db ผ่าน `localhost:5432` เหมือนกัน
- ข้อมูลของ Postgres เก็บใน **volume `dbdata`** แยกจากตัว container

> นี่คือวิธีที่ใช้จริงบ่อยที่สุดตอนพัฒนา ส่วนการแพ็ก backend เข้า Docker ด้วย (full loop) อยู่ใน **ขั้นเสริม** ท้ายคู่มือ ทำหลังจากเข้าใจส่วนหลักแล้ว

---

## ขั้นที่ 0 · ติดตั้งเครื่องมือ

1. **Docker Desktop**: https://docs.docker.com/desktop/ (Windows ใช้ WSL 2 ตามตัวติดตั้ง) เปิดโปรแกรมรอจนขึ้นว่า *Engine running*
2. **DBeaver Community** (ฟรี): https://dbeaver.io/download/
3. **Node.js 22 LTS** (สำหรับรัน backend): https://nodejs.org/

เช็กว่าใช้ได้:

```powershell
docker --version
node --version
docker run hello-world
```

เห็น `Hello from Docker!` = พร้อมแล้ว

---

## ขั้นที่ 0.5 · เข้าใจ 3 คำก่อนลงมือ: Image, Container, Compose

### ปัญหาที่ Docker มาแก้

ถ้าไม่มี Docker การลง PostgreSQL ต้อง: ดาวน์โหลดตัวติดตั้ง → กด Next หลายรอบ → ตั้งรหัส → มันรันเป็น service ค้างในเครื่องตลอด
แล้วถ้าโปรเจกต์ A ใช้ Postgres 14 แต่โปรเจกต์ B ใช้ 16 ก็ลงคู่กันยาก เพื่อนในทีมก็ลงคนละเวอร์ชัน → "เครื่องผมรันได้ เครื่องคุณรันไม่ได้"

Docker แก้โดย **แพ็กโปรแกรมพร้อมทุกอย่างที่มันต้องใช้ไว้ในกล่องเดียว** ใครเอาไปเปิดก็ได้ผลเหมือนกัน ไม่ต้องติดตั้งอะไรลงเครื่องจริง ลบทิ้งก็สะอาด

### Image คืออะไร

**Image = ไฟล์แพ็กสำเร็จรูปของโปรแกรม** ข้างในมี
- Linux ตัวเล็กๆ (ไม่ใช่ทั้ง OS แค่ไฟล์ที่จำเป็น)
- ตัวโปรแกรม เช่น PostgreSQL
- ค่าตั้งต้นและคำสั่งว่าจะเริ่มโปรแกรมยังไง

เปรียบเทียบ: **image เหมือนแผ่นเกม / ไฟล์ .iso** มันอยู่เฉยๆ ไม่ได้ทำงาน และ **แก้ไขไม่ได้** (read-only)

- image ส่วนใหญ่ดาวน์โหลดจาก **Docker Hub** (https://hub.docker.com) เหมือน App Store ของ image
- ชื่อเขียนแบบ `ชื่อ:tag` เช่น `postgres:16-alpine` = Postgres เวอร์ชัน 16 บน Alpine Linux (ตัวเล็ก) ถ้าไม่ใส่ tag จะได้ `latest`
- ถ้าอยากได้ image ของโค้ดเราเอง เขียน **Dockerfile** (สูตร) แล้ว **build** ออกมาเป็น image เช่น `api/Dockerfile` ในโปรเจกต์นี้ (ใช้ในขั้นเสริม)

### Container คืออะไร

**Container = image ที่ถูกเอามา "รัน" แล้ว** คือโปรแกรมที่ทำงานอยู่จริง

![Dockerfile ถูก build เป็น Image หรือ pull จาก Docker Hub แล้ว run ออกมาเป็น container ได้หลายตัว](docs/images/image-container.png)

เปรียบเทียบ: ถ้า image คือ **แม่พิมพ์ขนม** container คือ **ขนมที่อบออกมา**
- แม่พิมพ์อันเดียว อบขนมได้หลายชิ้น → **image เดียวสร้าง container ได้หลายตัว**
- กินขนม (ลบ container) แม่พิมพ์ก็ยังอยู่ → **ลบ container แล้ว image ไม่หาย**
- (สำหรับสาย dev: image = class, container = object ที่ `new` ออกมา)

container แต่ละตัว **แยกขาดจากกัน** มีไฟล์ของตัวเอง มีเครือข่ายของตัวเอง มองไม่เห็นเครื่องเรา ยกเว้นเราเปิดช่องให้ (`ports`, `volumes`)

container ไม่ใช่ VM: VM จำลองทั้งเครื่องพร้อม OS เต็ม เปิดเป็นนาที ส่วน container ใช้ kernel ร่วมกับเครื่องหลัก **เปิดในไม่กี่วินาที** กินแรมน้อยกว่ามาก

> ⚠️ ข้อสำคัญ: ไฟล์ที่เขียนใน container **หายไปพร้อม container** ข้อมูลฐานข้อมูลจึงต้องเก็บใน **volume** (เหมือนเสียบ external drive ให้ container) ซึ่งจะลองให้เห็นในขั้นที่ 5

**ลองให้เห็นกับตา** (2 นาที): สร้าง 2 container จาก image เดียวกัน

```powershell
docker run -d --name cake1 nginx
docker run -d --name cake2 nginx
docker images        # image nginx มีแค่ 1 อัน
docker ps            # แต่ container มี 2 ตัว: cake1, cake2
docker rm -f cake1 cake2
docker images        # ลบ container แล้ว image nginx ยังอยู่
```

> `docker run hello-world` ตอนขั้นที่ 0 ก็คือ: ดาวน์โหลด **image** hello-world → สร้าง **container** จากมัน → พิมพ์ข้อความ → จบ container ก็หยุด

เปิด **Docker Desktop** ดูประกอบได้: แท็บ **Images** = แม่พิมพ์ที่มีในเครื่อง, แท็บ **Containers** = ตัวที่สร้างออกมา (สีเขียว = กำลังรัน), แท็บ **Volumes** = ที่เก็บข้อมูล

### Compose คืออะไร แล้ว `docker compose up` ทำอะไร

ถ้าไม่มี compose การรัน Postgres หนึ่งตัวให้ครบแบบโปรเจกต์นี้ต้องพิมพ์ยาวขนาดนี้:

```powershell
docker network create workshop-net
docker volume create dbdata
docker run -d --name workshop-db --network workshop-net -e POSTGRES_USER=workshop -e POSTGRES_PASSWORD=workshop123 -e POSTGRES_DB=todo_app -p 5432:5432 -v dbdata:/var/lib/postgresql/data postgres:16-alpine
```

ทุกครั้งที่เปิดเครื่องต้องจำและพิมพ์ใหม่ พิมพ์ผิดตัวเดียวก็พัง ถ้ามีหลายโปรแกรม (เช่น db + cache + backend) ก็ยิ่งยาว

**Compose = เขียนทั้งหมดนั้นลงไฟล์ `compose.yaml` ครั้งเดียว** แล้วสั่งด้วยคำสั่งสั้นๆ เปรียบเหมือน **ใบสั่งงาน** ที่บอกว่า "ระบบนี้มีโปรแกรมอะไรบ้าง ใช้ image อะไร เปิดพอร์ตไหน เก็บข้อมูลที่ไหน ใครต้องรอใคร"

ลองเทียบกับไฟล์จริง:

```yaml
services:
  db:                          # ← ชื่อ service (ใช้เรียกกันในเครือข่าย)
    image: postgres:16-alpine  # ← ใช้ image อะไร
    env_file: .env             # ← = -e POSTGRES_USER=... ทั้งหลาย
    ports: ["5432:5432"]       # ← = -p 5432:5432
    volumes:
      - dbdata:/var/lib/postgresql/data   # ← = -v dbdata:...
```

**`docker compose up -d` ทำตามลำดับนี้ให้อัตโนมัติ:**

![compose up: อ่านไฟล์ → เตรียม image → สร้าง network → สร้าง volume → รัน container](docs/images/compose-up.png)

| ลำดับ | สิ่งที่เกิดขึ้น | ถ้าทำเองต้องพิมพ์ |
|---|---|---|
| 1 | อ่าน `compose.yaml` และ `.env` | – |
| 2 | ดาวน์โหลด image ที่ยังไม่มี / build image จาก Dockerfile | `docker pull`, `docker build` |
| 3 | สร้าง network ให้ทุก service คุยกันได้ด้วยชื่อ | `docker network create` |
| 4 | สร้าง volume ที่ยังไม่มี | `docker volume create` |
| 5 | สร้าง container แล้วเริ่มรัน (ถ้ามีหลายตัว เรียงตาม `depends_on`) | `docker run ...` ทีละตัว |
| 6 | `-d` = ทำงานเบื้องหลัง คืน terminal ให้เรา | – |

ถ้าสั่ง `up` ซ้ำตอนที่รันอยู่แล้ว: ตัวไหนไม่ได้แก้อะไร compose จะ **ปล่อยไว้เหมือนเดิม** ตัวไหนแก้ค่าใน compose.yaml จะ **สร้าง container ใหม่ให้**

คำสั่งคู่กันที่มักสับสน:

| คำสั่ง | container | network | volume (ข้อมูล) |
|---|---|---|---|
| `docker compose up -d` | สร้าง + รัน | สร้าง | สร้าง (ถ้ายังไม่มี) |
| `docker compose stop` | แค่หยุด (ยังอยู่) | อยู่ | อยู่ |
| `docker compose start` | รันตัวเดิมต่อ | อยู่ | อยู่ |
| `docker compose down` | **ลบ** | ลบ | **ยังอยู่** ✅ |
| `docker compose down -v` | ลบ | ลบ | **ลบ** ❌ ข้อมูลหาย |

![down ลบ container และ network แต่ volume ยังอยู่ ส่วน down -v ลบ volume ด้วย](docs/images/down-vs-down-v.png)

### สรุปเป็นภาพเดียว

```
  Dockerfile ──build──▶ Image ──run──▶ Container (ตัวที่ทำงานจริง)
   (สูตร)              (แม่พิมพ์)        ทำได้หลายตัวจาก image เดียว

  compose.yaml ──docker compose up──▶ image + network + volume + container หลายตัว พร้อมกันในคำสั่งเดียว
   (ใบสั่งงาน)
```

<details>
<summary>เช็กความเข้าใจ (กดดูเฉลย)</summary>

1. **ลบ container `workshop-db` แล้ว image `postgres` หายไหม?** → ไม่หาย image เป็นแม่พิมพ์ ลบได้ด้วย `docker image rm` เท่านั้น
2. **`docker compose down` แล้วข้อมูลใน Postgres หายไหม?** → ไม่หาย เพราะอยู่ใน volume ต้องใส่ `-v` ถึงจะหาย
3. **ถ้าอยากได้ Postgres 2 ตัวสำหรับ 2 โปรเจกต์ ต้องโหลด image 2 รอบไหม?** → ไม่ต้อง image เดียวสร้างได้หลาย container (แค่อย่าให้พอร์ตฝั่งเครื่องเราชนกัน)

</details>

---

## ขั้นที่ 1 · เตรียมไฟล์ตั้งค่า

เปิด terminal ในโฟลเดอร์นี้ แล้วคัดลอกไฟล์ตัวอย่าง:

```powershell
Copy-Item .env.example .env
```

(Mac/Linux: `cp .env.example .env`)

เปิด `.env` ดู ค่าพวกนี้คือ **user / password / ชื่อ database** ที่ Postgres จะสร้างให้ตอนเริ่มครั้งแรก

```
POSTGRES_USER=workshop
POSTGRES_PASSWORD=workshop123
POSTGRES_DB=todo_app
DB_PORT=5432
```

> ⚠️ ถ้าเครื่องคุณ **เคยติดตั้ง PostgreSQL แบบปกติไว้แล้ว** ให้เปลี่ยน `DB_PORT=5433` ตั้งแต่ตอนนี้ (อ่านเหตุผลในขั้นที่ 3)

---

## ขั้นที่ 2 · ลง PostgreSQL ด้วย `docker compose up`

```powershell
docker compose up -d
```

**คำสั่งนี้ทำอะไรบ้าง** (ดูได้จากข้อความที่ขึ้น):
1. อ่าน `compose.yaml`
2. ดาวน์โหลด image `postgres:16-alpine` (ครั้งแรกเท่านั้น)
3. สร้าง network ให้โปรเจกต์นี้
4. สร้าง volume `dbdata`
5. สร้างและรัน container `workshop-db`
6. `-d` = รันเบื้องหลัง terminal ยังใช้ต่อได้

(ตรงกับตาราง "compose up ทำอะไร" ในขั้นที่ 0.5 ทุกข้อ)

> ใน `compose.yaml` มี service `api` อยู่ด้วย แต่ตั้งเป็น **ตัวเลือก** (`profiles: ["full"]`) จึงยังไม่ขึ้นตอนนี้ ไว้ใช้ในขั้นเสริม

เปิด Docker Desktop ดู: แท็บ **Images** มี `postgres` เพิ่มมา (แม่พิมพ์), แท็บ **Containers** มี `workshop-db` สีเขียว (ตัวที่รันจากแม่พิมพ์นั้น), แท็บ **Volumes** มี `docker-workshop_dbdata`

ดูสถานะและ log:

```powershell
docker compose ps
docker compose logs db
```

รอจนสถานะเป็น `healthy` และ log มีบรรทัด `database system is ready to accept connections`

ลองเข้าไปข้างใน container ใช้ `psql` (โปรแกรมของ Postgres ที่อยู่ใน container):

```powershell
docker exec -it workshop-db psql -U workshop -d todo_app
```

ใน psql พิมพ์:

```sql
\dt
SELECT * FROM todos;
\q
```

จะเห็นตาราง `todos` 3 แถว ที่มาจาก `db/init.sql` ซึ่งรันให้อัตโนมัติตอนสร้างครั้งแรก

> 💡 สังเกต: เราไม่ได้ติดตั้ง PostgreSQL ลงเครื่องเลย มันอยู่ใน container ทั้งหมด

---

## ขั้นที่ 3 · ต่อ DBeaver เข้าฐานข้อมูล

1. เปิด DBeaver → กดปุ่มปลั๊ก **New Database Connection** (หรือ `Ctrl+Shift+N`)
2. เลือก **PostgreSQL** → Next
3. กรอก:

   | ช่อง | ค่า |
   |---|---|
   | Host | `localhost` |
   | Port | `5432` (หรือ `5433` ถ้าเปลี่ยน `DB_PORT`) |
   | Database | `todo_app` |
   | Username | `workshop` |
   | Password | `workshop123` |

4. กด **Test Connection** → ถ้าขึ้นให้ดาวน์โหลด driver กด **Download** (ครั้งแรกครั้งเดียว)
5. ขึ้น *Connected* → Finish
6. ด้านซ้ายเปิด `todo_app → Schemas → public → Tables → todos` → แท็บ **Data**

### 🔧 ต่อไม่ได้? ดูตรงนี้

| Error ที่เห็น | สาเหตุ | วิธีแก้ |
|---|---|---|
| `Connection refused` | container ไม่ได้รัน หรือพอร์ตผิด | `docker compose ps` ดูว่า db ขึ้นอยู่ไหม แล้วเช็กพอร์ตให้ตรงกับ `DB_PORT` |
| `FATAL: password authentication failed for user "workshop"` (ทั้งที่รหัสถูก) | **เครื่องมี PostgreSQL ตัวจริงใช้พอร์ต 5432 อยู่แล้ว** DBeaver เลยไปต่อตัวนั้นแทน container | ตั้ง `DB_PORT=5433` ใน `.env` → `docker compose up -d` → ใน DBeaver เปลี่ยน Port เป็น 5433 |
| `password authentication failed` หลังจากแก้รหัสใน `.env` | `POSTGRES_PASSWORD` ใช้ **ตอนสร้างครั้งแรกเท่านั้น** รหัสเก่ายังอยู่ใน volume | ล้างแล้วสร้างใหม่ (ข้อมูลหาย): `docker compose down -v` แล้ว `docker compose up -d` |
| `database "todo_app" does not exist` | พิมพ์ชื่อ database ผิด หรือเปลี่ยน `POSTGRES_DB` หลังสร้างไปแล้ว | เช็กชื่อใน `.env` / ใช้ `down -v` แบบข้อบน |
| `port is already allocated` ตอน `compose up` | มีโปรแกรมอื่นใช้พอร์ตนั้น | เปลี่ยน `DB_PORT` เป็นเลขอื่น |
| แก้ `init.sql` แล้วตารางไม่เปลี่ยน | `init.sql` รันเฉพาะตอน volume ยังว่าง | `docker compose down -v` แล้ว `up` ใหม่ |

เช็กว่าพอร์ต 5432 มีใครใช้อยู่ไหม (Windows):

```powershell
netstat -ano | findstr :5432
```

---

## ขั้นที่ 4 · รัน Backend ในเครื่องเรา แล้วต่อเข้า db ใน Docker

backend รันด้วย Node ตามปกติ **ไม่ได้อยู่ใน Docker** มันแค่ต่อไปหา db ที่อยู่ใน Docker ผ่านพอร์ตที่เปิดไว้ เหมือนที่ DBeaver ทำ

ดูโค้ดใน `api/index.js` จุดสำคัญคือ:

```js
host: process.env.DB_HOST || 'localhost',   // ไม่ได้ตั้ง DB_HOST → ใช้ localhost
port: Number(process.env.DB_PORT) || 5432,  // อ่านจาก .env
user / password / database                  // อ่านจาก .env ชุดเดียวกับที่ Postgres ใช้
```

เปิด terminal **ใหม่อีกหน้าต่าง** (เพราะ api จะรันค้างไว้):

```powershell
cd api
npm install
npm run dev
```

`npm run dev` = `node --watch --env-file=../.env index.js`
- `--env-file=../.env` → อ่านค่าจาก `.env` ที่โฟลเดอร์ด้านนอก (ชุดเดียวกับที่ Postgres ใช้)
- `--watch` → **แก้โค้ดแล้วกด Save → server restart ให้เอง** ไม่ต้อง `Ctrl+C` แล้วรันใหม่ทุกครั้ง

> 💡 `--watch` คือความสามารถแบบเดียวกับ **nodemon** ที่ติดมากับ Node.js 18 ขึ้นไปอยู่แล้ว เลยไม่ต้องลงแพ็กเกจเพิ่ม
> ถ้าเจอโปรเจกต์อื่นที่ใช้ nodemon ก็คือเรื่องเดียวกัน: `npm install -D nodemon` แล้วตั้ง script เป็น `nodemon --env-file=../.env index.js`
>
> ส่วน `npm start` (ไม่มี watch) เก็บไว้ใช้ตอนรันจริงที่ไม่ได้แก้โค้ดแล้ว

**ลอง auto-restart:** เปิด `api/index.js` เปลี่ยน `status: 'ok'` เป็น `status: 'ok from my machine'` แล้วกด Save
ดู terminal จะขึ้น `Restarting 'index.js'` → รีเฟรช http://localhost:3000 เห็นข้อความใหม่ทันที

เห็น `API พร้อมที่ http://localhost:3000` แล้วเปิดเบราว์เซอร์:
- http://localhost:3000 → `{"status":"ok","db_time":...}` = api คุยกับ db ได้แล้ว
- http://localhost:3000/todos → รายการ todo 3 ข้อ

> 💡 สรุปการเชื่อมต่อตอนนี้: DBeaver → `localhost:5432` และ backend → `localhost:5432` ทั้งคู่เข้าประตูเดียวกันที่ Docker เปิดไว้ (`ports: "5432:5432"` ใน compose.yaml) ถ้าลบบรรทัด `ports` ออก ทั้งสองจะต่อไม่ได้

| ต่อไม่ได้ | สาเหตุ / วิธีแก้ |
|---|---|
| `ECONNREFUSED 127.0.0.1:5432` | db ยังไม่ขึ้น → `docker compose ps` / หรือ `DB_PORT` ใน `.env` ไม่ตรงกับที่เปิด |
| `password authentication failed` | ดูตารางในขั้นที่ 3 (สาเหตุเดียวกับ DBeaver) |
| `.env: not found` | ไม่ได้ทำขั้นที่ 1 หรือรัน `npm run dev` นอกโฟลเดอร์ `api` |
| `EADDRINUSE :::3000` | มีโปรแกรมอื่นใช้พอร์ต 3000 อยู่ ปิดตัวนั้นก่อน |

---

## ขั้นที่ 5 · ทดลองให้เห็นภาพ

### 5.1 เพิ่มข้อมูลผ่าน API แล้วไปดูใน DBeaver

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:3000/todos -ContentType 'application/json' -Body '{"title":"learn docker compose"}'
```

(Mac/Linux: `curl -X POST localhost:3000/todos -H "Content-Type: application/json" -d '{"title":"learn docker compose"}'`)

ไปที่ DBeaver → ตาราง todos → กด **Refresh** (F5) → เห็นแถวใหม่ทันที

ลองกลับกัน: แก้หรือเพิ่มแถวใน DBeaver แล้วกด **Save** → เปิด http://localhost:3000/todos ก็เห็นเหมือนกัน
→ **ทั้งสองฝั่งต่อฐานข้อมูลตัวเดียวกัน**

### 5.2 ลบ container แต่ข้อมูลยังอยู่ (volume)

ปล่อย `npm run dev` รันไว้ แล้วในอีก terminal:

```powershell
docker compose down
docker compose ps        # ไม่เหลือ container แล้ว
```

เปิด /todos ตอนนี้ → error เพราะ db หายไป (backend ยังรันอยู่ แต่ไม่มีอะไรให้ต่อ) แล้วเปิดกลับ:

```powershell
docker compose up -d
```

รอ healthy แล้วเปิด /todos อีกครั้ง → แถวที่เพิ่มไว้ **ยังอยู่** เพราะข้อมูลอยู่ใน volume `dbdata` ไม่ได้อยู่ใน container

### 5.3 ลบ volume ด้วย = ข้อมูลหาย

```powershell
docker compose down -v
docker compose up -d
```

เปิด /todos → เหลือแค่ 3 แถวเริ่มต้น (`init.sql` รันใหม่เพราะ volume ว่าง)

### 5.4 ดูว่า Docker สร้างอะไรไว้บ้าง

```powershell
docker images
docker volume ls
docker network ls
```

---

## ขั้นที่ 6 · เก็บกวาด

1. หน้าต่างที่รัน `npm run dev` กด `Ctrl+C` เพื่อหยุด backend
2. ลบของใน Docker:

```powershell
docker compose down -v      # ลบ container + network + volume ของโปรเจกต์นี้
```

🎉 จบส่วนหลักแล้ว ถ้ายังไหวและอยากเห็นภาพเต็ม ไปต่อขั้นเสริมได้เลย

---

## ขั้นเสริม (ไม่บังคับ) · Full loop: แพ็ก backend เข้า Docker ด้วย

ส่วนหลักเราใช้ Docker รันแค่ **ของที่ต้องพึ่ง** (ฐานข้อมูล) แล้วเขียนโค้ดในเครื่องตามปกติ ซึ่งเป็นแบบที่ใช้บ่อยที่สุดตอนพัฒนา

ขั้นนี้คือ **ปลายทาง** ของวงจรพัฒนา (SDLC): พอโค้ดเสร็จ เราจะแพ็ก **โปรแกรมของเราเอง** เป็น image เพื่อเอาไปรันที่อื่น (เครื่องเพื่อน, server, cloud) ได้เหมือนเดิมทุกที่ โดยเครื่องปลายทางไม่ต้องลง Node

```
 เขียนโค้ด → ทดสอบในเครื่อง (ส่วนหลัก) → แพ็กเป็น image (ขั้นนี้) → เอาไป deploy
```

### 1. ดูสูตรใน `api/Dockerfile`

```dockerfile
FROM node:22-alpine           # เริ่มจาก image ที่มี Node.js ติดมาแล้ว
WORKDIR /app                  # โฟลเดอร์ทำงานใน image
COPY package.json ./          # ใส่รายการ dependency
RUN npm install --omit=dev    # ลง express, pg ไว้ใน image
COPY index.js ./              # ใส่โค้ดของเรา
CMD ["node", "index.js"]      # เปิด container แล้วให้รันคำสั่งนี้
```

ผลที่ได้คือ image ที่มี **Linux + Node.js + node_modules + โค้ดเรา** รวมกันในก้อนเดียว

### 2. Build และรัน

ถ้า `npm run dev` จากส่วนหลักยังรันอยู่ ให้ `Ctrl+C` ก่อน (ไม่งั้นพอร์ต 3000 จะชนกัน) แล้ว:

```powershell
docker compose --profile full up -d --build
docker compose --profile full ps
```

- `--profile full` = เปิด service ที่ติดป้าย `full` ด้วย (คือ `api`)
- `--build` = สร้าง image จาก `api/Dockerfile` ก่อนรัน

เปิด http://localhost:3000/todos ได้ผลเหมือนเดิม แต่ตอนนี้ **backend อยู่ใน container** แล้ว ดูได้ใน Docker Desktop แท็บ Containers จะมี `workshop-api` เพิ่มมา

![ขั้นเสริม: api อยู่ใน Docker ด้วย ต่อ db ผ่านชื่อ db:5432 ใน network ของโปรเจกต์](docs/images/architecture.png)

### 3. จุดที่ต่างจากส่วนหลัก: `localhost` → `db`

| | ส่วนหลัก (api ในเครื่องเรา) | ขั้นเสริม (api ใน Docker) |
|---|---|---|
| api ต่อ db ที่ | `localhost:5432` | `db:5432` |
| ตั้งค่าจาก | `.env` (ไม่มี DB_HOST → localhost) | `compose.yaml` ตั้ง `DB_HOST: db` ให้ |
| แก้โค้ดแล้ว | กด Save แล้ว restart เอง (`--watch`) | ต้อง `up -d --build` ใหม่ |
| เครื่องต้องมี Node | ต้องมี | ไม่ต้อง |

> ❓ **ทำไมใน Docker ใช้ `localhost` ไม่ได้?** ใน container แต่ละตัว `localhost` หมายถึง **ตัวมันเอง** api จึงมองไม่เห็น db ด้วย localhost
> compose สร้าง network ให้ทุก service แล้วให้เรียกกันด้วย **ชื่อ service** → api จึงต่อไปที่ `db:5432`

### 4. ลองแก้โค้ดดู

แก้ข้อความ `status` ใน `index.js` อีกครั้ง เช่นเป็น `'ok from docker'` แล้วกด Save → รีเฟรช http://localhost:3000 → **ยังไม่เปลี่ยน** (ไม่มี `--watch` ช่วยแล้ว) เพราะโค้ดถูก copy เข้า image ไปตอน build แล้ว ต้อง build ใหม่:

```powershell
docker compose --profile full up -d --build
```

นี่คือเหตุผลที่ตอนพัฒนาเรามักรันโค้ดในเครื่อง แล้วค่อยแพ็กเข้า Docker ตอนจะส่งออกไป

### 5. เก็บกวาดขั้นเสริม

```powershell
docker compose --profile full down -v
docker image rm docker-workshop-api    # ลบ image ของ api ที่เรา build
```

---

## สรุปคำสั่ง

| คำสั่ง | ทำอะไร |
|---|---|
| `docker compose up -d` | สร้างและรัน service ใน compose.yaml แบบเบื้องหลัง (ส่วนหลัก = db) |
| `docker compose ps` | ดูสถานะ container ของโปรเจกต์ |
| `docker compose logs -f db` | ดู log ของ db ต่อเนื่อง (Ctrl+C ออก) |
| `npm run dev` (ในโฟลเดอร์ api) | รัน backend ในเครื่องเรา แก้โค้ดแล้ว restart เอง |
| `docker compose --profile full up -d --build` | ขั้นเสริม: build image ของ api แล้วรันใน Docker ด้วย |
| `docker compose down` | ลบ container + network (volume ยังอยู่) |
| `docker compose down -v` | ลบ volume ด้วย ข้อมูลหาย |
| `docker exec -it workshop-db psql -U workshop -d todo_app` | เข้า psql ใน container |

## โครงสร้างไฟล์

```
docker-workshop/
├─ compose.yaml     ใบสั่งงาน: service db (+ api เป็นตัวเลือก profile full)
├─ .env.example     ตัวอย่างค่า user/password/database
├─ db/init.sql      สร้างตาราง + ข้อมูลตัวอย่าง (รันครั้งแรกครั้งเดียว)
├─ docs/images/     รูปประกอบคู่มือ (icons: svgl / devicon / Lucide)
└─ api/
   ├─ Dockerfile    สูตรสร้าง image ของ backend (ใช้ในขั้นเสริม)
   ├─ package.json  npm run dev (watch) / npm start อ่านค่าจาก ../.env
   └─ index.js      GET /, GET /todos, POST /todos
```

## โจทย์ต่อยอด (ลองทำเอง)

1. เพิ่ม endpoint `PATCH /todos/:id` เพื่อติ๊ก done (กด Save แล้ว server restart เอง) แล้วดูผลใน DBeaver
2. เปลี่ยนพอร์ตของ Postgres ฝั่งเครื่องเราเป็น 5433 (แก้ `DB_PORT` ใน `.env`) แล้วให้ทั้ง DBeaver และ backend ยังต่อได้
3. เพิ่ม service `adminer` (image: `adminer`, ports `8080:8080`) แล้วลองต่อ db ผ่านเว็บแทน DBeaver ใช้ Server = `db`
