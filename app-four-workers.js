const express = require('express');
const { Worker } = require('worker_threads');

const app = express();
const THREAD_COUNT = 4;

app.get('/non-blocking', (req, res) => {
    res.status(200).send('non blocking page content 2');
});

function createWorker() {
    return new Promise((resolve, reject) => {
        const worker = new Worker('./index-four-workers.js', {
            workerData: { thread_count: THREAD_COUNT }
        });

        worker.on('message', (data) => {
            resolve(data);
        });

        worker.on('error', (error) => {
            reject(error);
        });        
    }) 
}

app.get('/blocking', async (req, res) => {
   const workerPromises = [];

   for (let i = 0; i < THREAD_COUNT; i++ ) {
    workerPromises.push(createWorker());
   }

   const thread_results = await Promise.all(workerPromises);
   const total = thread_results[0] + 
                thread_results[1] + 
                thread_results[2] + 
                thread_results[3];
   res.status(200).send(`result: ${total}`);
});


app.listen(3000, () => {
    console.log('start listening 3000 port');
});