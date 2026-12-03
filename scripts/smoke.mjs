#!/usr/bin/env node
/**
 * URBINIX API smoke matrix.
 *
 * Usage:  node scripts/smoke.mjs [baseUrl]
 * Default base URL: http://127.0.0.1:8000
 *
 * Exercises auth, RBAC, complaint lifecycle, emergency dispatch, waste reporting,
 * transit arrivals, analytics and CSV export against a running server.
 * Exits non-zero if any check fails.
 */

const BASE = (process.argv[2] || process.env.URBINIX_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

let passed = 0
const failures = []

async function call(method, path, token, body) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  let data = null
  try { data = await response.json() } catch { /* non-JSON (CSV/health edge) */ }
  return { status: response.status, data }
}

function check(label, condition, extra = '') {
  if (condition) {
    passed += 1
    console.log(`  ✓ ${label}${extra ? ` — ${extra}` : ''}`)
  } else {
    failures.push(label)
    console.log(`  ✗ ${label}${extra ? ` — ${extra}` : ''}`)
  }
}

async function login(email, password) {
  const { status, data } = await call('POST', '/api/auth/login', null, { email, password })
  if (status !== 200 || !data?.token) throw new Error(`login failed for ${email} (${status})`)
  return data.token
}

const demoPassword = process.env.URBINIX_CITIZEN_PASSWORD || 'Citizen@123'

console.log(`URBINIX smoke matrix → ${BASE}\n`)

const health = await call('GET', '/api/health')
console.log('health')
check('health endpoint ok', health.status === 200 && health.data?.status === 'ok',
  `${health.data?.version ?? '?'} · ${health.data?.databaseEngine ?? '?'} · ${health.data?.inference?.engine ?? '?'}`)

const admin = await login('admin@uribinix.in', 'Admin@123')
const officer = await login('officer@uribinix.in', 'Officer@123')
const citizen = await login('citizen@uribinix.in', demoPassword)

console.log('\ncomplaint lifecycle')
let { status, data } = await call('GET', '/api/complaints?status=submitted&limit=2', admin)
check('queue readable by admin', status === 200 && Array.isArray(data?.items) && data.items.length > 0,
  `${data?.total ?? 0} submitted`)
const complaintId = data?.items?.[0]?.id

if (complaintId) {
  let r = await call('PATCH', `/api/complaints/${complaintId}`, admin, { status: 'verified' })
  check('submitted → verified', r.status === 200 && r.data?.status === 'verified')

  const officers = await call('GET', '/api/admin/users?role=officer', admin)
  const assignee = officers.data?.items?.[0]?.id
  r = await call('PATCH', `/api/complaints/${complaintId}`, admin, { assignedTo: assignee })
  check('assignment to officer', r.status === 200 && r.data?.assignedTo === assignee, r.data?.assignee ?? '')

  r = await call('PATCH', `/api/complaints/${complaintId}`, officer, { status: 'assigned' })
  check('officer moves to assigned', r.status === 200 && r.data?.status === 'assigned')

  r = await call('PATCH', `/api/complaints/${complaintId}`, officer, { status: 'in_progress' })
  check('officer moves to in progress', r.status === 200 && r.data?.status === 'in_progress')

  r = await call('PATCH', `/api/complaints/${complaintId}`, citizen, { status: 'resolved' })
  check('citizen cannot change status (403)', r.status === 403)

  r = await call('PATCH', `/api/complaints/${complaintId}`, officer,
    { status: 'resolved', resolutionNote: 'Closed by smoke test.' })
  check('officer resolves with note', r.status === 200 && r.data?.status === 'resolved')

  r = await call('PATCH', `/api/complaints/${complaintId}`, admin, { status: 'submitted' })
  check('illegal transition rejected (409)', r.status === 409)

  r = await call('GET', `/api/complaints/${complaintId}`, admin)
  check('audit timeline recorded', r.status === 200 && (r.data?.timeline?.length ?? 0) >= 5,
    `${r.data?.timeline?.length ?? 0} events`)
}

console.log('\naccess control')
let r = await call('GET', '/api/admin/users', admin)
check('admin lists users', r.status === 200 && r.data?.total > 0, `${r.data?.total ?? 0} accounts`)
r = await call('GET', '/api/admin/users', officer)
check('officer blocked from user admin (403)', r.status === 403)
r = await call('GET', '/api/admin/users', null)
check('anonymous blocked from user admin (401)', r.status === 401)
r = await call('POST', '/api/emergency/requests', null, { type: 'medical', lat: 12.93, lng: 77.62 })
check('anonymous cannot raise emergency (401)', r.status === 401)

console.log('\ntransit')
r = await call('GET', '/api/transit/arrivals?stopId=1')
check('arrivals at Majestic', r.status === 200 && (r.data?.arrivals?.length ?? 0) > 0,
  `${r.data?.arrivals?.length ?? 0} routes · next ${r.data?.arrivals?.[0]?.etas?.[0] ?? '?'} min`)
r = await call('GET', '/api/transit/analytics')
check('network analytics', r.status === 200 && r.data?.summary?.routes === 8,
  `${r.data?.punctuality?.onTimePct ?? '?'}% simulated punctuality`)
r = await call('GET', '/api/transit/vehicles')
check('fleet feed', r.status === 200 && (r.data?.items?.length ?? 0) > 0, `${r.data?.items?.length ?? 0} vehicles`)

console.log('\nemergency')
r = await call('GET', '/api/emergency/summary')
check('summary + units', r.status === 200 && r.data?.units > 0,
  `${r.data?.units ?? 0} units · ${r.data?.available ?? 0} available`)
r = await call('POST', '/api/emergency/requests', citizen,
  { type: 'medical', lat: 12.9352, lng: 77.6245, address: 'Koramangala 5th Block', description: 'Smoke test.' })
check('citizen raises request + dispatch', r.status === 201 && Boolean(r.data?.ref),
  `${r.data?.ref ?? ''} → ${r.data?.unit ?? 'queued'} · ETA ${r.data?.etaMin ?? '—'} min`)
const emergencyId = r.data?.id
if (emergencyId) {
  r = await call('PATCH', `/api/emergency/requests/${emergencyId}`, officer, { status: 'en_route' })
  check('staff advances dispatch', r.status === 200 && r.data?.status === 'en_route')
  r = await call('PATCH', `/api/emergency/requests/${emergencyId}`, citizen, { status: 'on_scene' })
  check('citizen cannot advance dispatch (403)', r.status === 403)
}

console.log('\nwaste')
r = await call('POST', '/api/waste/reports', citizen,
  { wasteType: 'mixed', lat: 12.9352, lng: 77.6245, address: '80 Feet Road', severity: 'medium', description: 'Smoke test bin.' })
check('waste report creates linked complaint', r.status === 201 && Boolean(r.data?.report?.ref) && Boolean(r.data?.complaint?.ref),
  `${r.data?.report?.ref ?? ''} / ${r.data?.complaint?.ref ?? ''}`)
const wasteId = r.data?.report?.id
if (wasteId) {
  r = await call('PATCH', `/api/waste/reports/${wasteId}`, officer, { status: 'collected' })
  check('officer marks collected', r.status === 200 && r.data?.status === 'collected')
}
r = await call('GET', '/api/waste/summary')
check('waste summary', r.status === 200 && r.data?.vehicles > 0,
  `${r.data?.vehicles ?? 0} vehicles · ${r.data?.pending ?? 0} pending`)

console.log('\nanalytics & exports')
r = await call('GET', '/api/analytics/overview?days=30', admin)
check('analytics overview', r.status === 200 && r.data?.kpis?.totalComplaints > 0,
  `${r.data?.wards?.length ?? 0} wards · ${r.data?.hotspots?.length ?? 0} hotspots`)
r = await call('GET', '/api/city/twin')
check('twin payload with provenance', r.status === 200 && (r.data?.landmarks?.length ?? 0) > 0 && Boolean(r.data?.provenance),
  `${r.data?.markers?.length ?? 0} markers`)
r = await call('GET', '/api/dashboard')
check('dashboard aggregates', r.status === 200 && r.data?.kpis?.openComplaints >= 0 && Boolean(r.data?.dataNotice))

const csv = await fetch(`${BASE}/api/analytics/export.csv`, { headers: { Authorization: `Bearer ${admin}` } })
const csvText = await csv.text()
check('CSV register export', csv.status === 200 && csvText.split('\n').length > 5,
  `${csvText.split('\n').length - 1} rows`)

console.log(`\n${failures.length === 0 ? '✅ ALL CHECKS PASSED' : `❌ ${failures.length} CHECK(S) FAILED`} · ${passed} passed`)
if (failures.length) {
  console.log(failures.map((f) => `   - ${f}`).join('\n'))
  process.exit(1)
}
