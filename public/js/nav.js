//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
document.addEventListener("DOMContentLoaded", function () {
  const loginButton = document.getElementById("loginButton");
  const registerButton = document.getElementById("registerButton");
  const profileButton = document.getElementById("profileButton");
  const logoutButton = document.getElementById("logoutButton");

  const expired = enforceAuthExpiry();
  const token = getToken();


  if (token) {
    loginButton && loginButton.classList.add("d-none");
    registerButton && registerButton.classList.add("d-none");
    profileButton && profileButton.classList.remove("d-none");
    logoutButton && logoutButton.classList.remove("d-none");
  } else {
    loginButton && loginButton.classList.remove("d-none");
    registerButton && registerButton.classList.remove("d-none");
    profileButton && profileButton.classList.add("d-none");
    logoutButton && logoutButton.classList.add("d-none");
  }

  // highlight active page
  const page = document.body.getAttribute("data-fw-page");
  document.querySelectorAll(".nav-link[data-page]").forEach((a) => {
    if (a.getAttribute("data-page") === page) a.classList.add("active");
  });

  if (logoutButton) {
    logoutButton.addEventListener("click", function (e) {
      e.preventDefault();
      clearAuth();
      window.location.href = "index.html";
    });
  }
});


function setAuthStatusUI(){
  const el = document.getElementById("fwAuthStatus");
  if (!el) return;
  const token = getToken();
  if (token) {
    el.className = "fw-badge";
    el.textContent = "Logged in";
  } else {
    el.className = "fw-badge fw-badge-muted";
    el.textContent = "Logged out";
  }
}

document.addEventListener("DOMContentLoaded", function(){
  setAuthStatusUI();

  // Auto-logout timer: if user stays on the site, warn + logout at 15 min.
  const savedAt = Number(localStorage.getItem("auth_saved_at"));
  const token = getToken();
  if (token && savedAt && !Number.isNaN(savedAt)) {
    const remaining = TOKEN_MAX_AGE_MS - (Date.now() - savedAt);
    if (remaining > 0) {
      window.setTimeout(()=>{
        if (enforceAuthExpiry()){
          // show a small notice on current page (if present)
          const notice = document.getElementById("fwGlobalNotice");
          if (notice){
            notice.classList.remove("d-none");
            notice.classList.remove("alert-success","alert-info");
            notice.classList.add("alert-warning");
            notice.textContent = "You’ve been logged out (token expired after 15 minutes). Please log in again.";
          }
          setAuthStatusUI();
          // update navbar buttons
          const loginButton = document.getElementById("loginButton");
          const registerButton = document.getElementById("registerButton");
          const profileButton = document.getElementById("profileButton");
          const logoutButton = document.getElementById("logoutButton");
          loginButton && loginButton.classList.remove("d-none");
          registerButton && registerButton.classList.remove("d-none");
          profileButton && profileButton.classList.add("d-none");
          logoutButton && logoutButton.classList.add("d-none");
        }
      }, remaining + 50);
    }
  }
});
