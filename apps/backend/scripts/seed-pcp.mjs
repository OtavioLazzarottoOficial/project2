// Cria o primeiro usuário PCP, se ainda não existir nenhum usuário PCP.
// Lê SEED_PCP_NAME, SEED_PCP_EMAIL e SEED_PCP_PASSWORD do .env do backend.
import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import pg from 'pg';

loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));

const name = process.env.SEED_PCP_NAME?.trim() || 'PCP';
const email = process.env.SEED_PCP_EMAIL?.trim().toLowerCase();
const password = process.env.SEED_PCP_PASSWORD ?? '';

if (!email || password.length < 8 || password === 'troque-esta-senha') {
  console.error(
    'Defina SEED_PCP_EMAIL e SEED_PCP_PASSWORD (mínimo 8 caracteres) no apps/backend/.env antes de rodar o seed.',
  );
  process.exit(1);
}

const connectionString = process.env.DATABASE_URL.replace(/\?schema=.*$/, '');
const client = new pg.Client({ connectionString });

await client.connect();

try {
  const existing = await client.query(
    "SELECT 1 FROM users WHERE role = 'PCP' LIMIT 1",
  );

  if (existing.rowCount > 0) {
    console.log('Já existe um usuário PCP. Nada foi alterado.');
  } else {
    await client.query(
      `INSERT INTO users (id, name, email, password_hash, role, active)
       VALUES ($1, $2, $3, $4, 'PCP', true)`,
      [randomUUID(), name, email, await bcrypt.hash(password, 8)],
    );
    console.log(`Usuário PCP criado: ${email}`);
  }
} finally {
  await client.end();
}
