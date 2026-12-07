//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
//=====================================================================================
// Fitness Warriors — shared fetch helper (callback style)
//=====================================================================================

// Same-origin base (works when frontend is served by bed-ca2 Express server)
const API_BASE = window.location.origin;

function getToken() {
  return localStorage.getItem("token");
}
function getUserId() {
  const raw = localStorage.getItem("userid");
  return raw ? Number(raw) : null;
}

/**
 * fetchMethod(url, callback, method="GET", data=null, token=null)
 * - Keeps "Node-style" vibe: passes a callback(status, responseData).
 * - Adds JSON + Authorization headers when needed.
 */
function fetchMethod(url, callback, method = "GET", data = null, token = null) {
  const headers = {};

  if (data) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = "Bearer " + token;

  const options = { method: method.toUpperCase(), headers };

  if (method.toUpperCase() !== "GET" && data !== null) {
    options.body = JSON.stringify(data);
  }

  fetch(url, options)
    .then((response) => {
      if (response.status === 204) return callback(response.status, {});
      response.json()
        .then((responseData) => callback(response.status, responseData))
        .catch(() => callback(response.status, {})); // non-JSON response safety
    })
    .catch((error) => {
      console.error(`Error from ${method} ${url}:`, error);
      callback(0, { message: "NETWORK_ERROR", error: String(error) });
    });
}

// small UI helpers
function esc(s){ return String(s).replace(/[&<>"']/g, (c)=>({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[c])); }

function showMsg(el, type, text){
  if (!el) return;
  if (!text) { el.innerHTML = ""; return; }
  const klass = type === "ok" ? "alert alert-success" : (type === "warn" ? "alert alert-warning" : "alert alert-danger");
  el.innerHTML = `<div class="${klass}" role="alert">${esc(text)}</div>`;
}


// Robust datetime formatter for MySQL DATETIME strings (e.g., "2026-02-05 12:34:56")
function fmtDateSafe(value){
  if (!value) return "—";
  if (typeof value === "string" && value.includes(" ") && !value.includes("T")) {
    // Convert "YYYY-MM-DD HH:MM:SS" -> "YYYY-MM-DDTHH:MM:SS"
    value = value.replace(" ", "T");
  }
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return dt.toLocaleString();
}

// Token lifetime handling (frontend-side) — matches 15 min expectation
const TOKEN_MAX_AGE_MS = 15 * 60 * 1000;

function setAuth(token, userId){
  localStorage.setItem("token", token);
  localStorage.setItem("userid", String(userId));
  localStorage.setItem("auth_saved_at", String(Date.now()));
}

function clearAuth(){
  localStorage.removeItem("token");
  localStorage.removeItem("userid");
  localStorage.removeItem("auth_saved_at");
  localStorage.removeItem("equipped_inv_id");
}

function isAuthExpired(){
  const t = getToken();
  const savedAt = Number(localStorage.getItem("auth_saved_at"));
  if (!t || !savedAt || Number.isNaN(savedAt)) return false;
  return (Date.now() - savedAt) > TOKEN_MAX_AGE_MS;
}

function enforceAuthExpiry(){
  if (isAuthExpired()){
    clearAuth();
    return true;
  }
  return false;
}
