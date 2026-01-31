/* =========================
   CrunchLoop FINAL v3.2.1
   Fix: stock rules + out-of-stock UX
   ========================= */

const CART_KEY = "crunchloop_cart_v4";
const STOCK_KEY = "crunchloop_stock_v4";
const COUPON_KEY = "crunchloop_coupon_v1";
const ORDER_KEY = "crunchloop_last_order_v2";

const LOW_STOCK_THRESHOLD = 5;

// Delivery rule (restore)
const DELIVERY_FEE = 5.0;
const FREE_DELIVERY_ABOVE = 30.0;

/* ---------- Product Data (SKU-based) ---------- */
const PRODUCT_DATA = [
  {
    id: "sambal",
    name: "Sambal Blaze",
    subtitle: "Bold Malaysian heat with a crunchy ring bite.",
    image: "images/sambal.png",
    categories: ["Spicy"],
    sizes: [
      { sku: "sambal-60", size: "60g", price: 6.90 },
      { sku: "sambal-120", size: "120g", price: 9.90 },
    ],
    reviews: [
      { name: "Aina R.", stars: 5, text: "The heat builds then hits. Crunch stays loud and clean — not oily." },
      { name: "Jason L.", stars: 4, text: "Smells like real sambal. Spicy enough and very snackable." },
      { name: "Nur A.", stars: 5, text: "Finished half the bag without noticing. Strong flavour, great crunch." },
    ],
  },
  {
    id: "sweetcorn",
    name: "Sweet Corn Crunch Rings",
    subtitle: "Buttery sweet corn comfort. Best seller energy.",
    image: "images/sweetcorn.png",
    best: true,
    categories: ["Comfort"],
    sizes: [
      { sku: "sweetcorn-60", size: "60g", price: 6.90 },
      { sku: "sweetcorn-120", size: "120g", price: 9.90 },
    ],
    reviews: [
      { name: "Mei Y.", stars: 5, text: "Buttery and comforting. The flavour feels premium, not fake sweet." },
      { name: "Haziq M.", stars: 4, text: "Not too sweet. Light crunch and easy to finish." },
      { name: "Carmen W.", stars: 5, text: "Family favourite. Kid-friendly but still feels modern and clean." },
    ],
  },
  {
    id: "bbq",
    name: "BBQ Satay Rings",
    subtitle: "Smoky satay vibes — savoury, roasted, addictive.",
    image: "images/bbq.png",
    categories: ["Smoky"],
    sizes: [
      { sku: "bbq-60", size: "60g", price: 7.50 },
      { sku: "bbq-120", size: "120g", price: 10.90 },
    ],
    reviews: [
      { name: "Ravi S.", stars: 5, text: "Proper satay smokiness. Not overly sweet. Crunch is solid." },
      { name: "Hannah T.", stars: 4, text: "Tastes like satay seasoning without being too strong. Great for movies." },
      { name: "Syafiq A.", stars: 5, text: "Roasted notes are amazing. Feels Malaysian, not generic BBQ." },
    ],
  },
];

/* ---------- Utilities ---------- */
function money(n){ return "RM " + Number(n || 0).toFixed(2); }
function clamp(n, min, max){
  n = Number(n);
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}
function escapeHtml(s){
  return String(s || "")
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
    .replaceAll('"',"&quot;");
}
function estimateDelivery(){
  const a=new Date(); a.setDate(a.getDate()+2);
  const b=new Date(); b.setDate(b.getDate()+4);
  const fmt=d=>d.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
  return `${fmt(a)} – ${fmt(b)}`;
}

/* ---------- Stock: random per load, force 1 low ---------- */
function generateRandomStockMap(){
  const map = {};
  const skus = [];
  PRODUCT_DATA.forEach(p=>{
    p.sizes.forEach(s=>{
      skus.push(s.sku);
      map[s.sku] = Math.floor(Math.random()*26)+5; // 5–30
    });
  });
  const lowSku = skus[Math.floor(Math.random()*skus.length)];
  map[lowSku] = Math.floor(Math.random()*3)+3; // 3–5
  return map;
}
function loadStock(){
  try{
    const raw=localStorage.getItem(STOCK_KEY);
    if(!raw){
      const fresh=generateRandomStockMap();
      localStorage.setItem(STOCK_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return JSON.parse(raw);
  }catch{
    const fresh=generateRandomStockMap();
    localStorage.setItem(STOCK_KEY, JSON.stringify(fresh));
    return fresh;
  }
}
function saveStock(stock){ localStorage.setItem(STOCK_KEY, JSON.stringify(stock)); }
function getStockBySku(sku){ const s=loadStock(); return Number(s[sku]||0); }

/* ---------- Cart ---------- */
function loadCart(){
  try{
    const raw=localStorage.getItem(CART_KEY);
    return raw ? JSON.parse(raw) : [];
  }catch{ return []; }
}
function saveCart(cart){
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartBadge();
}
function clearCart(){ localStorage.removeItem(CART_KEY); updateCartBadge(); }

function updateCartBadge(){
  const cart=loadCart();
  const count=cart.reduce((s,it)=>s+Number(it.qty||0),0);
  document.querySelectorAll("[data-cart-count]").forEach(el=>el.textContent=count);
}

/* ---------- Finders ---------- */
function findProduct(id){ return PRODUCT_DATA.find(p=>p.id===id); }
function findSku(productId, sku){ return findProduct(productId)?.sizes?.find(s=>s.sku===sku); }

/* ---------- Stock text (RULE: only <=5 warning, 0 = out) ---------- */
function stockText(stock){
  if (stock <= 0) return `<span class="stock out">Out of stock</span>`;
  if (stock <= LOW_STOCK_THRESHOLD) return `<span class="stock low">❗ Only ${stock} packs left</span>`;
  return `<span class="stock ok">Stock: ${stock} packs</span>`;
}

/* ---------- Add to Cart (RULE: low stock still can add, 0 cannot) ---------- */
function addToCart(productId, sku, qty){
  qty = clamp(qty, 1, 999);

  const stock = loadStock();
  const available = Number(stock[sku] || 0);

  // ✅ RULE: only 0 blocks buying
  if (available <= 0) return { ok:false, msg:"Out of stock." };

  // ✅ only compare the qty you add NOW vs remaining stock
  if (qty > available) return { ok:false, msg:`Only ${available} left.` };

  const cart = loadCart();
  const id = `${sku}`;
  const existing = cart.find(it=>it.id===id);

  if(existing){
    // ✅ remaining stock already excludes previous adds, so just add qty
    existing.qty += qty;
  }else{
    const p = PRODUCT_DATA.find(p=>p.sizes.some(s=>s.sku===sku));
    const s = findSku(p.id, sku);
    cart.push({
      id, productId, sku,
      name:p.name, size:s.size,
      unitPrice:s.price,
      qty,
      image:p.image
    });
  }

  // ✅ reduce remaining stock by the qty added now
  stock[sku] = available - qty;

  saveStock(stock);
  saveCart(cart);

  return { ok:true, msg: (stock[sku] <= 0) ? "Added. Now out of stock." : "Added to cart." };
}

/* ---------- Rendering: Products Page ---------- */
function stars(n){
  return `<span class="stars">${"★".repeat(n)}${"☆".repeat(5-n)}</span>`;
}

let currentCategory="All";

function renderProductsPage(targetId){
  const host=document.getElementById(targetId);
  if(!host) return;

  const stock=loadStock();
  const filtered=PRODUCT_DATA.filter(p=>{
    if(currentCategory==="All") return true;
    return p.categories.includes(currentCategory);
  });

  host.innerHTML = filtered.map(p=>{
    const defaultSku=p.sizes[0].sku;
    const defaultStock=stock[defaultSku];

    // ✅ size button can still be clicked even if stock=0 (for “Out of stock” UI)
    const sizeButtons=p.sizes.map((s,idx)=>{
      const sStock=stock[s.sku];
      const out=sStock<=0;
      return `
        <button class="sizeBtn ${idx===0?"active":""} ${out?"isOut":""}"
          data-sku="${s.sku}" data-product="${p.id}">
          ${s.size}<br><span class="muted small">${money(s.price)}</span>
        </button>
      `;
    }).join("");

    const reviews=p.reviews.map(r=>`
      <div class="review">
        <div class="reviewTop">
          <div class="reviewName">${escapeHtml(r.name)}</div>
          ${stars(r.stars)}
        </div>
        <div class="reviewText muted">${escapeHtml(r.text)}</div>
      </div>
    `).join("");

    return `
      <section class="productCard card">
        <div class="productLeft">
          <div class="productImgWrap">
            <img class="productImg" src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}">
          </div>

          <div class="reviewsBlock">
            <div class="reviewsTitle">Customer Reviews</div>
            ${reviews}
          </div>
        </div>

        <div class="productRight">
          <div class="productHead">
            <div>
              <h3 class="productTitle">${escapeHtml(p.name)}</h3>
              <div class="muted">${escapeHtml(p.subtitle)}</div>
            </div>
            <div>${p.best ? `<span class="pill pillBest">Our Best Seller</span>` : ""}</div>
          </div>

          <div class="productMeta">
            ${p.categories.map(c=>`<span class="pill">${c}</span>`).join("")}
          </div>

          <div class="sizeRow" id="sizes_${p.id}">${sizeButtons}</div>

          <div class="stockRow" id="stock_${p.id}">
            ${stockText(defaultStock)}
          </div>

          <div class="productBuyRow">
            <div class="field">
              <label class="small muted">Qty</label>
              <input class="input qty" id="qty_${p.id}" type="number" min="1" value="1">
            </div>

            <div class="field" style="flex:1;">
              <label class="small muted">&nbsp;</label>
              <button class="btnPrimary" id="add_${p.id}">
                Add to Cart
              </button>
            </div>
          </div>

          <div class="inlineMsg muted small" id="msg_${p.id}"></div>
        </div>
      </section>
    `;
  }).join("");

  bindProductEvents();
}

function bindProductEvents(){
  PRODUCT_DATA.forEach(p=>{
    const sizeWrap=document.getElementById(`sizes_${p.id}`);
    const stockEl=document.getElementById(`stock_${p.id}`);
    const qtyEl=document.getElementById(`qty_${p.id}`);
    const btn=document.getElementById(`add_${p.id}`);
    const msg=document.getElementById(`msg_${p.id}`);
    if(!sizeWrap) return;

    let activeSku=p.sizes[0].sku;

    const updateUI=()=>{
      const sStock=getStockBySku(activeSku);

      stockEl.innerHTML=stockText(sStock);

      // qty max reflect stock but never break UI
      qtyEl.max=Math.max(1,sStock);
      qtyEl.value=clamp(qtyEl.value,1,Math.max(1,sStock));

      // ✅ RULE: ONLY stock=0 disables add
      btn.disabled = (sStock <= 0);

      // ✅ show clear out-of-stock hint when 0
      if(sStock <= 0){
        msg.textContent = "Out of stock — please select another size/flavour.";
        msg.className = "inlineMsg muted small error";
      }else{
        // keep previous msg unless it was out-of-stock system hint
        if(msg.textContent.startsWith("Out of stock")) {
          msg.textContent = "";
          msg.className = "inlineMsg muted small";
        }
      }
    };

    // initial
    updateUI();

    // size switching
    sizeWrap.querySelectorAll(".sizeBtn").forEach(btnEl=>{
      btnEl.addEventListener("click",()=>{
        sizeWrap.querySelectorAll(".sizeBtn").forEach(b=>b.classList.remove("active"));
        btnEl.classList.add("active");
        activeSku=btnEl.getAttribute("data-sku");
        updateUI();
      });
    });

    // add
    btn.addEventListener("click",()=>{
      const qty=Number(qtyEl.value||1);
      const res=addToCart(p.id, activeSku, qty);

      msg.textContent=res.msg;
      msg.className="inlineMsg muted small "+(res.ok?"success":"error");

      updateUI();
    });

    qtyEl.addEventListener("input",()=>{
      const sStock=getStockBySku(activeSku);
      qtyEl.value=clamp(qtyEl.value,1,Math.max(1,sStock));
    });
  });
}

/* ---------- Categories ---------- */
function renderCategories(targetId){
  const host=document.getElementById(targetId);
  if(!host) return;

  const cats=["All", ...new Set(PRODUCT_DATA.flatMap(p=>p.categories))];

  host.innerHTML=cats.map(c=>`
    <button class="pill ${c===currentCategory?"active":""}" data-cat="${c}">
      ${c}
    </button>
  `).join("");

  host.querySelectorAll("[data-cat]").forEach(btn=>{
    btn.addEventListener("click",()=>{
      currentCategory=btn.getAttribute("data-cat");
      renderCategories(targetId);
      renderProductsPage("productsList");
    });
  });
}

/* =========================
   Checkout + Order
   ========================= */

function getCoupon(){
  try{
    const raw=localStorage.getItem(COUPON_KEY);
    return raw?JSON.parse(raw):{code:""};
  }catch{ return {code:""}; }
}
function setCoupon(code){
  localStorage.setItem(COUPON_KEY, JSON.stringify({code:String(code||"").trim().toUpperCase()}));
}
function clearCoupon(){ localStorage.removeItem(COUPON_KEY); }

function validateCoupon(code){
  const c=String(code||"").trim().toUpperCase();
  if(!c) return {ok:true,code:"",label:"",type:"none"};
  if(c==="CRUNCH10") return {ok:true,code:"CRUNCH10",label:"10% off (max RM10)",type:"percent_cap",percent:10,cap:10};
  return {ok:false,code:c,label:"Invalid code",type:"invalid"};
}

function computeTotals(cart, couponCode){
  const subtotal=cart.reduce((s,it)=>s+Number(it.unitPrice||0)*Number(it.qty||0),0);
  const delivery=subtotal>=FREE_DELIVERY_ABOVE ? 0 : DELIVERY_FEE;

  let discount=0;
  const c=validateCoupon(couponCode);
  if(c.ok && c.code==="CRUNCH10"){
    discount=(c.percent/100)*subtotal;
    discount=Math.min(discount,c.cap);
  }
  const total=Math.max(0, subtotal+delivery-discount);
  return { subtotal, delivery, discount, total, coupon: c.ok ? c : {ok:false,code:couponCode,label:"Invalid",type:"invalid"} };
}

function renderCheckoutSummary(targetId){
  const host=document.getElementById(targetId);
  if(!host) return;
  const cart=loadCart();
  if(!cart.length){
    host.innerHTML=`<div class="muted">Cart is empty. <a href="products.html" style="color:var(--accent);">Go shopping</a>.</div>`;
    return;
  }
  const coupon=getCoupon();
  const totals=computeTotals(cart,coupon.code);

  host.innerHTML=`
    ${cart.map(it=>`
      <div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;">
        <span>${escapeHtml(it.name)} <span class="muted small">(${escapeHtml(it.size)}) × ${it.qty}</span></span>
        <span>${money(it.unitPrice*it.qty)}</span>
      </div>
    `).join("")}
    <hr class="hr">
    <div style="display:flex;justify-content:space-between;padding:6px 0;"><span>Subtotal</span><span>${money(totals.subtotal)}</span></div>
    <div style="display:flex;justify-content:space-between;padding:6px 0;">
      <span>Delivery <span class="muted small">${totals.delivery===0 ? `(Free over RM${FREE_DELIVERY_ABOVE.toFixed(0)})` : ""}</span></span>
      <span>${money(totals.delivery)}</span>
    </div>
    <div style="display:flex;justify-content:space-between;padding:6px 0;">
      <span>Discount <span class="muted small">${totals.coupon.code ? `(${totals.coupon.code})` : ""}</span></span>
      <span>- ${money(totals.discount)}</span>
    </div>
    <hr class="hr">
    <div style="display:flex;justify-content:space-between;padding:6px 0;font-weight:900;font-size:18px;">
      <span>Grand Total</span><span>${money(totals.total)}</span>
    </div>
  `;
}

function placeOrderFromCheckout(payload){
  const cart=loadCart();
  if(!cart.length) return {ok:false,msg:"Cart is empty."};

  const coupon=getCoupon();
  const totals=computeTotals(cart,coupon.code);

  const orderId="CL-"+Math.random().toString(36).slice(2,8).toUpperCase();
  const createdAt=new Date().toISOString();

  const order={
    orderId,
    createdAt,
    eta: estimateDelivery(),
    coupon:{code:totals.coupon.code||"",label:totals.coupon.label||""},
    customer:payload.customer,
    payment:payload.payment,
    items:cart.map(it=>({
      sku:it.sku, name:it.name, size:it.size,
      unitPrice:it.unitPrice, qty:it.qty,
      lineTotal:it.unitPrice*it.qty
    })),
    totals:{
      subtotal:totals.subtotal,
      delivery:totals.delivery,
      discount:totals.discount,
      grand:totals.total
    }
  };

  localStorage.setItem(ORDER_KEY, JSON.stringify(order));
  clearCart();
  clearCoupon();
  return {ok:true, orderId};
}

/* ---------- Expose ---------- */
window.money=money;
window.updateCartBadge=updateCartBadge;
window.renderProductsPage=renderProductsPage;
window.renderCategories=renderCategories;
window.estimateDelivery=estimateDelivery;
window.addToCart=addToCart;
window.loadCart=loadCart;
window.clearCart=clearCart;
window.getCoupon=getCoupon;
window.setCoupon=setCoupon;
window.clearCoupon=clearCoupon;
window.validateCoupon=validateCoupon;
window.computeTotals=computeTotals;
window.renderCheckoutSummary=renderCheckoutSummary;
window.placeOrderFromCheckout=placeOrderFromCheckout;
window.ORDER_KEY=ORDER_KEY;
window.STOCK_KEY=STOCK_KEY;
window.CART_KEY=CART_KEY;
