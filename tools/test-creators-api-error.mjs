import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyCreatorsError, describeCreatorsError } from '../scripts/creators-api-error.mjs';

// Payloads copied from Amazon's documented examples.
const cases = [
  [403, { type: 'AccessDeniedException', reason: 'AssociateNotEligible',
          message: 'Your account does not currently meet the eligibility requirements.' }, 'eligibility'],
  [403, { type: 'AccessDeniedException', reason: 'AuthorizationFailed',
          message: 'Authorization check failed for the requested operation.' }, 'authorization'],
  [403, { type: 'AccessDeniedException', reason: 'Other', message: 'Varies.' }, 'access_other'],
  [400, { type: 'ValidationException', reason: 'InvalidPartnerTag',
          message: 'Partner tag in the request is invalid or is not mapped to the store associated with your credential.' }, 'partner_tag'],
  [400, { type: 'ValidationException', reason: 'InvalidAssociate',
          message: 'Your credential is not linked to the partner tag in the request for the given Marketplace.' }, 'partner_tag'],
  [400, { type: 'ValidationException', reason: 'CannotParse', message: 'Unable to parse the request payload.' }, 'validation'],
  [401, { type: 'UnauthorizedException', reason: 'TokenExpired', message: 'Authentication token has expired.' }, 'token'],
  [401, { type: 'UnauthorizedException', reason: 'MissingCredential', message: 'Missing authentication credentials.' }, 'token'],
  [429, { type: 'ThrottleException', message: 'The request was denied due to request throttling.', retryAfterSeconds: 30 }, 'throttle'],
  [500, { type: 'InternalServerException', message: 'Unexpected error.' }, 'server'],
];
for (const [status, body, category] of cases) {
  const out = classifyCreatorsError(status, JSON.stringify(body));
  assert.equal(out.category, category, `${body.type}/${body.reason ?? ''} -> ${category}`);
  assert.equal(out.type, body.type);
  assert.equal(out.reason, body.reason ?? '');
}

// The 403 we actually observed, before the reason was ever captured.
assert.equal(classifyCreatorsError(403, '').category, 'access_other');
assert.equal(classifyCreatorsError(403, '').type, 'unreadable');
assert.equal(classifyCreatorsError(403, 'AccessDenied').type, 'unreadable');

// Unknown codes are flattened rather than echoed.
const invented = classifyCreatorsError(403, JSON.stringify({ type: 'BrandNewException', reason: 'SomethingElse' }));
assert.equal(invented.type, 'unlisted');
assert.equal(invented.reason, 'unlisted', 'an undocumented reason is flattened, never echoed');
assert.equal(invented.category, 'access_other');
const unlistedReason = classifyCreatorsError(403, JSON.stringify({ type: 'AccessDeniedException', reason: 'NewCode' }));
assert.equal(unlistedReason.reason, 'unlisted');

// Nothing from the response body can reach the log line.
const secrets = ['Atza|SECRET-TOKEN', 'amzn1.application-oa2-client.ID', 'kamelife090e-22', 'my-secret-value'];
const hostile = JSON.stringify({
  type: 'AccessDeniedException', reason: 'AssociateNotEligible',
  message: secrets.join(' '), token: secrets[0], partnerTag: secrets[2], extra: secrets[3],
});
const line = describeCreatorsError(403, hostile);
for (const secret of secrets) assert.ok(!line.includes(secret), 'log line must not echo ' + secret);
assert.ok(!line.includes('|'), 'log line must not carry body text');
assert.match(line, /^CREATORS_API_ERROR status=403 type=AccessDeniedException reason=AssociateNotEligible category=eligibility :: /);

// Malformed and hostile inputs must not throw.
for (const bad of [undefined, null, '', '{', '[]', '"text"', '0', JSON.stringify({ type: 1, reason: {} })]) {
  assert.doesNotThrow(() => describeCreatorsError(403, bad));
}

// The classifier itself must not read credentials from the environment.
const source = readFileSync(new URL('../scripts/creators-api-error.mjs', import.meta.url), 'utf8');
assert.ok(!/process\.env/.test(source), 'classifier must not touch process.env');
assert.ok(!/AMAZON_|SIGNING_KEY|access_token/.test(source), 'classifier must not name credential fields');

console.log('Creators API error classification:', cases.length + 8, 'checks PASS');
