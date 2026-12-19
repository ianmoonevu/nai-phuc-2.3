import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHref, escapeCsvCell } from '../src/lib/urlSafety.ts';

test('sanitizeHref allows safe schemes and relative paths while blocking dangerous ones', () => {
  assert.equal(sanitizeHref('https://hokimetal.vn/docs'), 'https://hokimetal.vn/docs');
  assert.equal(sanitizeHref('http://example.com'), 'http://example.com/');
  assert.equal(sanitizeHref('mailto:engineering@hoki-fiber.com'), 'mailto:engineering@hoki-fiber.com');
  assert.equal(sanitizeHref('tel:+84916576156'), 'tel:+84916576156');
  assert.equal(sanitizeHref('/products'), '/products');
  assert.equal(sanitizeHref('#section'), '#section');

  assert.equal(sanitizeHref('javascript:alert(1)'), '');
  assert.equal(sanitizeHref('  JaVaScRiPt:alert(1)'), '');
  assert.equal(sanitizeHref('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeHref('vbscript:msgbox(1)'), '');
  assert.equal(sanitizeHref('//evil.example/path'), '');
  assert.equal(sanitizeHref('javascript:alert(1)', 'https://hokimetal.vn'), 'https://hokimetal.vn');
});

test('escapeCsvCell neutralizes spreadsheet formula injection and escapes quotes', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+1+1'), `"'` + `+1+1"`);
  assert.equal(escapeCsvCell('-2+3'), `"'` + `-2+3"`);
  assert.equal(escapeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(escapeCsvCell('Hello, "HOKI"'), `"Hello, ""HOKI"""`);
  assert.equal(escapeCsvCell(null), '""');
});
