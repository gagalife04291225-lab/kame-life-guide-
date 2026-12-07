/* Show an identified item next to its name. All purchases still go through the existing controls. */
import { reviewedPhotos } from './reviewed-product-photos.js';

import { categoryPhotos } from './category-photo-examples.js';

import { fillAmazonPhotos } from './amazon-photo-fallback.js';

function allowed(url, hosts) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && hosts.includes(u.host) && !u.username && !u.password;
  } catch { return false; }
}

function picture(record, label, compact) {
  if (!record || !allowed(record.image, ['thumbnail.image.rakuten.co.jp', 'image.rakuten.co.jp']) ||
      !allowed(record.link, ['hb.afl.rakuten.co.jp'])) return null;
  const a = document.createElement('a');
  a.className = 'product-photo' + (compact ? ' product-photo--kit' : '');
  a.href = record.link;
  a.target = '_blank';
  a.rel = 'sponsored nofollow noopener';
  a.setAttribute('aria-label', label + 'の商品写真を楽天市場で見る');
  const img = document.createElement('img');
  img.alt = label;
  img.width = img.height = 128;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.addEventListener('error', () => a.remove(), {once:true});
  img.src = record.image;
  a.append(img);
  return a;
}

function styles() {
  if (document.querySelector('link[data-product-photo-styles]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('../css/catalog-photos.css', import.meta.url).href;
  link.dataset.productPhotoStyles = '';
  document.head.append(link);
}

function showDiagnosisPhoto(kit) {
  const entry = kit.querySelector('#result-equipment-list');
  if (!entry || entry.dataset.photoReady) return;
  entry.dataset.photoReady = '1';
  const figure = document.createElement('figure');
  figure.className = 'diagnosis-product-photo';
  entry.querySelector('h2').after(figure);
  function refresh() {
    figure.replaceChildren();
    const source = kit.querySelector('.sk-tab-panel:not([hidden]) .sk-card a.sk-card-media[href], .sk-tab-panel:not([hidden]) .sk-card a.product-photo[href]');
    const image = source?.querySelector('img');
    if (!image) return;
    const label = source.closest('.sk-card').querySelector('.sk-card-name').textContent.trim();
    const link = document.createElement('a');
    link.href = source.href;
    link.target = '_blank';
    link.rel = 'sponsored nofollow noopener';
    const preview = image.cloneNode(false);
    preview.loading = 'eager';
    preview.alt = label + 'の商品写真';
    if (source.dataset.expiresAt) setTimeout(()=>{if (figure.contains(link)) link.remove();},Math.max(0,Number(source.dataset.expiresAt)-Date.now()));
    preview.addEventListener('error', () => figure.replaceChildren(), {once:true});
    link.append(preview);
    const caption = document.createElement('figcaption');
    caption.textContent = label;
    figure.append(link, caption);
    styles();
  }
  kit.addEventListener('product-photo-ready',refresh);
  kit.addEventListener('click', event => {
    if (event.target.closest('.sk-tab-btn')) refresh();
  });
  refresh();
}

export function renderCatalogPhotos(root, products) {
  const targets = root.querySelectorAll('.product-photo-slot, .sk-card[data-sk-product]');
  const fallback = [];
  for (const el of targets) {
    const kit = el.classList.contains('sk-card');
    if (el.querySelector('.product-photo,.sk-card-media') ||
        el.closest('[inert],[aria-disabled="true"]')) continue;
    const id = el.dataset.photoProduct || el.dataset.skProduct;
    const p = products?.[id];
    // The 2217 has separate 50/60 Hz controls. Keep the neutral picture in its own renderer.
    if (p?.rakutenIdentityHold || p?.id === 'filter_canister_premium' || p?.requirement || p?.amazonLinkStatus === 'identity_review') continue;
    if (kit && !el.querySelector('a.sk-card-btn[href]')) continue;
    const asin = el.dataset.photoAsin || el.dataset.photoExample || p?.asin;
    if (p && p.asin !== asin) continue;
    if (el.dataset.photoExample || el.dataset.categoryPhoto) {
      const heading = el.previousElementSibling;
      if (!heading?.matches('.prod-name,.rank-list-name,.gear-name,h3') ||
          heading.textContent.replace(/\s/g,'') !== el.dataset.photoHeading.replace(/\s/g,'')) continue;
    }
    // An explicitly missing or revoked master offer must never be restored from an older alias.
    const current = p?.rakutenStatus === 'available' && p.rakutenImageUrl && p.rakutenUrl
      ? {image:p.rakutenImageUrl, link:p.rakutenUrl} : null;
    const item = el.dataset.categoryPhoto ? categoryPhotos[el.dataset.categoryPhoto] : reviewedPhotos[asin] || (!asin && categoryPhotos[id]);
    const independent = item && ((!p && !id) || (p && item.productId === p.id && item.masterName === p.name &&
      (p.rakutenStatus !== 'available' || p.rakutenItemCode === item.itemCode))) ? item : null;
    if (el.dataset.photoAsin) {
      const box = el.closest('.photo-accessory,.item,.amazon-placeholder,.rank-list-item,.gear-card,.info-box,.gear');
      const matched = box && [...box.querySelectorAll('a')].some(a => a.dataset.asin === asin ||
        [a.getAttribute('href'), a.dataset.href].some(url => url && url.match(/\/dp\/([A-Z0-9]{10})(?:[/?#]|$)/)?.[1] === asin));
      if (!matched) continue;
    }
    const image = picture(current || independent, p?.name || independent?.label || '', kit);
    if (!image) {
      if (asin && !el.dataset.photoExample && !el.dataset.categoryPhoto) fallback.push({el,asin,kit,label:p?.name || item?.label || '掲載商品'});
      continue;
    }
    image.dataset.photoAsin = asin || '';
    styles();
    el.prepend(image);
    if (el.dataset.photoExample || el.dataset.categoryPhoto) {
      const caption = document.createElement('small');
      caption.textContent = '写真の例：' + (p?.name || item.label);
      el.append(caption);
    }
    if (!document.querySelector('a[href="https://developers.rakuten.com/"]')) {
      const credit = document.createElement('p');
      credit.className = 'kame-rakuten-attribution';
      credit.append('商品写真の提供：楽天市場 ／ ');
      const provider = document.createElement('a');
      provider.href = 'https://developers.rakuten.com/';
      provider.target = '_blank';
      provider.rel = 'noopener';
      provider.textContent = 'Supported by Rakuten Developers';
      credit.append(provider);
      // A page without a footer must not abort the remaining slots: Document.append() throws.
      (document.querySelector('footer') || document.body || root).append(credit);
    }
  }
  void fillAmazonPhotos(fallback,styles).catch(()=>{});
  const kit = root.id === 'starter-kit-section' ? root : root.querySelector('#starter-kit-section');
  if (kit) showDiagnosisPhoto(kit);
}

const catalog = typeof PRODUCTS === 'undefined' ? null : PRODUCTS;
renderCatalogPhotos(document, catalog);
