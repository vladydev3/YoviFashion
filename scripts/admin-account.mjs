import { createClient } from '@supabase/supabase-js';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { z } from 'zod';

const [operation] = process.argv.slice(2);

async function administerAccount() {
  if (operation !== 'provision' && operation !== 'reset') throw new Error('Operación inválida.');
  const { SUPABASE_URL, APP_SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !APP_SUPABASE_SECRET_KEY) {
    throw new Error('Configura SUPABASE_URL y APP_SUPABASE_SECRET_KEY en .env.admin.');
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Ejecuta el comando en una terminal interactiva.');
  const url = new URL(SUPABASE_URL);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('Usa HTTPS o una instancia local.');
  }

  const supabase = createClient(url.origin, APP_SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const registered = await supabase.rpc('admin_account_id');
  if (registered.error) throw new Error('No pudimos comprobar la cuenta administrativa.');
  if (operation === 'provision' && registered.data) throw new Error('Ya existe una cuenta administrativa autorizada.');
  if (operation === 'reset' && !registered.data) throw new Error('Todavía no hay una cuenta administrativa autorizada.');

  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) process.stdout.write(chunk);
      callback();
    },
  });
  const input = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  input.on('SIGINT', () => input.close());
  async function readSecret(prompt) {
    process.stdout.write(prompt);
    muted = true;
    try {
      return await input.question('');
    } finally {
      muted = false;
      process.stdout.write('\n');
    }
  }

  let email;
  let password;
  try {
    if (operation === 'provision') {
      email = (await input.question('Correo interno de la cuenta: ')).trim();
      if (!z.email().safeParse(email).success) throw new Error('Introduce un correo interno válido.');
    }
    password = await readSecret('Contraseña: ');
    if (Array.from(password).length < 16 || Buffer.byteLength(password, 'utf8') > 72) {
      throw new Error('Usa al menos 16 caracteres y un máximo de 72 bytes.');
    }
    const confirmation = await readSecret('Repite la contraseña: ');
    if (confirmation !== password) throw new Error('Las contraseñas no coinciden.');
  } finally {
    input.close();
  }

  if (operation === 'reset') {
    const { error } = await supabase.auth.admin.updateUserById(registered.data, { password });
    if (error) throw new Error('No pudimos actualizar la contraseña.');
    console.log('Contraseña actualizada.');
    return;
  }

  const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error('No pudimos crear la cuenta de autenticación.');
  const { error: installError } = await supabase.rpc('admin_install_account', { p_user_id: data.user.id });
  if (installError) {
    const installed = await supabase.rpc('admin_account_id');
    if (installed.data !== data.user.id) {
      if (!installed.error) {
        const cleanup = await supabase.auth.admin.deleteUser(data.user.id);
        if (!cleanup.error) throw new Error('No se pudo autorizar la cuenta. Se retiró el alta de autenticación.');
      }
      throw new Error('El alta quedó pendiente de verificar. Revisa el usuario creado en Auth y la fila autorizada antes de repetir.');
    }
  }
  console.log('Cuenta administrativa autorizada.');
}

try {
  await administerAccount();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
