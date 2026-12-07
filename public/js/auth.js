//---------------
//Name: Ryan Koh
//Student ID: 2523369
//Class: 1B/05
//---------------
document.addEventListener("DOMContentLoaded", function(){
  const page = document.body.getAttribute("data-fw-page");

  // -----------------------
  // LOGIN
  // -----------------------
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", function(e){
      e.preventDefault();
      const msg = document.getElementById("loginMsg");

      const identifier = document.getElementById("loginIdentifier").value.trim();
      const password = document.getElementById("loginPassword").value;

      if (!identifier) return showMsg(msg, "bad", "Username or email is required.");
      if (!password) return showMsg(msg, "bad", "Password is required.");

      //Backend accepts either {username,password} or {email,password}
      const payload = identifier.includes("@")
        ? { email: identifier, password }
        : { username: identifier, password };

      fetchMethod(`${API_BASE}/login`, (status, data)=>{
        if (status === 200 && data && data.token) {
          setAuth(data.token, data.loggedInUserId);
          showMsg(msg, "ok", "Login successful. Redirecting…");
          setTimeout(()=> window.location.href = "profile.html", 600);
        } else {
          showMsg(msg, "bad", data && (data.message || data.error) ? (data.message || data.error) : `Login failed (HTTP ${status})`);
        }
      }, "POST", payload);
    });
  }

  // -----------------------
  // REGISTER
  // -----------------------
  const registerForm = document.getElementById("registerForm");
  if (registerForm) {
    registerForm.addEventListener("submit", function(e){
      e.preventDefault();
      const msg = document.getElementById("registerMsg");

      const email = document.getElementById("regEmail").value.trim();
      const username = document.getElementById("regUsername").value.trim();
      const password = document.getElementById("regPassword").value;
      const password2 = document.getElementById("regPassword2").value;

      if (!email) return showMsg(msg, "bad", "Email is required.");
      if (!username) return showMsg(msg, "bad", "Username is required.");
      if (!password) return showMsg(msg, "bad", "Password is required.");
      if (password !== password2) return showMsg(msg, "bad", "Passwords do not match.");

      fetchMethod(`${API_BASE}/register`, (status, data)=>{
        if (status === 200 && data && data.token) {
          setAuth(data.token, data.loggedInUserId);
          showMsg(msg, "ok", "Registration successful. Redirecting…");
          setTimeout(()=> window.location.href = "profile.html", 700);
        } else {
          showMsg(msg, "bad", data && (data.message || data.error) ? (data.message || data.error) : `Register failed (HTTP ${status})`);
        }
      }, "POST", { email, username, password });
    });
  }
});
