//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
function renderUsersTable(users){
  const tbody = document.getElementById("usersTbody");
  if (!tbody) return;
  if (!Array.isArray(users) || users.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-muted">No users found.</td></tr>`;
    return;
  }

  tbody.innerHTML = users.map((u, idx)=>`
    <tr>
      <td>${idx+1}</td>
      <td><span class="fw-badge">${esc(u.username ?? "—")}</span></td>
      <td class="text-end">${esc(u.points ?? 0)}</td>
      <td>${esc(fmtDateSafe(u.created_on))}</td>
      <td>${esc(fmtDateSafe(u.last_login_on))}</td>
    </tr>
  `).join("");
}

function loadLeaderboard(){
  fetchMethod(`${API_BASE}/users`, (status, data)=>{
    if (status === 200) renderUsersTable(data);
    else renderUsersTable([]);
  });
}

function renderSearchResults(data){
  const resultsEl = document.getElementById("userSearchResults");
  if (!resultsEl) return;

  if (Array.isArray(data) && data.length > 0) {
    resultsEl.innerHTML = `
      <div class="list-group">
        ${data.map((u)=>`
          <div class="list-group-item fw-card">
            <div class="d-flex justify-content-between flex-wrap gap-2">
              <div><strong>${esc(u.username ?? "—")}</strong> <span class="text-muted">(#${esc(u.user_id)})</span></div>
              <div class="fw-badge">🪙 ${esc(u.points ?? 0)}</div>
            </div>
            <div class="small text-muted mt-1">Created: ${esc(fmtDateSafe(u.created_on))} • Last online: ${esc(fmtDateSafe(u.last_login_on))}</div>
          </div>
        `).join("")}
      </div>
    `;
  } else {
    resultsEl.innerHTML = `<div class="text-muted">No matches.</div>`;
  }
}

document.addEventListener("DOMContentLoaded", function(){
  loadLeaderboard();

  const refreshBtn = document.getElementById("refreshUsersBtn");
  refreshBtn && refreshBtn.addEventListener("click", loadLeaderboard);

  const form = document.getElementById("userSearchForm");
  const input = document.getElementById("userSearchInput");
  const msg = document.getElementById("userSearchMsg");

  form && form.addEventListener("submit", function(e){
    e.preventDefault();
    const username = input.value.trim();
    if (!username) return showMsg(msg, "bad", "Please type a username to search.");

    showMsg(msg, "warn", "Searching…");
    fetchMethod(`${API_BASE}/users/search?username=${encodeURIComponent(username)}`, (status, data)=>{
      if (status === 200) {
        const list = (data && Array.isArray(data.users)) ? data.users : (Array.isArray(data) ? data : []);
        showMsg(msg, "ok", `Found ${list.length} result(s).`);
        renderSearchResults(list);
      } else {
        showMsg(msg, "bad", data && data.message ? data.message : `Search failed (HTTP ${status})`);
        renderSearchResults([]);
      }
    });
  });
});
