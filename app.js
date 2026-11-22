import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

import express from 'express';
import jwt from 'jsonwebtoken';
import Redis from 'ioredis';

const PORT = 3000;
const redis = new Redis();
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const user = {
  userId: '1',
  role:'admin'
}

app.get('/admin/clear-redis', (req, res) => {
  redis.flushall()
    .then(() => {
      res.status(200).json({ message: 'Redis полностью очищен' });
    })
    .catch((e) => {
      res.status(500).json({ error: e.message });
    });
});


app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

app.get("/", (req, res)=>{
  return res.status(200).json({ message: 'всем привет' });
})

app.get('/debug/redis', async (req, res) => {
  try {
    const keys = await redis.keys('*');
    const dump = {};
    for (const key of keys) {
      const value = await redis.get(key);
      dump[key] = value;
    }
    res.json(dump);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/login", (req, res) => {
  if (req.body.login === '1' && req.body.password === '2') {
    const { accessToken, refreshToken } = generateTokens(user);
    console.log('tokens are generated:');
    console.log('accessToken:', accessToken);
    console.log('refreshToken:', refreshToken);
    redis.set(refreshToken, user.userId, 'EX', 7 * 24 * 60 * 60);
    
    res.status(200).type('json').send({ accessToken, refreshToken });
  } else {
    console.log('auth NOT ok')
    res.status(404).send('auth NOT ok');
  }
});

app.post("/refresh-token", async (req, res) => {
  try {
    const refreshToken_ = req.body.refreshToken;
    console.log('refreshToken_', refreshToken_);

    if (!refreshToken_) {
      return res.status(401).json({ message: 'Refresh токен отсутствует' });
    }

    // Проверяем наличие в Redis
    const storedUserId = await redis.get(refreshToken_);
    console.log('storedUserId:', storedUserId);  // ← добавь это

    if (!storedUserId) {
      return res.status(401).json({ message: 'Refresh токен недействителен' });
    }

    const decodedRefresh = jwt.verify(refreshToken_, process.env.SECRET_REFRESH);
    console.log('____decodedRefresh: ', decodedRefresh);

    if (decodedRefresh.exp && decodedRefresh.exp < Math.floor(Date.now() / 1000)) {
      return res.status(401).json({ message: 'Время жизни refresh токена истекло' });
    }

    await redis.del(refreshToken_);

    const user = { userId: decodedRefresh.userId, role: decodedRefresh.role };
    const { accessToken, refreshToken } = generateTokens(user);  
    console.log('__---__gen pair:', accessToken);
    console.log('__---__gen pair:', refreshToken);

    redis.set(refreshToken, decodedRefresh.userId, 'EX', 7 * 24 * 60 * 60);

    return res.json({ accessToken, refreshToken });    
  } catch(e) {
    return res.status(403).json({ message: 'Невалидный или истёкший refresh токен' });
  }
});

app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Токен не предоставлен или неверный формат' });
  }

  const token = authHeader.slice(7);
  console.log('===token===', token);

  if (!token || token === 'undefined') {
    console.log('-----------token is undefuned');
    return res.status(401).json({ message: 'Отсутствует accessToken' });
  }

  console.log('-=-=-=-')
  next();

  // try {
  //   const decodedAccessToken = jwt.verify(token, process.env.SECRET_ACCESS);

  //   console.log('===decodedAccessToken===', decodedAccessToken);
    
  //   if (decodedAccessToken.exp && decodedAccessToken.exp < Math.floor(Date.now() / 1000)) {
  //     return res.status(401).json({ message: 'Время жизни accessToken истекло' });
  //   }
    
  //   next();
  // } catch(e) {
  //   res.status(401).type('json').send({ message: 'no access ' + e });
  // }
});

app.get('/area1', (req, res) => {
  res.status(200).type('json').send({ message: 'area1 page is available' });
});

app.listen(PORT, () => {
  console.log(`Express слушает только :${PORT}`);
});

function generateTokens(user) {
  const accessToken = jwt.sign(user, process.env.SECRET_ACCESS, { expiresIn: '1h' });
  const refreshToken = jwt.sign(user, process.env.SECRET_REFRESH, { expiresIn: '7d' });
  return { accessToken, refreshToken };
}
