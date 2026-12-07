//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
function renderChallenges(list){
  const wrap = document.getElementById("challengeList");
  if (!wrap) return;

  if (!Array.isArray(list) || list.length === 0) {
    wrap.innerHTML = `<div class="text-muted">No challenges found.</div>`;
    return;
  }

  const token = getToken();
  const myId = getUserId();
  const details = document.getElementById("completeDetails")?.value ?? "";

  wrap.innerHTML = `<div class="vstack gap-2">
    ${list.map((c)=>`
      <div class="card fw-card">
        <div class="card-body">
          <div class="d-flex justify-content-between flex-wrap gap-2">
            <div>
              <div class="fw-badge mb-2">Challenge #${esc(c.challenge_id)}</div>
              <div class="mb-1">${esc(c.description ?? "")}</div>
              <div class="small text-muted">Creator: ${esc(c.creator_id ?? "—")} • Reward: ${esc(c.points ?? 0)} points</div>
            </div>
            <div class="d-flex flex-wrap gap-2 align-items-start">
              <button class="btn btn-sm btn-outline-success" data-complete="${esc(c.challenge_id)}" ${token ? "" : "disabled"}>Complete</button>
              <button class="btn btn-sm btn-outline-danger" data-delete="${esc(c.challenge_id)}" ${token && myId && Number(c.creator_id)===Number(myId) ? "" : "disabled"}>Delete</button>
            </div>
          </div>
        </div>
      </div>
    `).join("")}
  </div>`;

  wrap.querySelectorAll("button[data-complete]").forEach((btn)=>{
    btn.addEventListener("click", ()=>{
      const id = btn.getAttribute("data-complete");
      completeChallenge(id);
    });
  });
  wrap.querySelectorAll("button[data-delete]").forEach((btn)=>{
    btn.addEventListener("click", ()=>{
      const id = btn.getAttribute("data-delete");
      deleteChallenge(id);
    });
  });
}

function loadChallenges(){
  fetchMethod(`${API_BASE}/challenges`, (status, data)=>{
    if (status === 200) renderChallenges(data);
    else renderChallenges([]);
  });
}

function requireLogin(msgEl){
  const token = getToken();
  if (!token) {
    showMsg(msgEl, "bad", "Login required for this action.");
    return null;
  }
  return token;
}

function createChallenge(desc, points){
  const msg = document.getElementById("chMsg");
  const token = requireLogin(msg);
  if (!token) return;

  fetchMethod(`${API_BASE}/challenges`, (status, data)=>{
    if (status === 201 || status === 200) {
      incDailyCompleteCount();
        const el = document.getElementById('dailyRemaining');
        if (el){ el.textContent = `Remaining today: ${remainingDaily()} / ${DAILY_TOTAL_LIMIT}`; }
        showCompletionToast('ok', "Challenge created.");
      loadChallenges();
    } else {
      showMsg(msg, "bad", data && data.message ? data.message : `Create failed (HTTP ${status})`);
    }
  }, "POST", { description: desc, points }, token);
}

function deleteChallenge(id){
  const msg = document.getElementById("chMsg");
  const token = requireLogin(msg);
  if (!token) return;

  if (!confirm(`Delete challenge #${id}? (creator-only)`)) return;

  fetchMethod(`${API_BASE}/challenges/${id}`, (status, data)=>{
  if (status === 204 || status === 200) {
    showCompletionToast('ok', "Deleted.");
    loadChallenges();
  } else {
    showMsg(msg, "bad", data && data.message ? data.message : `Delete failed (HTTP ${status})`);
  }
}, "DELETE", {}, token);
}

function completeChallenge(id){
  const msg = document.getElementById("chMsg");
  const token = requireLogin(msg);
  if (!token) return;

  const details = document.getElementById("completeDetails")?.value ?? "";

  fetchMethod(`${API_BASE}/challenges/${id}/complete`, (status, data)=>{
    if (status === 200) {
      const gained = data && (data.points_awarded ?? data.pointsAwarded);
      const text = data && data.message ? data.message : "Completed!";
      incDailyCompleteCount();
        const el = document.getElementById('dailyRemaining');
        if (el){ el.textContent = `Remaining today: ${remainingDaily()} / ${DAILY_TOTAL_LIMIT}`; }
        showCompletionToast('ok', gained != null ? `${text} (+${gained} points)` : text);
      // points may have changed; refresh list (and profile if open elsewhere)
      loadChallenges();
    } else {
      showMsg(msg, "bad", data && data.message ? data.message : `Complete failed (HTTP ${status})`);
    }
  }, "POST", { details }, token);
}

document.addEventListener("DOMContentLoaded", function(){
  loadChallenges();
  document.getElementById("refreshChallengesBtn")?.addEventListener("click", loadChallenges);

  const form = document.getElementById("createChallengeForm");
  form && form.addEventListener("submit", function(e){
    e.preventDefault();
    const msg = document.getElementById("chMsg");
    const desc = document.getElementById("newChDesc").value.trim();
    const points = Number(document.getElementById("newChPoints").value);

    if (!desc) return showMsg(msg, "bad", "Description is required.");
    if (!Number.isFinite(points) || points <= 0) return showMsg(msg, "bad", "Points must be a positive number.");

    createChallenge(desc, points);
    form.reset();
  });
});


const DAILY_TOTAL_LIMIT = 10;

function todayKey(){
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth()+1).padStart(2,"0");
  const dd = String(d.getDate()).padStart(2,"0");
  return `${yyyy}-${mm}-${dd}`;
}

function getDailyCompleteCount(){
  const uid = getUserId();
  if (!uid) return 0;
  const k = `daily_complete_count_${uid}_${todayKey()}`;
  const n = Number(localStorage.getItem(k));
  return Number.isFinite(n) ? n : 0;
}

function incDailyCompleteCount(){
  const uid = getUserId();
  if (!uid) return;
  const k = `daily_complete_count_${uid}_${todayKey()}`;
  const n = getDailyCompleteCount();
  localStorage.setItem(k, String(n+1));
}

function remainingDaily(){
  return Math.max(0, DAILY_TOTAL_LIMIT - getDailyCompleteCount());
}


function showCompletionToast(type, text){
  const el = document.getElementById("challengeToast");
  if (!el) return;
  el.classList.remove("d-none","alert-success","alert-danger","alert-warning","alert-info");
  el.classList.add(type === "ok" ? "alert-success" : type === "warn" ? "alert-warning" : "alert-danger");
  el.textContent = text;
  // ensure visible even if user is at bottom
  el.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

document.addEventListener("DOMContentLoaded", function(){
  const el = document.getElementById("dailyRemaining");
  if (el){
    el.textContent = `Remaining today: ${remainingDaily()} / ${DAILY_TOTAL_LIMIT}`;
  }
});
