import { useState, type FormEvent } from "react";
import { ACCOUNTS, DEMO_PASSWORD, authenticate, type Account } from "../accounts";

export function Login({ onSignIn }: { onSignIn: (account: Account) => void }) {
  const [username, setUsername] = useState(ACCOUNTS[0].username);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [error, setError] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const account = authenticate(username, password);
    if (!account) {
      setError("That username and password do not match a demo account.");
      return;
    }
    setError("");
    onSignIn(account);
  };

  return (
    <main className="login">
      <div className="login-copy">
        <p className="eyebrow">Mini Netflix</p>
        <h1>Sign in to a demo account</h1>
        <p>
          Five local accounts are built in. Each one starts with a different watch history, so Top picks and the
          experiment bench change when you switch people. The password for every account is <strong>{DEMO_PASSWORD}</strong>.
          Nothing is sent to a server.
        </p>
      </div>
      <form className="login-card" onSubmit={submit}>
        <div className="account-grid">
          {ACCOUNTS.map((account) => (
            <button
              key={account.id}
              type="button"
              className={username === account.username ? "account on" : "account"}
              onClick={() => {
                setUsername(account.username);
                setPassword(DEMO_PASSWORD);
                setError("");
              }}
            >
              <strong>{account.name}</strong>
              <span>@{account.username}</span>
              <em>{account.taste}</em>
            </button>
          ))}
        </div>
        <label htmlFor="username">Username</label>
        <input id="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error ? <p className="login-error">{error}</p> : null}
        <button type="submit" className="btn solid">
          Sign in
        </button>
      </form>
    </main>
  );
}
