import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SELF_PATH = path.resolve(ROOT, 'scripts/check-secrets.mjs')
const JWT_PATTERN = /eyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g
const SECRET_PATTERNS = [
  { name: 'service_role', regex: /service_role/i },
  { name: 'sb_secret_', regex: /sb_secret_/i },
]

const findings = []

function decodeJwtRole(token) {
  try {
    const payload = token.split('.')[1]
    const json = Buffer.from(payload, 'base64url').toString('utf8')
    const parsed = JSON.parse(json)
    return typeof parsed.role === 'string' ? parsed.role : null
  } catch {
    return null
  }
}

function scanTextFile(filePath, { allowAnonJwtInGitignoredEnv = false } = {}) {
  if (path.resolve(filePath) === SELF_PATH) return
  const rel = path.relative(ROOT, filePath)
  const content = fs.readFileSync(filePath, 'utf8')

  for (const { name, regex } of SECRET_PATTERNS) {
    if (regex.test(content)) {
      findings.push(`${rel}: yasaklı anahtar ifadesi bulundu (${name})`)
    }
  }

  const jwts = content.match(JWT_PATTERN) ?? []
  for (const token of jwts) {
    if (allowAnonJwtInGitignoredEnv) {
      const role = decodeJwtRole(token)
      if (role !== 'anon') {
        findings.push(`${rel}: anon dışı veya okunamayan JWT bulundu (rol: ${role ?? 'bilinmiyor'})`)
      }
    } else {
      findings.push(`${rel}: kaynak/kök dosyasında uzun JWT (eyJ...) bulundu`)
    }
  }
}

function walkDir(dirPath, visitor) {
  if (!fs.existsSync(dirPath)) return
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue
    const fullPath = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      walkDir(fullPath, visitor)
    } else if (entry.isFile()) {
      visitor(fullPath)
    }
  }
}

// 1. .gitignore içinde .env kontrolü
const gitignorePath = path.join(ROOT, '.gitignore')
if (!fs.existsSync(gitignorePath)) {
  findings.push('.gitignore dosyası bulunamadı')
} else {
  const gitignoreLines = fs
    .readFileSync(gitignorePath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
  if (!gitignoreLines.includes('.env')) {
    findings.push('.gitignore içinde ".env" satırı eksik')
  }
}

// 2. Git'te izlenen .env dosyası var mı?
try {
  const trackedEnv = execSync('git ls-files ".env*"', { cwd: ROOT, encoding: 'utf8' })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && s !== '.env.example')
  for (const file of trackedEnv) {
    findings.push(`${file}: .env dosyası git tarafından izleniyor`)
  }
} catch {
  // git yoksa atla
}

// 3. src/ ve public/ altında .env veya gizli anahtar taraması
for (const dir of ['src', 'public', 'scripts']) {
  walkDir(path.join(ROOT, dir), (fullPath) => {
    const base = path.basename(fullPath)
    const rel = path.relative(ROOT, fullPath)
    if (base === '.env' || (base.startsWith('.env.') && base !== '.env.example')) {
      findings.push(`${rel}: istemci klasöründe .env dosyası yasak`)
      return
    }
    if (/\.(ts|tsx|js|jsx|mjs|cjs|json|css|html|svg)$/i.test(base)) {
      scanTextFile(fullPath)
    }
  })
}

// 4. Kök dizindeki dosyaları tara
for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (!entry.isFile()) continue
  const fullPath = path.join(ROOT, entry.name)
  if (entry.name === '.env' || (entry.name.startsWith('.env.') && entry.name !== '.env.example')) {
    scanTextFile(fullPath, { allowAnonJwtInGitignoredEnv: true })
    continue
  }
  if (/\.(ts|tsx|js|jsx|mjs|cjs|json|html|example)$/i.test(entry.name) || entry.name === '.env.example') {
    scanTextFile(fullPath)
  }
}

if (findings.length > 0) {
  console.error('❌ Gizli anahtar / güvenlik taraması başarısız:')
  for (const item of findings) {
    console.error(` - ${item}`)
  }
  process.exit(1)
}

console.log('✓ check:secrets temiz: service_role, sızdırılmış JWT ve izlenen .env bulunamadı.')
