(function () {
  const C = window.STORE_CONFIG, P = C.product;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');
  const STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Andaman and Nicobar Islands','Chandigarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Jammu and Kashmir','Ladakh','Lakshadweep','Puducherry'];

  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  const qs = new URLSearchParams(location.search);
  let sid = ls.get('sid');
  if (!sid) { sid = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)); ls.set('sid', sid); }

  const utm = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'].forEach((k) => {
    const v = qs.get(k) || ls.get(k);
    if (v) { utm[k] = v; ls.set(k, v); }
  });

  let price = Number(qs.get('price')) || Number(ls.get('price'));
  if (!P.prices.includes(price)) price = P.prices[Math.floor(Math.random() * P.prices.length)];
  ls.set('price', price);
  const variant = 'p' + price;
  let qty = 1;

  const base = () => ({ session_id: sid, product: P.slug, variant, price, device: /Mobi|Android/i.test(navigator.userAgent) ? 'mobile' : 'desktop', ...utm });
  const fb = (type, name, data) => window.fbq && window.fbq(type, name, data);
  const content = () => ({ content_name: P.name, content_ids: [P.slug], content_type: 'product', value: price * qty, currency: 'INR', num_items: qty });

  const fired = new Set();
  function track(event, opts = {}) {
    if (opts.once) { if (fired.has(event)) return; fired.add(event); }
    if (opts.pixel) fb(opts.custom ? 'trackCustom' : 'track', opts.pixel, content());
    fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base(), event, meta: opts.meta }), keepalive: true }).catch(() => {});
  }

  function show(id) {
    $$('.view').forEach((v) => v.classList.remove('active'));
    $('#' + id).classList.add('active');
    window.scrollTo(0, 0);
  }

  $$('.brandName').forEach((e) => (e.textContent = C.brand));
  $('#logoJp').textContent = $('#logoJp2').textContent = C.brandJp;
  $('#yr').textContent = new Date().getFullYear();
  $$('.fee').forEach((e) => (e.textContent = C.deliveryFee));
  $('#h1a').textContent = P.title[0];
  $('#h1b').textContent = P.title[1];
  $('#tag').textContent = P.tag;
  const renderPrice = () => {
    $('#pPrice').textContent = inr(price * qty);
    $('#pMrp').textContent = inr(P.mrp * qty);
  };
  renderPrice();
  $('#pBullets').innerHTML = P.bullets.map((b) => `<li><span class="dash"></span><span>${b}</span></li>`).join('');
  $('#pNote').textContent = P.note;
  $('#specs').innerHTML = P.specs.map(([n, l]) => `<div class="spec"><div class="spec-num disp">${n}</div><div class="spec-label">${l}</div></div>`).join('');
  $('#secTitle').textContent = P.sectionTitle;
  $('#secLede').textContent = P.sectionLede;
  if (P.dimensions) {
    $('#dimGrid').innerHTML = P.dimensions.map(([label, valIn, valCm]) => `
      <div class="dim-item">
        <span class="dim-label mono">${label}</span>
        <span class="dim-val disp">${valIn}</span>
        ${valCm ? `<span class="dim-sub">${valCm}</span>` : ''}
      </div>
    `).join('');
  }
  $('#pair').innerHTML = P.pairImages.map((src) => `<img src="${src}" alt="${P.name}" loading="lazy">`).join('');
  $('#footTag').innerHTML = C.footTag.join('<br>');
  $('#mailLink').textContent = C.contactEmail;
  $('#mailLink').href = 'mailto:' + C.contactEmail;
  $('#faqList').innerHTML = C.faqs.map(([q, a]) => `<details><summary>${q}<span class="pl">+</span></summary><p class="ans">${a}</p></details>`).join('');
  document.title = P.name + ' | ' + C.brand;

  let slide = 0;
  $('#galTrack').innerHTML = P.images.map((src) => `<div class="gal-slide"><img src="${src}" alt="${P.name}"></div>`).join('');
  $('#galDots').innerHTML = P.images.map((_, i) => `<button class="dot${i ? '' : ' on'}" data-i="${i}" aria-label="Photo ${i + 1}"></button>`).join('');
  const goSlide = (i) => {
    slide = (i + P.images.length) % P.images.length;
    $('#galTrack').style.transform = `translateX(-${slide * 100}%)`;
    $$('#galDots .dot').forEach((d, j) => d.classList.toggle('on', j === slide));
  };
  $('#galPrev').onclick = () => goSlide(slide - 1);
  $('#galNext').onclick = () => goSlide(slide + 1);
  $('#galDots').onclick = (e) => { if (e.target.dataset.i) goSlide(Number(e.target.dataset.i)); };
  let tx = null;
  $('.gal-frame').addEventListener('touchstart', (e) => (tx = e.touches[0].clientX), { passive: true });
  $('.gal-frame').addEventListener('touchend', (e) => { if (tx == null) return; const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 40) goSlide(slide + (d < 0 ? 1 : -1)); tx = null; });
  if (P.video) { const v = $('#video'); v.src = P.video; v.hidden = false; v.addEventListener('play', () => track('video_play', { once: true })); }

  $('.qty').addEventListener('click', (e) => {
    const d = Number(e.target.dataset.q); if (!d) return;
    const prev = qty;
    qty = Math.min(5, Math.max(1, qty + d));
    if (qty !== prev) track(d > 0 ? 'qty_increase' : 'qty_decrease', { meta: { qty } });
    $('#qty').textContent = qty;
    renderPrice();
  });

  const cart = { n: 0 };
  function renderCart() {
    $('#drawerBody').innerHTML = cart.n
      ? `<div class="cart-item"><img src="${P.images[0]}" alt=""><div><strong>${P.name}</strong><span>Qty ${cart.n} x ${inr(price)}</span></div><b>${inr(cart.n * price)}</b></div>`
      : '<p>Your cart is empty.</p>';
    $('#drawerCheckout').style.display = cart.n ? '' : 'none';
  }
  const drawer = (open) => { $('#drawer').classList.toggle('open', open); if (open) renderCart(); };
  $('#drawerBg').onclick = $('#drawerClose').onclick = () => drawer(false);

  $('#addCart').onclick = () => {
    cart.n = qty;
    track('add_to_cart', { pixel: 'AddToCart', meta: { qty } });
    drawer(true);
  };

  $$('[data-nav], #logoLink').forEach((a) => a.addEventListener('click', (e) => {
    if ($('#viewProduct').classList.contains('active')) return;
    e.preventDefault(); show('viewProduct');
    const t = a.getAttribute('href'); if (t && t !== '#top') setTimeout(() => $(t).scrollIntoView(), 0);
  }));

  function openCheckout(source) {
    cart.n = cart.n || qty; qty = cart.n;
    drawer(false);
    $('#sumImg').src = P.images[0];
    $('#sumName').textContent = P.name;
    $('#sumQty').textContent = `Qty ${qty} x ${inr(price)}`;
    $('#sumPrice').textContent = inr(qty * price);
    $('#tItems').textContent = inr(qty * price);
    $('#tTotal').textContent = inr(qty * price + C.deliveryFee);
    show('viewCheckout');
    track('initiate_checkout', { pixel: 'InitiateCheckout', meta: { source, qty } });
  }
  $('#buyNow').onclick = () => { track('buy_now_click', { meta: { qty } }); openCheckout('buy_now'); };
  $('#miniCta').onclick = () => openCheckout('header');
  $('#drawerCheckout').onclick = () => openCheckout('cart');
  $('#backBtn').onclick = () => show('viewProduct');

  const sel = $('#form select[name=state]');
  STATES.forEach((s) => sel.add(new Option(s, s)));

  const form = $('#form');
  form.addEventListener('focusin', () => track('address_started', { once: true }));
  $$('#form [name=phone], #form [name=pincode]').forEach((i) => i.addEventListener('input', () => (i.value = i.value.replace(/\D/g, ''))));

  const setErrors = (f, errors = {}) => $$('[name]', f).forEach((el) => {
    const em = el.closest('label')?.querySelector('em'); if (em) em.textContent = errors[el.name] || '';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    track('proceed_to_pay_click');
    const data = Object.fromEntries(new FormData(form));
    data.consent = form.consent.checked;
    const errors = {};
    ['name', 'address', 'city', 'state'].forEach((k) => { if (!data[k]?.trim()) errors[k] = 'Required'; });
    if (!/^\S+@\S+\.\S+$/.test(data.email || '')) errors.email = 'Enter a valid email';
    if (!/^[6-9]\d{9}$/.test(data.phone || '')) errors.phone = 'Enter a valid 10-digit mobile number';
    if (!/^[1-9]\d{5}$/.test(data.pincode || '')) errors.pincode = 'Enter a valid 6-digit pincode';
    if (!data.consent) errors.consent = 'Please accept to continue';
    setErrors(form, errors);
    if (Object.keys(errors).length) { track('address_invalid', { meta: { fields: Object.keys(errors) } }); return; }

    track('address_completed', { pixel: 'AddPaymentInfo' });
    show('viewLoader');
    const started = Date.now();
    let ok = false;
    try {
      const r = await fetch('/api/checkout-intent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base(), ...data, quantity: qty }) });
      ok = r.ok;
      if (r.status === 422) { const j = await r.json(); show('viewCheckout'); setErrors(form, j.errors); return; }
    } catch (err) {}
    await new Promise((res) => setTimeout(res, Math.max(0, 1800 - (Date.now() - started))));
    if (!ok) { show('viewCheckout'); alert('Something went wrong. Please try again.'); return; }
    track('reservation_submitted', { pixel: 'Lead' });
    wait.email.value = data.email; wait.phone.value = data.phone;
    $('#resultImg').src = P.images[0];
    show('viewResult');
  });

  const wait = $('#waitForm');
  $$('[name=phone]', wait).forEach((i) => i.addEventListener('input', () => (i.value = i.value.replace(/\D/g, ''))));
  wait.addEventListener('submit', async (e) => {
    e.preventDefault();
    track('notify_launch_click');
    const data = Object.fromEntries(new FormData(wait));
    const r = await fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base(), ...data }) }).catch(() => null);
    if (!r || !r.ok) { $('#waitErr').textContent = 'Enter a valid email or 10-digit WhatsApp number'; return; }
    $('#waitErr').textContent = '';
    track('waitlist_joined', { pixel: 'WaitlistJoin', custom: true, meta: { has_email: !!data.email, has_phone: !!data.phone } });
    wait.hidden = true; $('#skipBtn').hidden = true; $('#waitDone').hidden = false;
  });
  $('#skipBtn').onclick = () => { track('waitlist_skipped'); show('viewProduct'); };

  const foot = $('#footForm');
  foot.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = foot.email.value.trim();
    const r = await fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base(), email }) }).catch(() => null);
    if (!r || !r.ok) { $('#footErr').textContent = 'Please enter a valid email.'; return; }
    $('#footErr').textContent = '';
    track('waitlist_joined', { pixel: 'WaitlistJoin', custom: true, meta: { source: 'footer' } });
    foot.hidden = true; $('#footOk').hidden = false;
  });


  fb('track', 'PageView');
  track('page_view');
  fb('track', 'ViewContent', content());
  track('view_content');

  let maxScroll = 0;
  window.addEventListener('scroll', () => {
    const pct = (window.scrollY + innerHeight) / document.documentElement.scrollHeight * 100;
    if (pct > maxScroll) maxScroll = pct;
    if (maxScroll >= 50) track('scroll_50', { once: true });
  }, { passive: true });
  setTimeout(() => track('time_15s', { once: true }), 15000);
  renderCart();
})();
