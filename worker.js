module.exports = function(options) {
    const { part, threads } = options || {};
    const itemsPerPart = Math.ceil(200_000_000_000 / threads);
    const start = part * itemsPerPart;
    const end = Math.min(start + itemsPerPart, 200_000_000_000);

    let counter = 0;
    for (let i = start; i < end; i++) {
        counter++;
    }

    return counter;
};