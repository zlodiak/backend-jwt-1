import express from 'express';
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

const app = express();

app.get("/nb", (req, res)=>{
    res.status(200).send('nb');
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


app.listen(3000, () => {
    console.log('start listening 3000 port', process.pid);
});
