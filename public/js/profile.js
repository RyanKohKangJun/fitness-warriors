//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
function getKnownEquippedInvId(){
  const raw = localStorage.getItem("equipped_inv_id");
  return raw ? Number(raw) : null;
}
function setKnownEquippedInvId(invId){
  if (invId == null) localStorage.removeItem("equipped_inv_id");
  else localStorage.setItem("equipped_inv_id", String(invId));
}

function requireProfileLogin(){
  const msg = document.getElementById("profileMsg");
  const token = getToken();
  const uid = getUserId();

  if (!token || !uid) {
    showMsg(msg, "bad", "You must login first.");
    setTimeout(()=> window.location.href="login.html", 800);
    return null;
  }
  return { token, uid };
}

function loadProfile(){
  const auth = requireProfileLogin();
  if (!auth) return;

  const { token, uid } = auth;
  const msg = document.getElementById("profileMsg");
  showMsg(msg, "warn", "Loading profile…");

  fetchMethod(`${API_BASE}/users/${uid}`, (status, data)=>{
    if (status === 200 && data) {
      document.getElementById("pfUsername").textContent = data.username ?? "—";
      document.getElementById("pfUserId").textContent = String(data.user_id ?? uid);
      document.getElementById("pfPoints").textContent = String(data.points ?? 0);
      document.getElementById("pfCreated").textContent = data.created_on ? new Date(data.created_on).toLocaleString() : "—";
      document.getElementById("pfLastOnline").textContent = data.last_login_on ? new Date(data.last_login_on).toLocaleString() : "—";
      showMsg(msg, "ok", "Profile loaded.");
    } else {
      showMsg(msg, "bad", data && data.message ? data.message : `Failed to load profile (HTTP ${status})`);
    }
  }, "GET", null, token);
}

function renderInventory(items) {
  const el = document.getElementById("invList");
  if (!el) return;

  if (!Array.isArray(items) || items.length === 0) {
    el.innerHTML = '<div class="text-white">Inventory empty</div>';
    return;
  }

  const knownEquipped = getKnownEquippedInvId();

  el.innerHTML = items.map((inv) => {
    const invId = inv.inv_id ?? inv.insert_id;
    const isEquipped =
      Number(inv.is_equipped) === 1 ||
      (knownEquipped != null && Number(knownEquipped) === Number(invId));

    return `
      <div class="card fw-card mb-2">
        <div class="card-body text-white">
          <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
            <div>
              <h5 class="mb-1">${inv.item_name}</h5>
              <div class="small mb-2">${inv.item_description || "—"}</div>

              <div class="mb-1">
                <strong>Buff:</strong> ${inv.buff_type || "—"}
                ${inv.buff_value != null ? `(${inv.buff_value})` : ""}
              </div>

              <div>
                <strong>Uses:</strong> ${inv.uses_left} / ${inv.default_uses ?? "—"}
              </div>

              ${isEquipped ? `<span class="badge bg-success mt-2">Equipped</span>` : ""}
            </div>

            <div class="text-end d-flex flex-column gap-2" style="min-width:120px;">
              ${
                isEquipped
                  ? `<button class="btn btn-sm btn-warning"
                       onclick="unequip(${invId})">
                       Unequip
                     </button>`
                  : `<button class="btn btn-sm btn-success"
                       onclick="equip(${invId})">
                       Equip
                     </button>`
              }

              <button class="btn btn-sm btn-danger"
                onclick="deleteInv(${invId})">
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function loadInventory() {
  const token = getToken();
  const el = document.getElementById("invList");
  if (!el) return;

  if (!token) {
    el.innerHTML = '<div class="text-white">Please log in to view inventory.</div>';
    return;
  }

  el.innerHTML = '<div class="text-white">Loading inventory…</div>';

  fetchMethod(`${API_BASE}/inventory`, (status, data) => {
    if (status !== 200 || !data) {
      el.innerHTML = `<div class="text-white">Failed to load inventory (HTTP ${status})</div>`;
      return;
    }

    const items = Array.isArray(data.inventory) ? data.inventory : [];
    renderInventory(items);
  }, "GET", null, token);
}

function equip(invId){
  const msg = document.getElementById("profileMsg");
  const token = getToken();
  showMsg(msg, "warn", `Equipping inv_id=${invId}…`);

  fetchMethod(`${API_BASE}/inventory/equip/${invId}`, (status, data)=>{
    if (status === 200) {
      if (data && data.active && data.active.inv_id != null) setKnownEquippedInvId(data.active.inv_id);
      else setKnownEquippedInvId(invId);
      showMsg(msg, "ok", data && data.message ? data.message : "Equipped.");
      loadInventory();
    } else {
      showMsg(msg, "bad", data && data.message ? data.message : `Equip failed (HTTP ${status})`);
    }
  }, "POST", {}, token);
}

function unequip(invId){
  const msg = document.getElementById("profileMsg");
  const token = getToken();
  showMsg(msg, "warn", `Unequipping inv_id=${invId}…`);

  fetchMethod(`${API_BASE}/inventory/unequip/${invId}`, (status, data)=>{
    if (status === 200) {
      const known = getKnownEquippedInvId();
      if (known != null && Number(known) === Number(invId)) setKnownEquippedInvId(null);
      showMsg(msg, "ok", data && data.message ? data.message : "Unequipped.");
      loadInventory();
    } else {
      showMsg(msg, "bad", data && data.message ? data.message : `Unequip failed (HTTP ${status})`);
    }
  }, "POST", {}, token);
}

function deleteInv(invId){
  const msg = document.getElementById("profileMsg");
  const token = getToken();

  if (!token) {
    showMsg(msg, "bad", "You must be logged in to delete items.");
    return;
  }

  if (!confirm(`Delete inventory item inv_id=${invId}? This cannot be undone.`)) return;

  showMsg(msg, "warn", `Deleting inv_id=${invId}…`);

  fetchMethod(`${API_BASE}/inventory/${invId}`, (status, data) => {

    if (status === 200 || status === 204) {
      showMsg(msg, "ok", (data && data.message) ? data.message : "Deleted.");
      // If the deleted item was tracked as equipped, clear the UI hint too
      const known = getKnownEquippedInvId();
      if (known != null && Number(known) === Number(invId)) setKnownEquippedInvId(null);

      loadInventory();
    } else {
      showMsg(msg, "bad", data && data.message ? data.message : `Delete failed (HTTP ${status})`);
    }
  }, "DELETE", null, token);
}


document.addEventListener("DOMContentLoaded", function(){
  loadProfile();
  loadInventory();
  loadCompletions();
  document.getElementById("refreshInvBtn")?.addEventListener("click", loadInventory);
});


function renderInventorySlots(items){
  const listEl = document.getElementById("invList");
  if (!listEl) return;

  const cap = 10; //desired UI slots
  const arr = Array.isArray(items) ? items.slice(0, cap) : [];
  const equippedId = Number(localStorage.getItem("equipped_inv_id"));

  const rows = [];
  for (let i=0;i<cap;i++){
    const inv = arr[i];
    if (!inv){
      rows.push(`
        <li class="list-group-item fw-card d-flex justify-content-between align-items-center">
          <div class="text-muted">Slot ${i+1}: (empty)</div>
          <span class="text-muted small">—</span>
        </li>
      `);
      continue;
    }
    const invId = Number(inv.inv_id ?? inv.insert_id ?? inv.id);
    const uses = inv.uses_left ?? inv.uses ?? "—";
    const name = inv.item_name ?? inv.name ?? "Item";
    const isEq = equippedId && invId === equippedId;

    rows.push(`
      <li class="list-group-item fw-card">
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div>
            <div><strong>Slot ${i+1}: ${esc(name)}</strong> ${isEq ? '<span class="fw-badge ms-2">Equipped</span>' : ''}</div>
            <div class="small text-muted">Inventory ID: ${esc(invId)} • Uses left: ${esc(uses)}</div>
          </div>
          <div class="d-flex gap-2">
            <button class="btn btn-sm btn-outline-success" onclick="equipItem(${invId})">Equip</button>
            <button class="btn btn-sm btn-outline-secondary" onclick="unequipItem(${invId})">Unequip</button>
            <button class="btn btn-sm btn-danger" onclick="deleteInv(${invId})">Delete</button>
          </div>
        </div>
      </li>
    `);
  }

  listEl.innerHTML = `<ul class="list-group">${rows.join("")}</ul>`;
}


function loadCompletions() {
  const el = document.getElementById("completionList");
  if (!el) return;

  const token = getToken();
  const uid = getUserId();

  if (!token || !uid) {
    el.innerHTML = '<div class="text-white">Please log in to view completions.</div>';
    return;
  }

  el.innerHTML = '<div class="text-white">Loading completions…</div>';

  fetchMethod(`${API_BASE}/users/${uid}/completions`, (status, data) => {
    if (status !== 200 || !data) {
      el.innerHTML = `<div class="text-white">Failed to load completions (HTTP ${status})</div>`;
      return;
    }

    const comps = data.completions;
    if (!Array.isArray(comps) || comps.length === 0) {
      el.innerHTML = '<div class="text-white">No completions yet</div>';
      return;
    }

    el.innerHTML = `
      <div class="table-responsive">
        <table class="table table-dark table-striped align-middle mb-0">
          <thead>
            <tr>
              <th style="width: 120px;">Challenge #</th>
              <th>Challenge Description</th>
              <th>Your Notes</th>
              <th style="width: 140px;">Points Earned</th>
            </tr>
          </thead>
          <tbody>
            ${comps.map((c) => `
              <tr>
                <td>#${c.challenge_id}</td>
                <td>${c.challenge_description || "—"}</td>
                <td>${c.completion_details || "—"}</td>
                <td>${c.points_earned ?? "—"}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }, "GET", null, token);
}