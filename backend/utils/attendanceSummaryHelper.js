/**
 * Attendance Summary Helper - Core Helper Functions Only
 * Validates and retrieves person/employee information
 */

const db = require('../database').db;

/**
 * Get person and employee information by name
 * @param {string} name - The person's name
 * @param {number} faceId - Optional face_id for fallback lookup
 * @returns {Promise<{enrollId: number|null, employeeId: string|null, created: boolean}>}
 */
async function getPersonAndEmployeeInfo(name, faceId = null) {
  try {
    // First, try to find by name
    const personByName = await db.query('SELECT id FROM person WHERE name = ? LIMIT 1', [name]);
    if (personByName.length > 0) {
      const enrollId = personByName[0].id;
      console.log(`✅ Found person by name "${name}": person.id = ${enrollId}`);
      
      // Check if this person is an active employee and get employee_id
      const employee = await db.query(
        'SELECT employee_id FROM employees WHERE person_id = ? AND status = "active" LIMIT 1',
        [enrollId]
      );
      const employeeId = employee.length > 0 ? employee[0].employee_id : null;
      
      if (employeeId) {
        console.log(`✅ Found active employee: employee_id = ${employeeId}`);
      } else {
        console.log(`⚠️ Person exists but not an active employee yet`);
      }
      
      return { enrollId, employeeId, created: false };
    }
    
    // Person not found by name - try using faceId as fallback
    console.log(`⚠️ No matching person found for name: "${name}"`);
    if (faceId) {
      const personByFaceId = await db.query('SELECT id FROM person WHERE local_id = ? LIMIT 1', [faceId]);
      if (personByFaceId.length > 0) {
        const enrollId = personByFaceId[0].id;
        console.log(`✅ Found person by faceId ${faceId}: person.id = ${enrollId}`);
        
        // Check employee status
        const employee = await db.query(
          'SELECT employee_id FROM employees WHERE person_id = ? AND status = "active" LIMIT 1',
          [enrollId]
        );
        const employeeId = employee.length > 0 ? employee[0].employee_id : null;
        
        return { enrollId, employeeId, created: false };
      }
      
      // Create pending person for admin approval
      console.log(`⚠️ Creating new person record for approval: name="${name}", faceId=${faceId}`);
      const newPerson = await db.query(
        'INSERT INTO person (name, local_id) VALUES (?, ?)',
        [name, faceId]
      );
      const enrollId = newPerson.insertId;
      console.log(`✅ Created person.id = ${enrollId} (pending approval)`);
      
      return { enrollId, employeeId: null, created: true };
    }
    
    // No person found and no faceId provided
    console.log('❌ Cannot determine enrollId - no person found and no faceId provided');
    return { enrollId: null, employeeId: null, created: false };
    
  } catch (error) {
    console.error('❌ Error getting person/employee info:', error.message);
    throw error;
  }
}


module.exports = {
  getPersonAndEmployeeInfo
};
