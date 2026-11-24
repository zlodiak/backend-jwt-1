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
  console.log('user', user);
  if (req.body.login === '1' && req.body.password === '2') {
    const { accessToken, refreshToken } = generateTokens(user);
    redis.set("refresh_tokens:" + refreshToken, refreshToken, 'EX', 7 * 24 * 60 * 60);
    res.status(200).type('json').send({ accessToken, refreshToken });
  } else {
    res.status(404).send('auth NOT ok');
  }
});

app.post("/refresh-token", async (req, res) => {
  try {
    const refreshToken_ = req.body.refreshToken;
    if (!refreshToken_) {
      return res.status(401).json({ message: 'Refresh токен отсутствует' });
    }

    // Получаем токен из белого списка в Redis
    const storedToken = await redis.get("refresh_tokens:" + refreshToken_);
    if (!storedToken) {
      return res.status(401).json({ message: 'Refresh токен недействителен' });
    }

    // Сравниваем полученный токен с хранимым в Redis
    if (storedToken !== refreshToken_) {
      return res.status(403).json({ message: 'Refresh токен уже был использован' });
    }

    const decodedRefresh = jwt.verify(refreshToken_, process.env.SECRET_REFRESH);
    if (decodedRefresh.exp && decodedRefresh.exp < Math.floor(Date.now() / 1000)) {
      return res.status(401).json({ message: 'Время жизни refresh токена истекло' });
    }

    const user = { userId: decodedRefresh.userId, role: decodedRefresh.role };
    const { accessToken, refreshToken } = generateTokens(user);

    // Удаляем старый токен из белого списка и добавляем новый
    await redis.del("refresh_tokens:" + refreshToken_);
    await redis.set("refresh_tokens:" + refreshToken, refreshToken, 'EX', 7 * 24 * 60 * 60);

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
  if (!token || token === 'undefined') {
    return res.status(401).json({ message: 'Отсутствует accessToken' });
  }

  try {
    const decodedAccessToken = jwt.verify(token, process.env.SECRET_ACCESS);
    if (decodedAccessToken.exp && decodedAccessToken.exp < Math.floor(Date.now() / 1000)) {
      return res.status(401).json({ message: 'Время жизни accessToken истекло' });
    }

    if (!decodedAccessToken.userId === user.userId || !decodedAccessToken.role === user.role) {
      return res.status(401).json({ message: 'не верный токен' });
    }
    
    next();
  } catch(e) {
    res.status(401).type('json').send({ message: 'no access ' + e });
  }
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
