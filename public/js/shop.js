//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
function loadMyPoints() {
  const token = getToken();
  const uid = getUserId();
  const pointsEl = document.getElementById("shopPoints");
  if (!pointsEl) return;

  if (!token || !uid) {
    pointsEl.textContent = "Login to see";
    return;
  }

  fetchMethod(`${API_BASE}/users/${uid}`, (status, data) => {
    if (status === 200 && data) pointsEl.textContent = String(data.points ?? "0");
    else pointsEl.textContent = "—";
  }, "GET", null, token);
}


function getPrice(it) {
  const v = (it && (it.price ?? it.price_points ?? it.points_price ?? it.points_cost ?? it.cost_points ?? it.cost ?? it.point_cost ?? it.points));
  if (v === undefined || v === null || v === "") return "—";
  return String(v) + " pts";
}

function renderListings(listings) {
  const wrap = document.getElementById("shopListings");
  if (!wrap) return;

  if (!Array.isArray(listings) || listings.length === 0) {
    wrap.innerHTML = `<div class="text-muted">No active listings found.</div>`;
    return;
  }

  const token = getToken();

  wrap.innerHTML = `<div class="vstack gap-2">
    ${listings.map((it) => `
      <div class="card fw-card">
        <div class="card-body">
          <div class="d-flex justify-content-between flex-wrap gap-2">
            <div>
              <div class="fw-badge mb-2">#${esc(it.display_id)}</div>
              <h6 class="mb-1">${esc(it.item_name ?? "Item")}</h6>
              <div class="small text-muted">Buff: ${esc(it.buff_type)} • Value: ${esc(it.buff_value)} • Uses: ${esc(it.default_uses)}</div>
            </div>
            <div class="text-end">
              <div class="fw-stat-label">Price</div>
              <div class="fw-stat-value">${esc(getPrice(it))}</div>
              <div class="small text-muted">Stock: ${esc(it.stock)}</div>
            </div>
          </div>
          <div class="mt-3 d-flex justify-content-end">
            <button class="btn btn-sm btn-success" data-buy="${esc(it.display_id)}" ${token ? "" : "disabled"}>Buy</button>
          </div>
        </div>
      </div>
    `).join("")}
  </div>`;

  wrap.querySelectorAll("button[data-buy]").forEach((btn) => {
    btn.addEventListener("click", function () {
      const displayId = btn.getAttribute("data-buy");
      buy(displayId);
    });
  });
}

function buy(displayId) {
  const msg = document.getElementById("shopMsg");
  const token = getToken();
  if (!token) return showMsg(msg, "bad", "Login required to buy items.");

  showMsg(msg, "warn", `Purchasing display_id=${displayId}…`);
  fetchMethod(`${API_BASE}/shop/buy/${displayId}`, (status, data) => {
    if (status === 200) {
      showMsg(msg, "ok", data && data.message ? data.message : "Purchased!");
      loadShop();
      loadMyPoints();
    } else {
      const err = (data && (data.message || data.error)) ? (data.message || data.error) : `Purchase failed (HTTP ${status})`;
      showMsg(msg, "bad", err);
    }
  }, "POST", {}, token);
}

function loadShop() {
  const meta = document.getElementById("shopMeta");
  fetchMethod(`${API_BASE}/shop/view`, (status, data) => {
    if (status === 200 && data) {
      if (meta) {
        const cycle = data.cycle ? `Cycle: starts ${fmtDateSafe(data.cycle.starts_at)} • ends ${fmtDateSafe(data.cycle.ends_at)}` : "Active cycle";
        meta.textContent = `${cycle} • Listings: ${(data.listings || []).length}`;
      }
      renderListings(data.listings);
    } else {
      if (meta) meta.textContent = "";
      renderListings([]);
    }
  });
}


function renderItems(items){
  const el = document.getElementById("itemsList");
  if (!el) return;

  if (!Array.isArray(items) || items.length === 0) {
    el.innerHTML = `<div class="text-white">No items found</div>`;
    return;
  }

  el.innerHTML = items.map((it) => {
    const desc = it.item_description ?? it.description ?? "—";

    return `
      <div class="card fw-card mb-3">
        <div class="card-body text-white">
          <div class="fw-badge mb-2">${esc(it.item_name ?? "Item")}</div>
          <div class="mb-2">${esc(desc)}</div>
          <div><strong>Total uses:</strong> ${esc(it.default_uses ?? "—")}</div>
        </div>
      </div>
    `;
  }).join("");
}

function loadItems() {
  const el = document.getElementById("itemsList");
  if (el) el.innerHTML = `<div class="text-white">Loading items...</div>`;

  fetchMethod(`${API_BASE}/shop/items`, (status, data) => {
    const el2 = document.getElementById("itemsList");
    if (!el2) return;

    if (status !== 200) {
      el2.innerHTML = `<div class="text-white">Failed to load items (HTTP ${status})</div>`;
      return;
    }

    const items = (data && Array.isArray(data.items)) ? data.items : [];
    renderItems(items); // ✅ THIS is the key line
  });
}

document.addEventListener("DOMContentLoaded", function () {
  loadShop();
  loadItems();
  loadMyPoints();

  document.getElementById("refreshShopBtn")?.addEventListener("click", loadShop);
  document.getElementById("refreshItemsBtn")?.addEventListener("click", loadItems);
});
