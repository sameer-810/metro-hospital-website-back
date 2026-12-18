'use strict';

require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });
const { createAccount } = require('./src/models/staffAccounts');
const password = require('node:crypto').randomBytes(18).toString('base64url');
const username = process.argv[2];
createAccount(username, password).then(() => {
  console.log('Username:', username);
  console.log('Password:', password);
}).catch(error => {
  console.error(error.code === 'EEXIST' ? 'That staff account already exists.' : error.message);
  process.exitCode = 1;
});
