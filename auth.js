// ==========================================
// NEXTDAY STOCK PREDICTOR
// AUTHENTICATION
// ==========================================

(() => {
  const client = window.supabaseClient;

  const $ = id => document.getElementById(id);

  if (!client) {
    alert("Supabase connection failed. Check supabase-client.js.");
    return;
  }

  const form = $("authForm");
  const message = $("authMessage");
  const title = $("authTitle");
  const submit = $("authSubmit");
  const switchButton = $("authSwitch");

  let mode = "signup";

  function showMessage(text, error = false) {
    message.textContent = text;
    message.style.color = error ? "#f16c7c" : "#32d6a1";
  }

  function updateMode() {
    const signup = mode === "signup";

    title.textContent = signup
      ? "Create your account"
      : "Welcome back";

    submit.textContent = signup
      ? "Create account"
      : "Log in";

    switchButton.textContent = signup
      ? "Already have an account? Log in"
      : "Need an account? Sign up";

    $("authDescription").textContent = signup
      ? "Create an account to access your personal workspace."
      : "Log in to continue to your workspace.";

    showMessage("");
  }

  switchButton.addEventListener("click", () => {
    mode = mode === "signup" ? "login" : "signup";
    updateMode();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;

    if (!email || !password) {
      showMessage("Enter your email and password.", true);
      return;
    }

    submit.disabled = true;

    showMessage(
      mode === "signup"
        ? "Creating your account..."
        : "Logging in..."
    );

    try {
      if (mode === "signup") {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin
          }
        });

        if (error) throw error;

        if (!data.session) {
          showMessage(
            "Account created! Check your email and click the confirmation link to verify your account."
          );
          return;
        }

      } else {
        const { error } = await client.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;
      }

      await checkSession();

    } catch (error) {
      showMessage(error.message || "Something went wrong.", true);

    } finally {
      submit.disabled = false;
    }
  });

  async function checkSession() {
    const { data, error } = await client.auth.getSession();

    if (error) {
      showMessage(error.message, true);
      return;
    }

    if (data.session) {
      document.body.classList.add("authenticated");

      $("authScreen").classList.add("hidden");

      $("profileEmail").textContent =
        data.session.user.email || "Account";

    } else {
      document.body.classList.remove("authenticated");

      $("authScreen").classList.remove("hidden");
    }
  }

  $("profileButton").addEventListener("click", () => {
    $("profileMenu").classList.toggle("hidden");
  });

  $("logoutButton").addEventListener("click", async () => {
    const { error } = await client.auth.signOut();

    if (error) {
      showMessage(error.message, true);
      return;
    }

    $("profileMenu").classList.add("hidden");

    document.body.classList.remove("authenticated");

    $("authScreen").classList.remove("hidden");

    mode = "login";
    updateMode();
  });

  client.auth.onAuthStateChange((_event, session) => {
    if (session) {
      document.body.classList.add("authenticated");

      $("authScreen").classList.add("hidden");

      $("profileEmail").textContent =
        session.user.email || "Account";
    } else {
      document.body.classList.remove("authenticated");

      $("authScreen").classList.remove("hidden");
    }
  });

  checkSession();
  updateMode();

})();