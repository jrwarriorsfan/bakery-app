// Run: node scripts/check-social.mjs
import assert from 'node:assert/strict'
import { profileUrl, dialable } from '../src/social.js'

assert.equal(profileUrl('instagram', ' @maria.bakes_1 '), 'https://www.instagram.com/maria.bakes_1')
assert.equal(profileUrl('facebook', 'maria.lopez.5'), 'https://www.facebook.com/maria.lopez.5')
assert.equal(profileUrl('instagram', 'instagram.com/maria?igsh=abc'), 'https://instagram.com/maria?igsh=abc')
assert.equal(profileUrl('facebook', 'https://www.facebook.com/profile.php?id=100'), 'https://www.facebook.com/profile.php?id=100')
assert.equal(profileUrl('facebook', 'http://m.facebook.com/share/1AbC/'), 'https://m.facebook.com/share/1AbC/')
for (const bad of ['', null, 'Maria Lopez', 'javascript:alert(1)', 'https://evil.com/instagram.com/x', 'https://instagram.com.evil.com/x', 'https://notinstagram.com/x', 'instagram.com', 'https://facebook.com/maria'])
  assert.equal(profileUrl('instagram', bad), null, String(bad))
assert.equal(dialable('+1 (555) 555-0192'), '+15555550192')
assert.equal(dialable('ask her sister'), '')
assert.equal(dialable(null), '')
console.log('social: all checks pass')
