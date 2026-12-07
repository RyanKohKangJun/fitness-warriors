//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
document.addEventListener("DOMContentLoaded", function(){
  const expired = enforceAuthExpiry();

  const token = getToken();
  const uid = localStorage.getItem("userid");

  const statusEl = document.getElementById("homeAuthStatus");
  if (statusEl){
    statusEl.textContent = token ? "Logged in" : "Logged out";
  }

  const uidEl = document.getElementById("homeUserIdStatus");
  if (uidEl){
    uidEl.textContent = token ? (uid || "—") : "—";
  }

  if (expired){
    const notice = document.getElementById("fwGlobalNotice");
    if (notice){
      notice.classList.remove("d-none");
      notice.classList.add("alert-warning");
      notice.textContent = "You’ve been logged out (session expired). Please log in again.";
    }
    if (typeof setAuthStatusUI === "function") setAuthStatusUI();
  }
});