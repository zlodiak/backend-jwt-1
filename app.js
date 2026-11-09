const express = require('express');
const Piscina = require('piscina');

const workerPool = new Piscina({
  filename: __dirname + '/worker.js',
  threads: 4,
  concurrentTasks: 4
});

const app = express();

app.get("/nb", (req, res)=>{
    res.status(200).send('nb');
})

app.get('/blocking', async (req, res) => {
  const result = await workerPool.run({ part: 0, threads: 4 });  
  res.status(200).send(result);
});


app.listen(3000, () => {
    console.log('start listening 3000 port');
});