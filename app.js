const express = require('express');

const app = express();

app.get('/non-blocking', (req, res) => {
    res.status(200).send('non blocking page content 2');
});

app.get('/blocking', async (req, res) => {
    let counter = 0;
    for (let i = 0; i < 20_000_000_000; i++) {
        counter++;
    }
    res.status(200).send('blocking result is:', counter);
});


app.listen(3000, () => {
    console.log('start listening 3000 port');
});