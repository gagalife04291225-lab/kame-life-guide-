// Classify a Creators API failure without ever surfacing secrets.
//
// The refresh job used to throw 'HTTP 403' and cancel the body, so the one field
// that says WHY a 403 happened — Amazon's `reason` — was discarded. Amazon
// documents the exception types and reason codes, so we can read just those two
// enumerated fields and report a category. Nothing else from the response is
// read, kept or printed: no message text, no token, no credential, no raw body.
//
// Source: https://affiliate.amazon.co.jp/creatorsapi/docs/en-us/troubleshooting/error-codes-and-messages

const TYPES = Object.freeze([
  'UnauthorizedException', 'ValidationException', 'AccessDeniedException',
  'ResourceNotFoundException', 'ThrottleException', 'InternalServerException',
]);

// Only these reason codes are documented. Anything else is reported as 'unlisted'
// so a future code name cannot smuggle text into the log.
const REASONS = Object.freeze({
  UnauthorizedException: ['TokenExpired', 'InvalidToken', 'InvalidIssuer', 'MissingClaim',
    'MissingKeyId', 'UnsupportedClient', 'InvalidClient', 'MissingCredential', 'Other'],
  ValidationException: ['UnknownOperation', 'CannotParse', 'FieldValidationFailed',
    'InvalidAssociate', 'InvalidPartnerTag', 'Other'],
  AccessDeniedException: ['AssociateNotEligible', 'AuthorizationFailed', 'Other'],
});

// What the owner has to act on, and where.
const ACTIONS = Object.freeze({
  'AccessDeniedException/AssociateNotEligible':
    ['eligibility', 'Associates account does not meet the Creators API eligibility bar (10 qualified sales in the trailing 30 days). Check Reports, last 30 days, shipped items.'],
  'AccessDeniedException/AuthorizationFailed':
    ['authorization', 'The operation is not authorized for this application. Check Tools > Creators API: application exists, a credential is issued, and its Version matches the stored one.'],
  'AccessDeniedException/Other':
    ['access_other', 'Access denied for an undocumented reason. Open an Associates Contact Us case.'],
  'ValidationException/InvalidPartnerTag':
    ['partner_tag', 'The partner tag is not mapped to the store behind this credential. Check Manage Tracking IDs and which store the application belongs to.'],
  'ValidationException/InvalidAssociate':
    ['partner_tag', 'The credential is not linked to the partner tag for this marketplace.'],
  'ThrottleException/':
    ['throttle', 'Rate limit. Initial allowance is 1 TPS / 8640 TPD; one getItems call is one transaction regardless of how many ASINs it carries.'],
});

const DEFAULTS = Object.freeze({
  UnauthorizedException: ['token', 'The bearer token was rejected. Re-fetch a token; if it keeps failing, the credential itself is the problem.'],
  ValidationException: ['validation', 'The request body was rejected. Check the operation name, fields and payload shape.'],
  AccessDeniedException: ['access_other', 'Access denied. Read the reason code against the eligibility and authorization checks.'],
  ResourceNotFoundException: ['not_found', 'The requested resource does not exist.'],
  ThrottleException: ['throttle', 'Rate limit; back off and retry.'],
  InternalServerException: ['server', 'Amazon-side error; retry with backoff.'],
});

const BY_STATUS = Object.freeze({
  401: 'token', 400: 'validation', 403: 'access_other', 404: 'not_found', 429: 'throttle', 500: 'server',
});

/**
 * @param {number} status HTTP status of the failed call.
 * @param {string} bodyText Raw response body. Never returned or logged.
 * @returns {{status:number,type:string,reason:string,category:string,action:string}}
 */
export function classifyCreatorsError(status, bodyText) {
  let type = 'unreadable', reason = '';
  try {
    const parsed = JSON.parse(String(bodyText ?? ''));
    if (parsed && typeof parsed === 'object') {
      type = TYPES.includes(parsed.type) ? parsed.type : (parsed.type == null ? 'absent' : 'unlisted');
      const allowed = REASONS[type] || [];
      reason = allowed.includes(parsed.reason) ? parsed.reason : (parsed.reason == null ? '' : 'unlisted');
    }
  } catch { type = 'unreadable'; }
  const [category, action] = ACTIONS[type + '/' + reason]
    || DEFAULTS[type]
    || [BY_STATUS[status] || 'other', 'No documented reason was returned. Classify from the HTTP status and the console checks.'];
  return { status, type, reason, category, action };
}

/** One safe log line. Contains only enumerated values and fixed English text. */
export function describeCreatorsError(status, bodyText) {
  const r = classifyCreatorsError(status, bodyText);
  return `CREATORS_API_ERROR status=${r.status} type=${r.type} reason=${r.reason || '(none)'} category=${r.category} :: ${r.action}`;
}
