import test from 'node:test';
import assert from 'node:assert/strict';
import { isCreatorEmail, isCreatorProfile, CREATOR_EMAIL } from './creatorAuth.js';

test('isCreatorEmail accurately matches markklenttasitorno@gmail.com with casing and whitespace variance', () => {
  assert.equal(isCreatorEmail('markklenttasitorno@gmail.com'), true);
  assert.equal(isCreatorEmail('MarkKlentTasitorno@gmail.com'), true);
  assert.equal(isCreatorEmail('  markklenttasitorno@gmail.com  '), true);
  assert.equal(isCreatorEmail('MARKKELNTTASITORNO@GMAIL.COM'), false); // typo in spelling
  assert.equal(isCreatorEmail('MARKKLEntTasitorno@Gmail.com'), true);
});

test('isCreatorEmail rejects other accounts and invalid inputs', () => {
  assert.equal(isCreatorEmail('anotheruser@gmail.com'), false);
  assert.equal(isCreatorEmail('mark@gmail.com'), false);
  assert.equal(isCreatorEmail(''), false);
  assert.equal(isCreatorEmail(null), false);
  assert.equal(isCreatorEmail(undefined), false);
});

test('isCreatorProfile requires both authentication and creator email', () => {
  assert.equal(
    isCreatorProfile({
      email: 'markklenttasitorno@gmail.com',
      isGmailAuthenticated: true,
    }),
    true
  );

  // Authenticated, but different email
  assert.equal(
    isCreatorProfile({
      email: 'guest@gmail.com',
      isGmailAuthenticated: true,
    }),
    false
  );

  // Unauthenticated with creator email (e.g. typing email without auth)
  assert.equal(
    isCreatorProfile({
      email: 'markklenttasitorno@gmail.com',
      isGmailAuthenticated: false,
    }),
    false
  );

  // Null profile
  assert.equal(isCreatorProfile(null), false);
  assert.equal(isCreatorProfile(undefined), false);
});
