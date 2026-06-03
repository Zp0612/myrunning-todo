const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDb } = require('./db');
const { analyzeTraining, generatePlan, analyzeRecord, analyzePlan, adjustPlan, askQuestion } = require('./ai');

async function main() {
  const db = await initDb();

  const app = express();
  const PORT = process.env.PORT || 3001;

  app.use(cors());
  app.use(express.json());

  // ===== Training Plans =====

  app.get('/api/plans', (req, res) => {
    res.json(db.prepare('SELECT * FROM training_plans ORDER BY created_at DESC').all());
  });

  app.get('/api/plans/:id', (req, res) => {
    const plan = db.prepare('SELECT * FROM training_plans WHERE id = ?').get(parseInt(req.params.id));
    if (!plan) return res.status(404).json({ error: '未找到计划' });
    const runs = db.prepare('SELECT * FROM planned_runs WHERE plan_id = ? ORDER BY date').all(parseInt(req.params.id));
    res.json({ ...plan, runs });
  });

  app.post('/api/plans', (req, res) => {
    const { name, description, goal, start_date, end_date } = req.body;
    const result = db.prepare(
      'INSERT INTO training_plans (name, description, goal, start_date, end_date) VALUES (?, ?, ?, ?, ?)'
    ).run(name, description, goal, start_date, end_date);
    res.json({ id: result.lastInsertRowid });
  });

  app.put('/api/plans/:id', (req, res) => {
    const { name, description, goal, start_date, end_date } = req.body;
    db.prepare(
      'UPDATE training_plans SET name=?, description=?, goal=?, start_date=?, end_date=? WHERE id=?'
    ).run(name, description, goal, start_date, end_date, parseInt(req.params.id));
    res.json({ success: true });
  });

  app.delete('/api/plans/:id', (req, res) => {
    db.prepare('DELETE FROM training_plans WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  });

  // Batch import plan with runs
  app.post('/api/plans/import', (req, res) => {
    const { name, description, goal, start_date, end_date, runs } = req.body;
    const result = db.prepare(
      'INSERT INTO training_plans (name, description, goal, start_date, end_date) VALUES (?, ?, ?, ?, ?)'
    ).run(name, description || '', goal || '', start_date, end_date);
    const planId = result.lastInsertRowid;

    if (runs && runs.length > 0) {
      const insertRun = db.prepare(
        'INSERT INTO planned_runs (plan_id, date, distance, run_type, description) VALUES (?, ?, ?, ?, ?)'
      );
      runs.forEach((r) => {
        insertRun.run(planId, r.date, r.distance, r.run_type || 'easy', r.description || '');
      });
    }

    res.json({ id: planId, runsCount: runs ? runs.length : 0 });
  });

  // ===== Planned Runs =====

  app.post('/api/plans/:id/runs', (req, res) => {
    const { date, distance, run_type, description } = req.body;
    const result = db.prepare(
      'INSERT INTO planned_runs (plan_id, date, distance, run_type, description) VALUES (?, ?, ?, ?, ?)'
    ).run(parseInt(req.params.id), date, distance, run_type, description);
    res.json({ id: result.lastInsertRowid });
  });

  app.put('/api/runs/:id', (req, res) => {
    const { date, distance, run_type, description, completed } = req.body;
    db.prepare(
      'UPDATE planned_runs SET date=?, distance=?, run_type=?, description=?, completed=? WHERE id=?'
    ).run(date, distance, run_type, description, completed, parseInt(req.params.id));
    res.json({ success: true });
  });

  app.delete('/api/runs/:id', (req, res) => {
    db.prepare('DELETE FROM planned_runs WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  });

  // ===== Training Records =====

  app.get('/api/records', (req, res) => {
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const records = db.prepare(
      'SELECT * FROM training_records ORDER BY date DESC LIMIT ? OFFSET ?'
    ).all(limit, offset);
    res.json(records);
  });

  app.get('/api/records/:id', (req, res) => {
    const record = db.prepare('SELECT * FROM training_records WHERE id = ?').get(parseInt(req.params.id));
    if (!record) return res.status(404).json({ error: '未找到记录' });
    res.json(record);
  });

  app.post('/api/records', (req, res) => {
    const { date, distance, duration_minutes, pace, heart_rate_avg, run_type, notes, feeling, plan_id } = req.body;
    const pid = plan_id ? parseInt(String(plan_id)) : null;
    const result = db.prepare(
      'INSERT INTO training_records (date, distance, duration_minutes, pace, heart_rate_avg, run_type, notes, feeling, plan_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(date, distance, duration_minutes, pace, heart_rate_avg, run_type, notes, feeling, pid);

    if (pid) {
      const plannedRun = db.prepare(
        'SELECT id FROM planned_runs WHERE plan_id = ? AND date = ? LIMIT 1'
      ).get(parseInt(plan_id), date);
      if (plannedRun) {
        db.prepare('UPDATE planned_runs SET completed = 1 WHERE id = ?').run(plannedRun.id);
      }
    }

    res.json({ id: result.lastInsertRowid });
  });

  app.put('/api/records/:id', (req, res) => {
    const { date, distance, duration_minutes, pace, heart_rate_avg, run_type, notes, feeling, plan_id } = req.body;
    db.prepare(
      'UPDATE training_records SET date=?, distance=?, duration_minutes=?, pace=?, heart_rate_avg=?, run_type=?, notes=?, feeling=?, plan_id=? WHERE id=?'
    ).run(date, distance, duration_minutes, pace, heart_rate_avg, run_type, notes, feeling, plan_id, parseInt(req.params.id));
    res.json({ success: true });
  });

  app.delete('/api/records/:id', (req, res) => {
    db.prepare('DELETE FROM training_records WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  });

  // ===== Dashboard =====

  app.get('/api/dashboard', (req, res) => {
    const totalRuns = db.prepare('SELECT COUNT(*) as count FROM training_records').get();
    const totalDistance = db.prepare('SELECT SUM(distance) as total FROM training_records').get();
    const totalTime = db.prepare('SELECT SUM(duration_minutes) as total FROM training_records').get();
    const thisWeek = db.prepare(`
      SELECT SUM(distance) as total FROM training_records
      WHERE date >= date('now', 'weekday 0', '-6 days', 'localtime')
    `).get();
    const thisMonth = db.prepare(`
      SELECT SUM(distance) as total FROM training_records
      WHERE date >= date('now', 'start of month', 'localtime')
    `).get();
    const recentRecords = db.prepare('SELECT * FROM training_records ORDER BY date DESC LIMIT 10').all();
    const activePlans = db.prepare(`
      SELECT * FROM training_plans WHERE end_date >= date('now', 'localtime') ORDER BY start_date DESC
    `).all();
    const monthlyStats = db.prepare(`
      SELECT strftime('%Y-%m', date) as month, SUM(distance) as total_dist, COUNT(*) as count
      FROM training_records GROUP BY month ORDER BY month DESC LIMIT 6
    `).all();

    res.json({
      totalRuns: totalRuns.count,
      totalDistance: (totalDistance.total || 0).toFixed(1),
      totalTime: totalTime.total || 0,
      thisWeek: (thisWeek.total || 0).toFixed(1),
      thisMonth: (thisMonth.total || 0).toFixed(1),
      recentRecords,
      activePlans,
      monthlyStats,
    });
  });

  // ===== Weekly Report =====

  app.get('/api/weekly-report', (req, res) => {
    // This week (Mon-Sun)
    const thisWeek = db.prepare(`
      SELECT date, SUM(distance) as total_dist, COUNT(*) as count,
             SUM(duration_minutes) as total_time
      FROM training_records
      WHERE date >= date('now', 'weekday 1', '-7 days', 'localtime')
        AND date < date('now', 'weekday 1', 'localtime')
      GROUP BY date ORDER BY date
    `).all();

    const thisWeekTotal = thisWeek.reduce((s, d) => s + d.total_dist, 0);
    const thisWeekCount = thisWeek.reduce((s, d) => s + d.count, 0);
    const thisWeekTime = thisWeek.reduce((s, d) => s + d.total_time, 0);

    // Last week
    const lastWeekTotal = db.prepare(`
      SELECT SUM(distance) as total FROM training_records
      WHERE date >= date('now', 'weekday 1', '-14 days', 'localtime')
        AND date < date('now', 'weekday 1', '-7 days', 'localtime')
    `).get();

    const lastWeekCount = db.prepare(`
      SELECT COUNT(*) as count FROM training_records
      WHERE date >= date('now', 'weekday 1', '-14 days', 'localtime')
        AND date < date('now', 'weekday 1', '-7 days', 'localtime')
    `).get();

    // Plan completion this week
    const plannedThisWeek = db.prepare(`
      SELECT COUNT(*) as total, SUM(completed) as done FROM planned_runs
      WHERE date >= date('now', 'weekday 1', '-7 days', 'localtime')
        AND date < date('now', 'weekday 1', 'localtime')
    `).get();

    // All records for calendar
    const allRecords = db.prepare(`
      SELECT date, distance, run_type, duration_minutes, pace, feeling FROM training_records
      ORDER BY date DESC LIMIT 365
    `).all();

    // All planned runs for calendar
    const allPlanned = db.prepare(`
      SELECT pr.date, pr.distance, pr.run_type, pr.completed, tp.name as plan_name
      FROM planned_runs pr JOIN training_plans tp ON pr.plan_id = tp.id
      ORDER BY pr.date
    `).all();

    res.json({
      thisWeek: {
        days: thisWeek,
        totalDist: thisWeekTotal.toFixed(1),
        count: thisWeekCount,
        totalTime: thisWeekTime,
        avgPace: thisWeekTime > 0 && thisWeekTotal > 0
          ? (() => { const m = thisWeekTime / thisWeekTotal; return `${Math.floor(m)}:${Math.round((m - Math.floor(m)) * 60).toString().padStart(2, '0')}`; })()
          : '-',
      },
      lastWeek: {
        totalDist: (lastWeekTotal.total || 0).toFixed(1),
        count: lastWeekCount.count || 0,
      },
      planCompletion: {
        planned: plannedThisWeek.total || 0,
        done: plannedThisWeek.done || 0,
      },
      calendar: { records: allRecords, planned: allPlanned },
    });
  });

  // ===== Milestones =====

  app.get('/api/milestones', (req, res) => {
    const milestones = db.prepare('SELECT * FROM milestones ORDER BY created_at DESC').all();
    // Update progress from training records
    milestones.forEach(m => {
      if (m.status === 'completed') return;
      if (m.goal_type === 'distance') {
        const row = db.prepare(
          "SELECT SUM(distance) as total FROM training_records WHERE date >= ?"
        ).get(m.start_date);
        m.current_value = (row?.total || 0).toFixed(1);
        if (m.current_value >= m.target_value) m.status = 'completed';
      } else if (m.goal_type === 'pace') {
        // Find best pace for runs matching approximate distance
        const records = db.prepare(
          "SELECT distance, pace FROM training_records WHERE distance >= ? AND distance <= ? AND pace != '' AND date >= ?"
        ).all(m.target_value * 0.8, m.target_value * 1.2, m.start_date);
        let bestSec = Infinity;
        records.forEach(r => {
          const parts = r.pace.split(':');
          if (parts.length === 2) {
            const sec = parseInt(parts[0]) * 60 + parseInt(parts[1]);
            if (sec < bestSec) bestSec = sec;
          }
        });
        if (bestSec < Infinity) {
          const min = Math.floor(bestSec / 60);
          const sec = bestSec % 60;
          m.current_value = parseFloat((bestSec / 60).toFixed(1));
          m.current_pace = `${min}:${String(sec).padStart(2, '0')}`;
          if (bestSec <= m.target_value * 60) m.status = 'completed';
        } else {
          m.current_value = 0;
        }
      } else if (m.goal_type === 'race') {
        const row = db.prepare(
          "SELECT MAX(distance) as max_dist FROM training_records WHERE date >= ?"
        ).get(m.start_date);
        m.current_value = (row?.max_dist || 0).toFixed(1);
        if (m.current_value >= m.target_value) m.status = 'completed';
      }
    });
    res.json(milestones);
  });

  app.post('/api/milestones', (req, res) => {
    const { name, description, goal_type, target_value, unit, start_date, end_date } = req.body;
    const result = db.prepare(
      'INSERT INTO milestones (name, description, goal_type, target_value, unit, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(name, description || '', goal_type, target_value, unit || '', start_date, end_date || '');
    res.json({ id: result.lastInsertRowid });
  });

  app.put('/api/milestones/:id', (req, res) => {
    const { name, description, goal_type, target_value, unit, start_date, end_date, status } = req.body;
    db.prepare(
      'UPDATE milestones SET name=?, description=?, goal_type=?, target_value=?, unit=?, start_date=?, end_date=?, status=? WHERE id=?'
    ).run(name, description, goal_type, target_value, unit, start_date, end_date, status, parseInt(req.params.id));
    res.json({ success: true });
  });

  app.delete('/api/milestones/:id', (req, res) => {
    db.prepare('DELETE FROM milestones WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  });

  // ===== Providers Info =====

  const providers = require('./providers');
  app.get('/api/providers', (req, res) => {
    res.json(providers.map(p => ({ id: p.id, name: p.name, keyHint: p.keyHint, keyUrl: p.keyUrl })));
  });

  // ===== Settings =====

  app.get('/api/settings', (req, res) => {
    const rows = db.prepare("SELECT key, value FROM settings").all();
    const settings = {};
    rows.forEach(r => { settings[r.key] = r.value; });
    res.json(settings);
  });

  app.put('/api/settings', (req, res) => {
    const { key, value } = req.body;
    const existing = db.prepare("SELECT key FROM settings WHERE key = ?").get(key);
    if (existing) {
      db.prepare("UPDATE settings SET value = ? WHERE key = ?").run(value || '', key);
    } else {
      db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(key, value || '');
    }
    res.json({ success: true });
  });

  // ===== Export =====

  app.get('/api/export/plans/:id', (req, res) => {
    const plan = db.prepare('SELECT * FROM training_plans WHERE id = ?').get(parseInt(req.params.id));
    if (!plan) return res.status(404).json({ error: '未找到计划' });
    const runs = db.prepare('SELECT * FROM planned_runs WHERE plan_id = ? ORDER BY date').all(parseInt(req.params.id));

    const format = req.query.format || 'word';
    if (format === 'csv') {
      let csv = '﻿日期,距离(km),类型,说明,完成\n';
      runs.forEach(r => {
        csv += `${r.date},${r.distance},${r.run_type},"${r.description || ''}",${r.completed ? '是' : '否'}\n`;
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(plan.name)}.csv"`);
      return res.send(csv);
    }

    // Word format (HTML)
    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"><style>
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #333; padding: 6px 10px; text-align: left; }
th { background: #3b82f6; color: #fff; }
</style></head><body>
<h2>${plan.name}</h2>
<p>目标：${plan.goal || '-'} &nbsp; 日期：${plan.start_date} ~ ${plan.end_date}</p>
${plan.description ? `<p>${plan.description}</p>` : ''}
<table><tr><th>日期</th><th>距离(km)</th><th>类型</th><th>说明</th><th>完成</th></tr>`;
    runs.forEach(r => {
      html += `<tr><td>${r.date}</td><td>${r.distance}</td><td>${r.run_type}</td><td>${r.description || ''}</td><td>${r.completed ? '✓' : ''}</td></tr>`;
    });
    html += `</table></body></html>`;
    res.setHeader('Content-Type', 'application/msword; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(plan.name)}.doc"`);
    res.send(html);
  });

  app.get('/api/export/records', (req, res) => {
    const records = db.prepare('SELECT * FROM training_records ORDER BY date DESC').all();
    const format = req.query.format || 'csv';
    if (format === 'word') {
      let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><style>
table{border-collapse:collapse;width:100%}th,td{border:1px solid #333;padding:6px 10px}th{background:#3b82f6;color:#fff}
</style></head><body><h2>训练记录</h2><table><tr><th>日期</th><th>距离(km)</th><th>时长(min)</th><th>配速</th><th>心率</th><th>类型</th><th>备注</th></tr>`;
      records.forEach(r => { html += `<tr><td>${r.date}</td><td>${r.distance}</td><td>${r.duration_minutes}</td><td>${r.pace||''}</td><td>${r.heart_rate_avg||''}</td><td>${r.run_type}</td><td>${r.notes||''}</td></tr>`; });
      html += '</table></body></html>';
      res.setHeader('Content-Type', 'application/msword; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="training_records.doc"');
      return res.send(html);
    }
    let csv = '﻿日期,距离(km),时长(分钟),配速,心率,类型,备注,体感\n';
    records.forEach(r => { csv += `${r.date},${r.distance},${r.duration_minutes},${r.pace||''},${r.heart_rate_avg||''},${r.run_type},"${r.notes||''}",${r.feeling}\n`; });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="training_records_${new Date().toISOString().slice(0,10)}.csv"`);
    res.send(csv);
  });

  // ===== Import =====

  app.post('/api/import', (req, res) => {
    const { records } = req.body;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: '没有有效数据' });
    }
    let imported = 0;
    const insert = db.prepare('INSERT INTO training_records (date, distance, duration_minutes, pace, heart_rate_avg, run_type, notes, feeling) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    records.forEach(r => {
      if (!r.date) return;
      const date = String(r.date).trim();
      const dist = parseFloat(r.distance) || 0;
      const dur = parseInt(r.duration_minutes || r.duration) || 0;
      const pace = String(r.pace || '');
      const hr = parseInt(r.heart_rate_avg || r.heart_rate || 0);
      const type = String(r.run_type || r.type || 'easy').trim();
      const notes = String(r.notes || r.note || r.comment || '');
      const feeling = parseInt(r.feeling || 3);
      if (dist > 0 && dur > 0) {
        insert.run(date, dist, dur, pace, hr, type, notes, feeling);
        imported++;
      }
    });
    res.json({ imported, total: records.length });
  });

  // ===== AI Endpoints =====

  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const result = await analyzeTraining(db);
      res.json({ result });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/ai/generate-plan', async (req, res) => {
    try {
      const data = await generatePlan(db, req.body);
      // Auto-save to generated_plans history
      if (data.planData && data.planData.name && data.planData.runs) {
        db.prepare(
          "INSERT INTO generated_plans (name, goal, start_date, end_date, plan_data) VALUES (?, ?, ?, ?, ?)"
        ).run(
          data.planData.name,
          data.planData.goal || '',
          data.planData.start_date || '',
          data.planData.end_date || '',
          JSON.stringify(data.planData)
        );
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/ai/analyze-record/:id', async (req, res) => {
    try {
      const result = await analyzeRecord(db, parseInt(req.params.id));
      res.json({ result });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/ai/analyze-plan/:id', async (req, res) => {
    try {
      const result = await analyzePlan(db, parseInt(req.params.id));
      res.json({ result });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/ai/adjust-plan/:id', async (req, res) => {
    try {
      const data = await adjustPlan(db, parseInt(req.params.id), req.body.feedback || '');
      if (data.error) return res.status(400).json({ error: data.error });
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/ai/ask', async (req, res) => {
    try {
      const result = await askQuestion(db, req.body.question || '');
      res.json({ result });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ===== Training Templates =====

  app.get('/api/templates', (req, res) => {
    res.json(db.prepare('SELECT * FROM templates ORDER BY created_at DESC').all());
  });

  app.post('/api/templates', (req, res) => {
    const { name, run_type, sets, work_distance, work_unit, rest_minutes, description } = req.body;
    const result = db.prepare(
      'INSERT INTO templates (name, run_type, sets, work_distance, work_unit, rest_minutes, description) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(name, run_type || 'interval', sets || 1, work_distance || 0, work_unit || 'km', rest_minutes || 2, description || '');
    res.json({ id: result.lastInsertRowid });
  });

  app.put('/api/templates/:id', (req, res) => {
    const { name, run_type, sets, work_distance, work_unit, rest_minutes, description } = req.body;
    db.prepare(
      'UPDATE templates SET name=?, run_type=?, sets=?, work_distance=?, work_unit=?, rest_minutes=?, description=? WHERE id=?'
    ).run(name, run_type, sets, work_distance, work_unit, rest_minutes, description, parseInt(req.params.id));
    res.json({ success: true });
  });

  app.delete('/api/templates/:id', (req, res) => {
    db.prepare('DELETE FROM templates WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  });

  // ===== Saved Generated Plans =====

  app.get('/api/ai/saved-plans', (req, res) => {
    const plans = db.prepare('SELECT * FROM generated_plans ORDER BY created_at DESC').all();
    res.json(plans.map(p => ({
      ...p,
      plan_data: JSON.parse(p.plan_data),
    })));
  });

  app.delete('/api/ai/saved-plans/:id', (req, res) => {
    db.prepare('DELETE FROM generated_plans WHERE id = ?').run(parseInt(req.params.id));
    res.json({ success: true });
  });

  // Serve static files in production
  const clientDist = path.join(__dirname, '..', 'client', 'dist');
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(path.join(clientDist, 'index.html'));
    }
  });

  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

main().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
