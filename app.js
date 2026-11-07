const express = require('express');

const app = express();

app.get('/non-blocking', (req, res) => {
    res.status(200).send('non blocking page');
});

app.listen(3000, () => {
    console.log('start listening 3000 port');
});