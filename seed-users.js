import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true },
  role: { type: String, required: true }
});

const User = mongoose.model('User', UserSchema);

async function seedUsers() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Подключено к MongoDB');

    const users = [
      { userId: 'user1', role: 'admin' },
      { userId: 'user2', role: 'editor' },
      { userId: 'user3', role: 'viewer' }
    ];

    await User.deleteMany({});
    console.log('Коллекция users очищена');

    const inserted = await User.insertMany(users);
    console.log(`Добавлено ${inserted.length} пользователей:`);
    inserted.forEach(u => console.log(`  - ${u.userId} | ${u.role}`));

    await mongoose.connection.close();
    console.log('Соединение закрыто');
  } catch (err) {
    console.error('Ошибка:', err);
    process.exit(1);
  }
}

seedUsers();
