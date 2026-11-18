import express from 'express';
import rateLimit from 'express-rate-limit';
import Piscina from 'piscina';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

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




const PORT = 3000;
const HOST = '127.0.0.2';

app.listen(PORT, HOST, () => {
  console.log(`Express слушает только ${HOST}:${PORT}`);
});
