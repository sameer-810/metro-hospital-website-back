'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const fields = require('./contentFields.json');

const file = path.resolve(process.env.CONTENT_FILE || path.join(__dirname, '../data/site-content.json'));
let writes = Promise.resolve();

async function readPublished() {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

function publish(key, value, previousValue) {
  const task = writes.then(async () => {
    const published = await readPublished();
    const current = published[key] ?? fields[key].value;
    if (current !== previousValue && current !== value) {
      throw Object.assign(new Error('This field has changed. Reload the published text before editing again.'), { status: 409 });
    }
    if (value === fields[key].value) delete published[key];
    else published[key] = value;
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file + '.tmp', JSON.stringify(published, null, 2), 'utf8');
    await fs.rename(file + '.tmp', file);
  });
  writes = task.catch(() => {});
  return task;
}

module.exports = { fields, publish, readPublished };
