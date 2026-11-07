const express = require('express');
const Piscina = require('piscina');

const workerPool = new Piscina({
  filename: __dirname + '/worker.js'
});

const app = express();

app.get('/non-blocking', (req, res) => {
    res.status(200).send('non blocking page content 2');
});

app.get('/blocking', async (req, res) => {
  const result = await workerPool.run();
  console.log(result);  // Prints 10   
  res.status(200).send(result);
});


app.listen(3000, () => {
    console.log('start listening 3000 port');
});