#!/usr/bin/env node
'use strict';

/**
 * Утилита: спрашивает пароль и печатает bcrypt-хэш.
 * Использование:   npm run hash
 * Полученный хэш вставить в .env как ADMIN_PASS_HASH.
 */

const readline = require('readline');
const bcrypt = require('bcryptjs');

function askHidden(prompt) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;

    process.stdout.write(prompt);
    if (stdin.isTTY) stdin.setRawMode(true);

    let value = '';
    const onData = (chunk) => {
      const str = chunk.toString('utf8');
      for (const ch of str) {
        if (ch === '\n' || ch === '\r' || ch === '') {
          if (stdin.isTTY) stdin.setRawMode(wasRaw || false);
          stdin.removeListener('data', onData);
          process.stdout.write('\n');
          rl.close();
          return resolve(value);
        } else if (ch === '') { // Ctrl+C
          process.stdout.write('\n');
          process.exit(130);
        } else if (ch === '' || ch === '') { // Backspace
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else {
          value += ch;
          process.stdout.write('*');
        }
      }
    };
    stdin.on('data', onData);
  });
}

(async () => {
  try {
    const pass1 = await askHidden('Пароль: ');
    if (!pass1 || pass1.length < 6) {
      console.error('Пароль слишком короткий (минимум 6 символов).');
      process.exit(1);
    }
    const pass2 = await askHidden('Повторите: ');
    if (pass1 !== pass2) {
      console.error('Пароли не совпадают.');
      process.exit(1);
    }
    const hash = bcrypt.hashSync(pass1, 12);
    console.log('\nADMIN_PASS_HASH=' + hash);
    console.log('\nСкопируйте строку выше в файл .env');
  } catch (err) {
    console.error('Ошибка:', err.message);
    process.exit(1);
  }
})();
