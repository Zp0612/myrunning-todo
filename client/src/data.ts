import { getDb, initDatabase, DatabaseWrapper } from './db-local';

export { getDb, DatabaseWrapper };

// ===== Training Plans =====
export async function getPlans() {
  return (await getDb()).prepare('SELECT * FROM training_plans ORDER BY created_at DESC').all();
}

export async function getPlan(id: number) {
  const db = await getDb();
  const plan = db.prepare('SELECT * FROM training_plans WHERE id = ?').get(id);
  if (!plan) return null;
  plan.runs = db.prepare('SELECT * FROM planned_runs WHERE plan_id = ? ORDER BY date').all(id);
  return plan;
}

export async function createPlan(data: any) {
  const db = await getDb();
  const r = db.prepare('INSERT INTO training_plans (name, description, goal, start_date, end_date) VALUES (?, ?, ?, ?, ?)')
    .run(data.name, data.description || '', data.goal || '', data.start_date, data.end_date);
  await db.save();
  return r.lastInsertRowid;
}

export async function updatePlan(id: number, data: any) {
  const db = await getDb();
  db.prepare('UPDATE training_plans SET name=?, description=?, goal=?, start_date=?, end_date=? WHERE id=?')
    .run(data.name, data.description || '', data.goal || '', data.start_date, data.end_date, id);
  await db.save();
}

export async function deletePlan(id: number) {
  const db = await getDb();
  db.prepare('DELETE FROM training_plans WHERE id = ?').run(id);
  await db.save();
}

export async function importPlan(data: any) {
  const db = await getDb();
  const r = db.prepare('INSERT INTO training_plans (name, description, goal, start_date, end_date) VALUES (?, ?, ?, ?, ?)')
    .run(data.name, data.description || '', data.goal || '', data.start_date, data.end_date);
  const planId = r.lastInsertRowid;
  if (data.runs?.length) {
    const insert = db.prepare('INSERT INTO planned_runs (plan_id, date, distance, run_type, description) VALUES (?, ?, ?, ?, ?)');
    data.runs.forEach((run: any) => insert.run(planId, run.date, run.distance, run.run_type || 'easy', run.description || ''));
  }
  await db.save();
  return planId;
}

// ===== Planned Runs =====
export async function addRun(planId: number, data: any) {
  const db = await getDb();
  const r = db.prepare('INSERT INTO planned_runs (plan_id, date, distance, run_type, description) VALUES (?, ?, ?, ?, ?)')
    .run(planId, data.date, data.distance, data.run_type, data.description);
  await db.save();
  return r.lastInsertRowid;
}

export async function updateRun(id: number, data: any) {
  const db = await getDb();
  db.prepare('UPDATE planned_runs SET date=?, distance=?, run_type=?, description=?, completed=? WHERE id=?')
    .run(data.date, data.distance, data.run_type, data.description, data.completed || 0, id);
  await db.save();
}

export async function deleteRun(id: number) {
  const db = await getDb();
  db.prepare('DELETE FROM planned_runs WHERE id = ?').run(id);
  await db.save();
}

// ===== Training Records =====
export async function getRecords(limit = 50, offset = 0) {
  return (await getDb()).prepare('SELECT * FROM training_records ORDER BY date DESC LIMIT ? OFFSET ?').all(limit, offset);
}

export async function createRecord(data: any) {
  const db = await getDb();
  const r = db.prepare(
    'INSERT INTO training_records (date, distance, duration_minutes, pace, heart_rate_avg, run_type, notes, feeling, plan_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(data.date, data.distance, data.duration_minutes, data.pace || '', data.heart_rate_avg || 0, data.run_type, data.notes || '', data.feeling || 3, data.plan_id || null);
  if (data.plan_id) {
    const pr = db.prepare('SELECT id FROM planned_runs WHERE plan_id = ? AND date = ? LIMIT 1').get(data.plan_id, data.date);
    if (pr) db.prepare('UPDATE planned_runs SET completed = 1 WHERE id = ?').run(pr.id);
  }
  await db.save();
  return r.lastInsertRowid;
}

export async function updateRecord(id: number, data: any) {
  const db = await getDb();
  db.prepare(
    'UPDATE training_records SET date=?, distance=?, duration_minutes=?, pace=?, heart_rate_avg=?, run_type=?, notes=?, feeling=?, plan_id=? WHERE id=?'
  ).run(data.date, data.distance, data.duration_minutes, data.pace || '', data.heart_rate_avg || 0, data.run_type, data.notes || '', data.feeling || 3, data.plan_id || null, id);
  await db.save();
}

export async function deleteRecord(id: number) {
  const db = await getDb();
  db.prepare('DELETE FROM training_records WHERE id = ?').run(id);
  await db.save();
}

// ===== Dashboard =====
export async function getDashboard() {
  const db = await getDb();
  const totalRuns = db.prepare('SELECT COUNT(*) as count FROM training_records').get();
  const totalDist = db.prepare('SELECT SUM(distance) as total FROM training_records').get();
  const totalTime = db.prepare('SELECT SUM(duration_minutes) as total FROM training_records').get();
  const thisWeek = db.prepare("SELECT SUM(distance) as total FROM training_records WHERE date >= date('now', 'weekday 0', '-6 days', 'localtime')").get();
  const thisMonth = db.prepare("SELECT SUM(distance) as total FROM training_records WHERE date >= date('now', 'start of month', 'localtime')").get();
  const recentRecords = db.prepare('SELECT * FROM training_records ORDER BY date DESC LIMIT 10').all();
  const activePlans = db.prepare("SELECT * FROM training_plans WHERE end_date >= date('now', 'localtime') ORDER BY start_date DESC").all();
  const monthlyStats = db.prepare("SELECT strftime('%Y-%m', date) as month, SUM(distance) as total_dist, COUNT(*) as count FROM training_records GROUP BY month ORDER BY month DESC LIMIT 6").all();
  return {
    totalRuns: totalRuns.count,
    totalDistance: (totalDist.total || 0).toFixed(1),
    totalTime: totalTime.total || 0,
    thisWeek: (thisWeek.total || 0).toFixed(1),
    thisMonth: (thisMonth.total || 0).toFixed(1),
    recentRecords, activePlans, monthlyStats,
  };
}

// ===== Weekly Report =====
export async function getWeeklyReport() {
  const db = await getDb();
  const thisWeek = db.prepare("SELECT date, SUM(distance) as total_dist, COUNT(*) as count, SUM(duration_minutes) as total_time FROM training_records WHERE date >= date('now', 'weekday 1', '-7 days', 'localtime') AND date < date('now', 'weekday 1', 'localtime') GROUP BY date ORDER BY date").all();
  const thisWeekTotal = thisWeek.reduce((s: number, d: any) => s + d.total_dist, 0);
  const thisWeekCount = thisWeek.reduce((s: number, d: any) => s + d.count, 0);
  const thisWeekTime = thisWeek.reduce((s: number, d: any) => s + d.total_time, 0);
  const lastWeekTotal = db.prepare("SELECT SUM(distance) as total FROM training_records WHERE date >= date('now', 'weekday 1', '-14 days', 'localtime') AND date < date('now', 'weekday 1', '-7 days', 'localtime')").get();
  const lastWeekCount = db.prepare("SELECT COUNT(*) as count FROM training_records WHERE date >= date('now', 'weekday 1', '-14 days', 'localtime') AND date < date('now', 'weekday 1', '-7 days', 'localtime')").get();
  const plannedThisWeek = db.prepare("SELECT COUNT(*) as total, SUM(completed) as done FROM planned_runs WHERE date >= date('now', 'weekday 1', '-7 days', 'localtime') AND date < date('now', 'weekday 1', 'localtime')").get();
  const allRecords = db.prepare('SELECT date, distance, run_type, duration_minutes, pace, feeling FROM training_records ORDER BY date DESC LIMIT 365').all();
  const allPlanned = db.prepare('SELECT pr.date, pr.distance, pr.run_type, pr.completed, tp.name as plan_name FROM planned_runs pr JOIN training_plans tp ON pr.plan_id = tp.id ORDER BY pr.date').all();
  return {
    thisWeek: {
      days: thisWeek, totalDist: thisWeekTotal.toFixed(1), count: thisWeekCount, totalTime: thisWeekTime,
      avgPace: thisWeekTime > 0 && thisWeekTotal > 0 ? (() => { const m = thisWeekTime / thisWeekTotal; return `${Math.floor(m)}:${Math.round((m - Math.floor(m)) * 60).toString().padStart(2, '0')}`; })() : '-',
    },
    lastWeek: { totalDist: (lastWeekTotal.total || 0).toFixed(1), count: lastWeekCount.count || 0 },
    planCompletion: { planned: plannedThisWeek.total || 0, done: plannedThisWeek.done || 0 },
    calendar: { records: allRecords, planned: allPlanned },
  };
}

// ===== Milestones =====
export async function getMilestones() {
  const db = await getDb();
  const milestones = db.prepare('SELECT * FROM milestones ORDER BY created_at DESC').all();
  milestones.forEach((m: any) => {
    m.target_value = Number(m.target_value) || 0;
    if (m.status === 'completed') return;
    if (m.goal_type === 'distance') {
      const row = db.prepare("SELECT SUM(distance) as total FROM training_records WHERE date >= ?").get(m.start_date);
      m.current_value = Math.round((row?.total || 0) * 10) / 10;
      if (m.current_value >= m.target_value) m.status = 'completed';
    } else if (m.goal_type === 'pace') {
      const records = db.prepare("SELECT distance, pace FROM training_records WHERE distance >= ? AND distance <= ? AND pace != '' AND date >= ?").all(Math.max(0.1, m.target_value * 0.8), m.target_value * 1.2, m.start_date);
      let bestSec = Infinity;
      records.forEach((r: any) => {
        const parts = r.pace.split(':');
        if (parts.length === 2) { const sec = parseInt(parts[0]) * 60 + parseInt(parts[1]); if (sec < bestSec) bestSec = sec; }
      });
      if (bestSec < Infinity) {
        m.current_value = Math.round(bestSec / 6) / 10;
        m.current_pace = `${Math.floor(bestSec / 60)}:${String(bestSec % 60).padStart(2, '0')}`;
        if (m.current_value <= m.target_value) m.status = 'completed';
      } else {
        m.current_value = 0;
        m.current_pace = '-';
      }
    } else if (m.goal_type === 'race') {
      const row = db.prepare("SELECT MAX(distance) as max_dist FROM training_records WHERE date >= ?").get(m.start_date);
      m.current_value = Math.round((row?.max_dist || 0) * 10) / 10;
      if (m.current_value >= m.target_value) m.status = 'completed';
    }
  });
  return milestones;
}

export async function createMilestone(data: any) {
  const db = await getDb();
  const r = db.prepare('INSERT INTO milestones (name, description, goal_type, target_value, unit, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(data.name, data.description || '', data.goal_type, data.target_value, data.unit || '', data.start_date, data.end_date || '');
  await db.save();
  return r.lastInsertRowid;
}

export async function updateMilestone(id: number, data: any) {
  const db = await getDb();
  db.prepare('UPDATE milestones SET name=?, description=?, goal_type=?, target_value=?, unit=?, start_date=?, end_date=?, status=? WHERE id=?')
    .run(data.name, data.description, data.goal_type, data.target_value, data.unit, data.start_date, data.end_date, data.status, id);
  await db.save();
}

export async function deleteMilestone(id: number) {
  const db = await getDb();
  db.prepare('DELETE FROM milestones WHERE id = ?').run(id);
  await db.save();
}

// ===== Settings =====
export async function getSettings() {
  const rows = (await getDb()).prepare("SELECT key, value FROM settings").all();
  const settings: Record<string, string> = {};
  rows.forEach((r: any) => { settings[r.key] = r.value; });
  return settings;
}

export async function saveSetting(key: string, value: string) {
  const db = await getDb();
  const existing = db.prepare("SELECT key FROM settings WHERE key = ?").get(key);
  if (existing) db.prepare("UPDATE settings SET value = ? WHERE key = ?").run(value, key);
  else db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(key, value);
  await db.save();
}

// ===== Templates =====
export async function getTemplates() {
  return (await getDb()).prepare('SELECT * FROM templates ORDER BY created_at DESC').all();
}

export async function createTemplate(data: any) {
  const db = await getDb();
  const r = db.prepare('INSERT INTO templates (name, run_type, sets, work_distance, work_unit, rest_minutes, description) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(data.name, data.run_type, data.sets, data.work_distance, data.work_unit, data.rest_minutes, data.description || '');
  await db.save();
  return r.lastInsertRowid;
}

export async function deleteTemplate(id: number) {
  const db = await getDb();
  db.prepare('DELETE FROM templates WHERE id = ?').run(id);
  await db.save();
}

// ===== Saved Plans =====
export async function getSavedPlans() {
  const db = await getDb();
  return db.prepare('SELECT * FROM generated_plans ORDER BY created_at DESC').all()
    .map((p: any) => ({ ...p, plan_data: JSON.parse(p.plan_data || '{}') }));
}

export async function savePlan(data: any) {
  const db = await getDb();
  db.prepare("INSERT INTO generated_plans (name, goal, start_date, end_date, plan_data) VALUES (?, ?, ?, ?, ?)")
    .run(data.name, data.goal || '', data.start_date || '', data.end_date || '', JSON.stringify(data.plan_data));
  await db.save();
}

export async function deleteSavedPlan(id: number) {
  const db = await getDb();
  db.prepare('DELETE FROM generated_plans WHERE id = ?').run(id);
  await db.save();
}
