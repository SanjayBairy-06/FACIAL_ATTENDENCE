<?php
/**
 * Device Record Processor
 * Intercepts device record inserts and triggers Node.js consolidation
 * 
 * When device sends records via sendobject.php, this handles the consolidation trigger
 */

header('Content-Type: application/json');

require_once 'db/config.php';
require_once 'db/pdo.php';

class DeviceRecordProcessor {
    private $deTool;
    
    public function __construct() {
        $this->deTool = new PDOTool("face_recognition");
    }
    
    /**
     * Process device records and trigger Node.js consolidation
     * Called after device inserts a record
     * 
     * @param $enrollId - Person ID from device
     * @param $recordsTime - Time of record in format: YYYY-MM-DD HH:MM:SS
     * @return array
     */
    public function processDeviceRecord($enrollId, $recordsTime) {
        try {
            // Validate input
            if (!$enrollId || !$recordsTime) {
                return [
                    'success' => false,
                    'message' => 'Missing enrollId or recordsTime'
                ];
            }
            
            // Get employee_id for this person
            $this->deTool->tableName('employees');
            $employee = $this->deTool->select("where person_id=$enrollId and status='active'", false);
            
            if (empty($employee)) {
                return [
                    'success' => false,
                    'message' => "No active employee found for person_id: $enrollId"
                ];
            }
            
            $employeeId = $employee[0]['employee_id'];
            $dateOnly = substr($recordsTime, 0, 10); // Extract YYYY-MM-DD
            
            // Call Node.js consolidation API
            $consolidationUrl = 'http://localhost:8080/api/attendance/consolidate';
            
            $data = json_encode([
                'employeeId' => $employeeId,
                'dateOnly' => $dateOnly
            ]);
            
            $options = [
                'http' => [
                    'method' => 'POST',
                    'header' => 'Content-Type: application/json',
                    'content' => $data,
                    'timeout' => 5
                ]
            ];
            
            $context = stream_context_create($options);
            $response = @file_get_contents($consolidationUrl, false, $context);
            
            if ($response === false) {
                // Log warning but don't fail - record is already in database
                error_log("WARNING: Could not trigger consolidation for $employeeId on $dateOnly");
                return [
                    'success' => true,
                    'message' => 'Record inserted, consolidation API unreachable (non-blocking)',
                    'warning' => 'Node.js API not available'
                ];
            }
            
            $result = json_decode($response, true);
            
            return [
                'success' => true,
                'message' => "Consolidation triggered for $employeeId on $dateOnly",
                'consolidation' => $result
            ];
            
        } catch (Exception $e) {
            error_log("ERROR in processDeviceRecord: " . $e->getMessage());
            return [
                'success' => true,
                'message' => 'Record inserted, consolidation processing',
                'error' => $e->getMessage()
            ];
        }
    }
}

// Handle API request
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (!$input) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'message' => 'Invalid JSON input'
        ]);
        exit;
    }
    
    $processor = new DeviceRecordProcessor();
    $result = $processor->processDeviceRecord(
        $input['enrollId'] ?? null,
        $input['recordsTime'] ?? null
    );
    
    http_response_code($result['success'] ? 200 : 400);
    echo json_encode($result);
    exit;
}

// Test endpoint
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    echo json_encode([
        'service' => 'Device Record Processor',
        'status' => 'ready',
        'endpoint' => '/main/trigger-consolidation.php',
        'method' => 'POST',
        'example' => [
            'enrollId' => 1,
            'recordsTime' => '2025-12-23 14:30:00'
        ]
    ]);
    exit;
}
?>
