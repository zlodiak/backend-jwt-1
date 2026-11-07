const express = require('express');
const { Worker } = require('worker_threads');

const app = express();

app.get('/non-blocking', (req, res) => {
    res.status(200).send('non blocking page content 2');
});

app.get('/blocking', async (req, res) => {
    const worker= new Worker('./worker.js');
    
    worker.on('message', (data) => {
        return res.status(200).send(`result: ${data}`)
    });

    worker.on('error', (error) => {
        return res.status(200).send(`error: ${error}`)
    });    
});


app.listen(3000, () => {
    console.log('start listening 3000 port');
});