(function () {
  var AUTH_KEY = "likestudio_admin_auth_v3";
  
  // Wait for app-config to load
  function getApiBase() {
    return (window.APP_CONFIG && window.APP_CONFIG.API_BASE_URL) 
      ? window.APP_CONFIG.API_BASE_URL 
      : 'http://localhost:8111';
  }

  function now() {
    return Date.now();
  }

  function writeSession(token, expiresIn) {
    try {
      localStorage.setItem(
        AUTH_KEY,
        JSON.stringify({
          token: token,
          expires_at: now() + (expiresIn * 1000),
          created_at: now()
        })
      );
    } catch (e) {
      console.error('Error writing to localStorage:', e);
    }
  }

  function getSession() {
    var raw = localStorage.getItem(AUTH_KEY);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  function isAuthenticated() {
    var session = getSession();
    if (!session || !session.token) {
      return false;
    }
    
    // Check if token has expired
    if (Number(session.expires_at) <= now()) {
      localStorage.removeItem(AUTH_KEY);
      return false;
    }
    
    return true;
  }

  function getToken() {
    var session = getSession();
    return session ? session.token : null;
  }

  function createOverlay() {
    var overlay = document.createElement("div");
    overlay.id = "admin-auth-overlay";
    overlay.className = "auth-overlay";
    overlay.innerHTML =
      '<div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="admin-auth-title">' +
      '<img class="brand-logo" src="../assets/imgs/logo.png" alt="" />' +
      '<h2 id="admin-auth-title">Panel de Like Studio</h2>' +
      '<form id="admin-auth-form">' +
      '<div><label for="admin-user">Usuario</label>' +
      '<input id="admin-user" autocomplete="username" autocapitalize="none" required /></div>' +
      '<div><label for="admin-pass">Contraseña</label>' +
      '<input id="admin-pass" type="password" autocomplete="current-password" required /></div>' +
      '<button class="btn btn-full" type="submit">Entrar</button>' +
      '<p id="admin-auth-error" class="form-message error" role="alert"></p>' +
      "</form>" +
      "</div>";
    return overlay;
  }

  var openedLoggedOut = !isAuthenticated();

  function mountAuthGate() {
    if (isAuthenticated()) return;

    // Remove existing overlay if present
    var existing = document.getElementById("admin-auth-overlay");
    if (existing) {
      existing.remove();
    }

    var overlay = createOverlay();
    document.body.appendChild(overlay);

    var form = document.getElementById("admin-auth-form");
    var user = document.getElementById("admin-user");
    var pass = document.getElementById("admin-pass");
    var error = document.getElementById("admin-auth-error");

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      
      // Disable button during request
      var button = form.querySelector("button");
      button.disabled = true;
      error.textContent = "";

      // Send login request to backend
      fetch(getApiBase() + "/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          username: user.value,
          password: pass.value
        })
      })
      .then(function(response) {
        if (response.ok) {
          return response.json();
        } else {
          throw new Error("Invalid credentials");
        }
      })
      .then(function(data) {
        // Store token and expiry
        writeSession(data.access_token, data.expires_in);
        overlay.remove();
        // The page tried to load without a session: load it again. When the
        // session expired halfway, stay put so nothing typed is lost.
        if (openedLoggedOut) window.location.reload();
      })
      .catch(function(err) {
        error.textContent = "Usuario o contraseña incorrectos, o no hay conexión.";
        button.disabled = false;
      });
    });
  }

  window.likestudioAdminLogout = function () {
    localStorage.removeItem(AUTH_KEY);
    // Don't reload - just show the auth gate
    mountAuthGate();
  };

  window.likestudioGetAuthToken = function () {
    return getToken();
  };

  window.likestudioIsAuthenticated = function () {
    return isAuthenticated();
  };

  // Mark auth as ready
  window.LIKESTUDIO_AUTH_READY = true;

  // Helper to wait for auth to be ready
  window.waitForAuth = function(timeout = 5000) {
    return new Promise((resolve) => {
      if (window.likestudioGetAuthToken && typeof window.likestudioGetAuthToken === 'function') {
        resolve();
        return;
      }
      
      const startTime = Date.now();
      const checkInterval = setInterval(() => {
        if (window.likestudioGetAuthToken && typeof window.likestudioGetAuthToken === 'function') {
          clearInterval(checkInterval);
          resolve();
        } else if (Date.now() - startTime > timeout) {
          clearInterval(checkInterval);
          console.warn('Auth not ready after timeout');
          resolve();
        }
      }, 50);
    });
  };

  // Mount auth gate when DOM is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAuthGate);
  } else {
    mountAuthGate();
  }
})();
