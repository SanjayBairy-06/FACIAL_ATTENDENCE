const express = require('express');
const { body, validationResult } = require('express-validator');
const { db } = require('../database');
const { authenticateAdmin } = require('../auth');

const router = express.Router();

console.log("SHIFT ROUTES LOADED");


// Get all shifts
router.get('/shifts', authenticateAdmin, async (req, res) => {
  try {
    const shifts = await db.query('SELECT * FROM shifts ORDER BY created_at DESC');
    console.log('GET /shifts - Returning shifts with grace_minutes:', shifts.map(s => ({ id: s.id, name: s.name, grace_minutes: s.grace_minutes })));
    res.json(shifts);
  } catch (error) {
    console.error('Get shifts error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Add new shift
router.post('/shifts', authenticateAdmin, [
  body('name').notEmpty().withMessage('Shift name is required'),
  body('code').notEmpty().withMessage('Shift code is required'),
  body('start_time').notEmpty().withMessage('Start time is required'),
  body('end_time').notEmpty().withMessage('End time is required'),
  body('lunch_start_time').optional(),
  body('lunch_end_time').optional(),
  body('grace_minutes').optional()
], async (req, res) => {
  console.log('\n========== POST /shifts REQUEST ==========');
  console.log('Request Body:', JSON.stringify(req.body, null, 2));
  
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log('❌ Validation errors:', errors.array());
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, code, start_time, end_time, lunch_start_time, lunch_end_time, grace_minutes } = req.body;
    console.log('Extracted grace_minutes:', grace_minutes, 'Type:', typeof grace_minutes);

    const existingShift = await db.findOne('shifts', { code });
    if (existingShift) {
      return res.status(409).json({ error: 'Shift code already exists' });
    }
    
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    
    // Convert grace_minutes to integer or null
    const graceValue = grace_minutes !== '' && grace_minutes !== null && grace_minutes !== undefined 
      ? parseInt(grace_minutes, 10) 
      : null;
    
    const result = await db.query(
      'INSERT INTO shifts (name, code, start_time, end_time, lunch_start_time, lunch_end_time, grace_minutes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [name, code, start_time, end_time, lunch_start_time || null, lunch_end_time || null, graceValue, now, now]
    );
    
    const newShift = await db.findOne('shifts', { id: result.insertId });
    res.status(201).json(newShift);
  } catch (error) {
    console.error('❌ Add shift error:', error.message);
    console.error('Stack:', error.stack);
    console.log('========================================\n');
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// Update shift
router.put('/shifts/:id', authenticateAdmin, [
  body('name').notEmpty().withMessage('Shift name is required'),
  body('code').notEmpty().withMessage('Shift code is required'),
  body('start_time').notEmpty().withMessage('Start time is required'),
  body('end_time').notEmpty().withMessage('End time is required'),
  body('lunch_start_time').optional(),
  body('lunch_end_time').optional(),
  body('grace_minutes').optional()
], async (req, res) => {
  console.log('\n========== PUT /shifts/:id REQUEST ==========');
  console.log('Shift ID:', req.params.id);
  console.log('Request Body:', JSON.stringify(req.body, null, 2));
  
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log('❌ Validation errors:', errors.array());
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { name, code, start_time, end_time, lunch_start_time, lunch_end_time, grace_minutes } = req.body;

    console.log('Extracted grace_minutes:', grace_minutes, 'Type:', typeof grace_minutes);

    const existingShift = await db.findOne('shifts', { id });
    if (!existingShift) {
      return res.status(404).json({ error: 'Shift not found' });
    }

    const duplicateShift = await db.query('SELECT * FROM shifts WHERE code = ? AND id != ?', [code, id]);
    if (duplicateShift.length > 0) {
      return res.status(409).json({ error: 'Shift code already exists' });
    }

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    
    // Convert grace_minutes to integer or null
    const graceValue = grace_minutes !== '' && grace_minutes !== null && grace_minutes !== undefined 
      ? parseInt(grace_minutes, 10) 
      : null;
    
    console.log('✅ Converted graceValue:', graceValue, 'Type:', typeof graceValue);
    
    const updateResult = await db.query(
      'UPDATE shifts SET name = ?, code = ?, start_time = ?, end_time = ?, lunch_start_time = ?, lunch_end_time = ?, grace_minutes = ?, updated_at = ? WHERE id = ?',
      [name, code, start_time, end_time, lunch_start_time || null, lunch_end_time || null, graceValue, now, id]
    );
    
    console.log('✅ SQL executed successfully. Rows affected:', updateResult.affectedRows);

    const updatedShift = await db.findOne('shifts', { id });
    console.log('✅ Updated shift from DB:', JSON.stringify(updatedShift, null, 2));
    console.log('========================================\n');
    res.json(updatedShift);
  } catch (error) {
    console.error('❌ Update shift error:', error.message);
    console.error('Stack:', error.stack);
    console.log('========================================\n');
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// Delete shift
router.delete('/shifts/:id', authenticateAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const shift = await db.findOne('shifts', { id });
    if (!shift) {
      return res.status(404).json({ error: 'Shift not found' });
    }

    await db.delete('shifts', { id });
    res.json({ message: 'Shift deleted successfully' });
  } catch (error) {
    console.error('Delete shift error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
