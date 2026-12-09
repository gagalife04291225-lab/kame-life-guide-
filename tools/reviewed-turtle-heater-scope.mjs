/* Reviewed manufacturer-use restriction; narrowly extend frozen safety baselines.
 * GEX HeatNavi 160/220: manual https://product.gex-fp.co.jp/p_manuals/1330/2025_HEAT%20NAVI_manual.pdf
 * GEX NaviPack 300: https://product.gex-fp.co.jp/fish/?cid=351&id=1260&m=ProductListDetail
 */
export const HELD_HEATERS = new Set(['heater_gex_heatnavi_160','heater_gex_heatnavi_220','heater_gex_navipack_300']);
export const allowedTurtleKit = items => items.filter(x=>!HELD_HEATERS.has(x.product.id));
export const reviewedAquaticNote = html => html.replace(/<p class="sk-hint sk-water-heater-safety">[\s\S]*?<\/p>/g,'');
export function reviewedHeaterCatalog(source){
 for(const id of HELD_HEATERS) {
  source=source.replace(new RegExp('^  '+id+': \\{\\n[\\s\\S]*?^  \\},','m'), body=>body
   .replace(/^    why: '.*',$/m,"    why: '屋内の観賞魚用。カメ用の購入候補には含めません。費用シミュレーターの比較用です。',")
   .replace(/^    badge: '.*',$/m,'    badge: null,')
   .replace(/^    recommendedFor: \[.*?\],$/m,'    recommendedFor: [],\n    turtleReferenceOnly: true,'));
 }
 return source.replace(/^(    heating: +)\{[^\n]*heater_gex_(?:heatnavi|navipack)_[^\n]*$/gm,'$1{ budget: null, standard: null, premium: null }, // 観賞魚専用機種は費用比較だけ。飼育に合う水中ヒーターは型番・実水量・水深で別途確認。')
  .replace('Object.values(PRODUCTS).filter(p => p.category === category)','Object.values(PRODUCTS).filter(p => p.category === category && !p.turtleReferenceOnly)')
  .replace('if (id && PRODUCTS[id]) return PRODUCTS[id];','if (id && PRODUCTS[id] && !PRODUCTS[id].turtleReferenceOnly) return PRODUCTS[id];');
}
export function reviewedHeaterRecords(products) {
 for(const id of HELD_HEATERS) {
  const p=products[id];if(!p)throw new Error(id);
  p.why='屋内の観賞魚用。カメ用の購入候補には含めません。費用シミュレーターの比較用です。';
  p.badge=null;p.recommendedFor=[];p.turtleReferenceOnly=true;
 }
}
export function reviewedHeaterRenderer(source) {
 return source.replace("function renderSkCard(item, speciesName, equipmentKey) {\n  var p = item.product;","function renderSkCard(item, speciesName, equipmentKey) {\n  var p = item.product;\n  if (p.turtleReferenceOnly) return '';")
 .replace('      waterCareHtml +\n      costBoxHtml +', [
 '      waterCareHtml +',
 '      (_isAquaticKit ? \'<p class="sk-hint sk-water-heater-safety"><strong>水中ヒーターを買う前に：</strong>観賞魚専用の製品はこのセットに含みません。加温が必要なら、カメに使えるか、水槽の実水量と最低水位に合うかを確認してください。<a href="/guides/temperature-guide.html#products">水中ヒーターの選び方</a></p>\' : \'\') +',
 '      costBoxHtml +',
 ].join('\n'));
}
