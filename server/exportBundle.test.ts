import test from 'node:test';
import assert from 'node:assert/strict';
import { isCreatorEmail } from '../src/utils/creatorAuth.js';

test('export bundle gate denies non-creator requests', () => {
  const unauthorizedEmails = [
    '',
    'random@example.com',
    'mark@gmail.com',
    'tasitorno@gmail.com',
    'markklent@gmail.com',
  ];

  for (const email of unauthorizedEmails) {
    assert.equal(isCreatorEmail(email), false);
  }
});

test('export bundle gate allows markklenttasitorno@gmail.com', () => {
  assert.equal(isCreatorEmail('markklenttasitorno@gmail.com'), true);
  assert.equal(isCreatorEmail('MARKKLEntTasitorno@GMAIL.COM'), true);
  assert.equal(isCreatorEmail('  markklenttasitorno@gmail.com  '), true);
});
