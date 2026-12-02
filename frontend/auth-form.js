// Local form feedback mirrors the server's credential constraints.
// The server remains authoritative for authentication and registration.
export function validateCredentials(username, password) {
  const errors = {};
  const name = username.trim();
  if (!name) errors.user = 'Informe seu nome de usuário.';
  else if (!/^[A-Za-z0-9_]{3,24}$/.test(name))
    errors.user = 'Use de 3 a 24 letras, números ou _ (sem espaços).';
  const bytes = new TextEncoder().encode(password).length;
  if (!password) errors.password = 'Informe sua senha.';
  else if (bytes < 8) errors.password = 'A senha precisa ter pelo menos 8 caracteres.';
  else if (bytes > 72) errors.password = 'A senha é muito longa. Use até 72 bytes.';
  return errors;
}
