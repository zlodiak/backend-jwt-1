import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 12;

const UserSchema = new mongoose.Schema({
  login: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  role: { type: String, required: true }
});

const User = mongoose.model('User', UserSchema);

async function seedUsers() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Подключено к MongoDB');

    const plainUsers = [
      { login: 'admin', password: 'admin123', role: 'admin' },
      { login: 'editor', password: 'edit123', role: 'editor' },
      { login: 'viewer', password: 'view123', role: 'viewer' }
    ];

    await mongoose.connection.db.dropCollection('users');
    console.log('Коллекция users удалена');

    let created = 0;
    let skipped = 0;

    for (const u of plainUsers) {
      const passwordHash = await bcrypt.hash(u.password, SALT_ROUNDS);
      const existing = await User.findOne({ login: u.login });

      if (existing) {
        console.log(`  пропущен (уже существует): ${u.login}`);
        skipped++;
      } else {
        await User.create({ login: u.login, passwordHash, role: u.role });
        console.log(`  создан: ${u.login} | ${u.role}`);
        created++;
      }
    }

    console.log(`Итого: создано ${created}, пропущено ${skipped}`);

    await mongoose.connection.close();
    console.log('Соединение закрыто');
  } catch (err) {
    console.error('Ошибка:', err);
    process.exit(1);
  }
}

seedUsers();
