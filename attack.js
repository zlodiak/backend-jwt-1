async function attack() {
  for (let i = 1; i <= 20; i++) {
    try {
      const res = await fetch('http://localhost:3000/');
      console.log(`Запрос ${i}: Статус ${res.status}`);
    } catch (err) {
      console.error(`Запрос ${i}: Ошибка`, err.message);
    }
  }
}
attack();
