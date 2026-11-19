import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

import express from 'express';
import rateLimit from 'express-rate-limit';
import Piscina from 'piscina';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import jwt from 'jsonwebtoken';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const workerPool = new Piscina({
  filename: join(__dirname, 'worker.js'),
  threads: 4,
  concurrentTasks: 4
});

const limiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 минута
  max: 5, // Лимит 5 запросов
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


const allowedOrigin = '*';

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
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


app.post("/login", (req, res)=>{
  console.log('login', req.body.login);
  console.log('password', req.body.password);

  if (req.body.login === '1' && req.body.password === '2') {
    console.log('authorized!')

    const payload = {
      userId: 'user.id',
      role: 'user.role',
    };

    const token = jwt.sign(payload, process.env.SECRET_KEY, { expiresIn: '1h' });

    res.status(200).type('json').send({ token: token });
  } else {
    console.log('NOT authorized!')
    res.status(404).send('auth NOT ok');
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
  console.log('token---', token);

  if (!token) {
    return res.status(401).json({ message: 'Некорректный формат токена' });
  }

  try {
    const decoded = jwt.verify(token, process.env.SECRET_KEY);
    console.log('decoded', decoded);      
    next();
  } catch(e) {
    res.status(401).type('json').send({ message: 'no access' });
  }



});

  app.get('/area1', (req, res) => {
    res.status(200).type('json').send({ message: 'area1 page is confidential' });
  });




const PORT = 3000;
const HOST = '127.0.0.2';

app.listen(PORT, HOST, () => {
  console.log(`Express слушает только ${HOST}:${PORT}`);
});
