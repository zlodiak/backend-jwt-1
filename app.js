import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

import express from 'express';
import rateLimit from 'express-rate-limit';
import Piscina from 'piscina';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import jwt from 'jsonwebtoken';
import Redis from 'ioredis';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const redis = new Redis();

const workerPool = new Piscina({
  filename: join(__dirname, 'worker.js'),
  threads: 4,
  concurrentTasks: 4
});

const limiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 минута
  max: 500, // Лимит 5 запросов
  message: 'Слишком много запросов, попробуйте позже.',
  standardHeaders: true,
  legacyHeaders: false,
});

const app = express();

app.set('trust proxy', 'loopback');

let tasks = [];

app.use(limiter);

app.use(express.json());

app.use(express.urlencoded({ extended: true }));


app.use((req, res, next) => {
  const origin = req.headers.origin;
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

app.use((req, res, next) => {
  const startTime = Date.now();
  
  // Ставим таймер на полное чтение тела запроса (например, при загрузке форм или JSON)
  const bodyTimer = setTimeout(() => {
    if (!req.complete) {
      console.warn(`[Slow POST Alert] Долгая передача тела от IP: ${req.ip} на роут ${req.originalUrl}`);
      req.destroy();
    }
  }, 10000); // 10 секунд на передачу тела

  // Очищаем таймер, когда запрос прочитан или закрыт
  req.on('end', () => clearTimeout(bodyTimer));
  req.on('close', () => clearTimeout(bodyTimer));

  next();
});


app.post("/login", (req, res) => {
  if (req.body.login === '1' && req.body.password === '2') {
    const { accessToken, refreshToken } = generateTokens({
      userId: 'user.id',
      role: 'user.role',
    });
    
    // Сохраняем refreshToken в Redis с TTL = 7 дней
    redis.set(refreshToken, 'user.id', 'EX', 7 * 24 * 60 * 60);
    
    res.status(200).type('json').send({ accessToken, refreshToken });
  } else {
    console.log('auth NOT ok')
    res.status(404).send('auth NOT ok');
  }
});

app.post("/refresh-token", (req, res) => {
  try {
    const refreshToken_ = req.body.refreshToken;
    console.log('refreshToken_', refreshToken_);

    if (!refreshToken_) {
      return res.status(401).json({ message: 'Refresh токен отсутствует' });
    }

    // Проверяем наличие в Redis
    const storedUserId = redis.get(refreshToken_);
    if (!storedUserId) {
      return res.status(401).json({ message: 'Refresh токен недействителен' });
    }

    const decodedRefresh = jwt.verify(refreshToken_, process.env.SECRET_REFRESH);

    if (decodedRefresh.exp && decodedRefresh.exp < Math.floor(Date.now() / 1000)) {
      return res.status(401).json({ message: 'Время жизни refresh токена истекло' });
    }

    // Удаляем старый токен — один раз использовать
    redis.del(refreshToken_);

    const payload = { id: decodedRefresh.id, role: decodedRefresh.role };
    const { accessToken, refreshToken } = generateTokens(payload);  

    // Сохраняем новый токен
    redis.set(refreshToken, decodedRefresh.id, 'EX', 7 * 24 * 60 * 60);

    return res.json({ accessToken, refreshToken });    
  } catch(e) {
    return res.status(403).json({ message: 'Невалидный или истёкший refresh токен' });
  }
});

app.get("/", (req, res)=>{
    tasks.push(function() {
        return req.headers;
    });

    const hugeArray = new Array(100).fill(req);

    req.user = {
      id: 1,
      username: 'uuuserrr',
      badObject: req,
      hugeArray
    }

    setTimeout(() => {
      res.status(200).send('/');
    }, 0);
})

app.get("/nb", (req, res)=>{
    console.log('node touch');
    res.status(200).send('nb ok');
})

app.get("/heavy", (req, res)=>{
  let total = 0;
  for (let i = 0; i < 50_000_000; i++) {
    total++;
  }
  res.status(200).send(`result of heavy is: ${total}`);
})

app.get('/blocking', async (req, res) => {
  const result = await workerPool.run({ part: 0, threads: 4 });  
  res.status(200).send(result);
});

app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Токен не предоставлен или неверный формат' });
  }

  const token = authHeader.slice(7);

  try {
    const decoded = jwt.verify(token, process.env.SECRET_ACCESS);
    
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) {
      return res.status(401).json({ message: 'Время жизни accessToken истекло' });
    }
    
    next();
  } catch(e) {
    console.log(e)
    res.status(401).type('json').send({ message: 'no access ' + e });
  }
});

app.get('/area1', (req, res) => {
  res.status(200).type('json').send({ message: 'area1 page is confidential' });
});


const PORT = 3000;
const HOST = '127.0.0.2';

app.listen(PORT, () => {
  console.log(`Express слушает только :${PORT}`);
});

function generateTokens(payload) {
  const accessToken = jwt.sign(payload, process.env.SECRET_ACCESS, { expiresIn: '1h' });
  const refreshToken = jwt.sign(payload, process.env.SECRET_REFRESH, { expiresIn: '7d' });
  return { accessToken, refreshToken };
}
