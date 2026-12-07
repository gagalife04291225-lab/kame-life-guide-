import assert from 'node:assert/strict';

export function reviewedMarshTurtleOrigin(previous) {
  const oldText = 'CITES II種のため国内CBの取引証明書確認が必要。';
  assert.equal(previous.split(oldText).length, 2);
  return previous.replace(oldText, '迎える前に、繁殖地や輸入の経緯を販売店に確認してください。');
}
