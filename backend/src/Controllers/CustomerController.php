<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Helpers\Audit;
use App\Helpers\Response;
use App\Helpers\Security;
use App\Helpers\Upload;
use App\Middleware\Auth;

final class CustomerController
{
    public static function nextAqgNo(\PDO $pdo): string
    {
        $pdo->beginTransaction();
        $pdo->exec('UPDATE customer_counters SET last_number = last_number + 1 WHERE id = 1');
        $n = (int) $pdo->query('SELECT last_number FROM customer_counters WHERE id = 1')->fetchColumn();
        $pdo->commit();
        return 'AQG' . str_pad((string) $n, 6, '0', STR_PAD_LEFT);
    }

    public static function list(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $q = trim((string) ($_GET['q'] ?? ''));
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $perPage = min(100, max(1, (int) ($_GET['per_page'] ?? 25)));
        $offset = ($page - 1) * $perPage;

        $where = [];
        $params = [];
        if ($q !== '') {
            $where[] = '(c.name LIKE ? OR c.mobile LIKE ? OR c.aqg_no LIKE ?)';
            $like = "%$q%";
            array_push($params, $like, $like, $like);
        }
        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM customers c $whereSql");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $stmt = $pdo->prepare(
            "SELECT c.*, b.name AS home_branch_name FROM customers c
             LEFT JOIN branches b ON b.id = c.home_branch_id
             $whereSql ORDER BY c.created_at DESC LIMIT $perPage OFFSET $offset"
        );
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $masked = $user['role'] !== 'admin';
        foreach ($rows as &$r) {
            $r['id_proof_number'] = Security::maskId($r['id_proof_number']);
            $r['address_proof_number'] = Security::maskId($r['address_proof_number']);
        }

        Response::ok(['customers' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $perPage]);
    }

    public static function findByMobile(string $mobile): void
    {
        Auth::user();
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM customers WHERE mobile = ? ORDER BY created_at DESC LIMIT 1');
        $stmt->execute([$mobile]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::ok(['customer' => null]);
        }
        // Cross-branch lookup returns only the basic profile, never other branches' bills.
        Response::ok(['customer' => $row]);
    }

    public static function recordPhoto(\PDO $pdo, int $customerId, string $type, string $path, ?int $billId = null, ?int $userId = null): void
    {
        if ($path === '' || !in_array($type, ['customer', 'jewellery'], true)) {
            return;
        }
        $col = $type === 'customer' ? 'customer_photo_path' : 'jewellery_photo_path';
        $pdo->prepare("UPDATE customers SET $col = ? WHERE id = ?")->execute([$path, $customerId]);
        $pdo->prepare(
            'INSERT INTO customer_photos (customer_id, bill_id, photo_type, photo_path, created_by) VALUES (?,?,?,?,?)'
        )->execute([$customerId, $billId, $type, $path, $userId]);
    }

    public static function get(int $id): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM customers WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('Customer not found', 404);
        }
        $photoStmt = $pdo->prepare(
            'SELECT id, bill_id, photo_type, photo_path, created_at FROM customer_photos WHERE customer_id = ? ORDER BY created_at DESC, id DESC'
        );
        $photoStmt->execute([$id]);
        $photos = $photoStmt->fetchAll();

        if ($user['role'] !== 'admin') {
            // Manager sees full profile but only their own branch's bill history (enforced in bills list).
        }
        Response::ok(['customer' => $row, 'photos' => $photos]);
    }

    public static function history(int $id): void
    {
        Auth::user();
        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'SELECT bi.id, bi.uuid, bi.bill_no, bi.branch_id, b.name AS branch_name, bi.bill_date, bi.final_amount, bi.status
             FROM bills bi
             LEFT JOIN branches b ON b.id = bi.branch_id
             WHERE bi.customer_id = ?
             ORDER BY bi.bill_date DESC'
        );
        $stmt->execute([$id]);
        Response::ok(['bills' => $stmt->fetchAll()]);
    }

    public static function create(array $input): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $data = self::validate($input);

        $dupStmt = $pdo->prepare('SELECT id, aqg_no FROM customers WHERE mobile = ? LIMIT 1');
        $dupStmt->execute([$data['mobile']]);
        if ($existing = $dupStmt->fetch()) {
            Response::error('A customer with this mobile number already exists (' . $existing['aqg_no'] . ')', 409);
        }

        $aqgNo = $data['aqg_no'] ?: self::nextAqgNo($pdo);

        $photoPath = !empty($_FILES['photo']) ? Upload::store($_FILES['photo'], 'photos') : null;
        $customerPhotoPath = !empty($_FILES['customer_photo']) ? Upload::store($_FILES['customer_photo'], 'photos') : null;
        $jewelleryPhotoPath = !empty($_FILES['jewellery_photo']) ? Upload::store($_FILES['jewellery_photo'], 'photos') : null;

        $stmt = $pdo->prepare(
            'INSERT INTO customers (aqg_no, name, occupation, dob, address, mobile, email,
                id_proof_type, id_proof_number, address_proof_type, address_proof_number,
                photo_path, customer_photo_path, jewellery_photo_path, home_branch_id, created_by)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
        );
        $stmt->execute([
            $aqgNo, $data['name'], $data['occupation'], $data['dob'], $data['address'], $data['mobile'], $data['email'],
            $data['id_proof_type'], $data['id_proof_number'], $data['address_proof_type'], $data['address_proof_number'],
            $photoPath, $customerPhotoPath, $jewelleryPhotoPath, $user['branch_id'] ?? ($input['branch_id'] ?? null), $user['id'],
        ]);
        $id = (int) $pdo->lastInsertId();
        if ($customerPhotoPath) {
            self::recordPhoto($pdo, $id, 'customer', $customerPhotoPath, null, $user['id']);
        }
        if ($jewelleryPhotoPath) {
            self::recordPhoto($pdo, $id, 'jewellery', $jewelleryPhotoPath, null, $user['id']);
        }
        Audit::log($user['id'], 'create', 'customer', $id, ['aqg_no' => $aqgNo]);
        Response::ok(['id' => $id, 'aqg_no' => $aqgNo]);
    }

    public static function update(int $id, array $input): void
    {
        $user = Auth::user();
        $pdo = Database::connection();

        $curStmt = $pdo->prepare('SELECT * FROM customers WHERE id = ? LIMIT 1');
        $curStmt->execute([$id]);
        $existing = $curStmt->fetch();
        if (!$existing) {
            Response::error('Customer not found', 404);
        }

        // Merge omitted optional fields with existing DB values so partial PUTs preserve them.
        $merged = [
            'name' => array_key_exists('name', $input) ? $input['name'] : $existing['name'],
            'mobile' => array_key_exists('mobile', $input) ? $input['mobile'] : $existing['mobile'],
            'occupation' => array_key_exists('occupation', $input) ? $input['occupation'] : $existing['occupation'],
            'dob' => array_key_exists('dob', $input) ? $input['dob'] : $existing['dob'],
            'address' => array_key_exists('address', $input) ? $input['address'] : $existing['address'],
            'email' => array_key_exists('email', $input) ? $input['email'] : $existing['email'],
            'id_proof_type' => array_key_exists('id_proof_type', $input) ? $input['id_proof_type'] : $existing['id_proof_type'],
            'id_proof_number' => array_key_exists('id_proof_number', $input) ? $input['id_proof_number'] : $existing['id_proof_number'],
            'address_proof_type' => array_key_exists('address_proof_type', $input) ? $input['address_proof_type'] : $existing['address_proof_type'],
            'address_proof_number' => array_key_exists('address_proof_number', $input) ? $input['address_proof_number'] : $existing['address_proof_number'],
        ];
        $data = self::validate($merged, false);

        $dupStmt = $pdo->prepare('SELECT id, aqg_no FROM customers WHERE mobile = ? AND id != ? LIMIT 1');
        $dupStmt->execute([$data['mobile'], $id]);
        if ($dup = $dupStmt->fetch()) {
            Response::error('A customer with this mobile number already exists (' . $dup['aqg_no'] . ')', 409);
        }

        $photoPath = !empty($_FILES['photo']) ? Upload::store($_FILES['photo'], 'photos') : null;
        $customerPhotoPath = !empty($_FILES['customer_photo']) ? Upload::store($_FILES['customer_photo'], 'photos') : null;
        $jewelleryPhotoPath = !empty($_FILES['jewellery_photo']) ? Upload::store($_FILES['jewellery_photo'], 'photos') : null;

        $sql = 'UPDATE customers SET name=?, occupation=?, dob=?, address=?, mobile=?, email=?,
                id_proof_type=?, id_proof_number=?, address_proof_type=?, address_proof_number=?';
        $params = [
            $data['name'], $data['occupation'], $data['dob'], $data['address'], $data['mobile'], $data['email'],
            $data['id_proof_type'], $data['id_proof_number'], $data['address_proof_type'], $data['address_proof_number'],
        ];
        if ($photoPath) {
            $sql .= ', photo_path=?';
            $params[] = $photoPath;
        }
        $sql .= ' WHERE id=?';
        $params[] = $id;
        $pdo->prepare($sql)->execute($params);
        if ($customerPhotoPath) {
            self::recordPhoto($pdo, $id, 'customer', $customerPhotoPath, null, $user['id']);
        }
        if ($jewelleryPhotoPath) {
            self::recordPhoto($pdo, $id, 'jewellery', $jewelleryPhotoPath, null, $user['id']);
        }
        Audit::log($user['id'], 'update', 'customer', $id, []);
        Response::ok();
    }

    public static function uploadPhotos(int $id): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT id FROM customers WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        if (!$stmt->fetch()) {
            Response::error('Customer not found', 404);
        }

        $uploaded = [];
        if (!empty($_FILES['customer_photo'])) {
            $path = Upload::store($_FILES['customer_photo'], 'photos');
            self::recordPhoto($pdo, $id, 'customer', $path, null, $user['id']);
            $uploaded['customer_photo_path'] = $path;
        }
        if (!empty($_FILES['jewellery_photo'])) {
            $path = Upload::store($_FILES['jewellery_photo'], 'photos');
            self::recordPhoto($pdo, $id, 'jewellery', $path, null, $user['id']);
            $uploaded['jewellery_photo_path'] = $path;
        }
        if (!$uploaded) {
            Response::error('Please select at least one photo to upload', 422);
        }
        Audit::log($user['id'], 'update_photos', 'customer', $id, $uploaded);
        Response::ok($uploaded);
    }

    public static function delete(int $id): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT id, aqg_no, name FROM customers WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $cust = $stmt->fetch();
        if (!$cust) {
            Response::error('Customer not found', 404);
        }

        $billCount = (int) $pdo->prepare('SELECT COUNT(*) FROM bills WHERE customer_id = ?')->execute([$id]) ? 0 : 0;
        $chk = $pdo->prepare('SELECT COUNT(*) FROM bills WHERE customer_id = ?');
        $chk->execute([$id]);
        if ((int) $chk->fetchColumn() > 0) {
            Response::error('Cannot delete customer with existing bills', 409);
        }

        $pdo->prepare('DELETE FROM customer_photos WHERE customer_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM customers WHERE id = ?')->execute([$id]);
        Audit::log($user['id'], 'delete', 'customer', $id, ['aqg_no' => $cust['aqg_no'], 'name' => $cust['name']]);
        Response::ok();
    }

    public static function exportCsv(): void
    {
        Auth::user();
        $pdo = Database::connection();
        $rows = $pdo->query(
            'SELECT aqg_no, name, mobile, email, occupation, dob, address,
                    id_proof_type, id_proof_number, address_proof_type, address_proof_number, created_at
             FROM customers ORDER BY created_at DESC'
        )->fetchAll();

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="customers_' . date('Y-m-d') . '.csv"');
        $out = fopen('php://output', 'w');
        fputcsv($out, [
            'AQG No', 'Name', 'Mobile', 'Email', 'Occupation', 'DOB', 'Address',
            'ID Proof Type', 'ID Proof Number', 'Address Proof Type', 'Address Proof Number', 'Created At',
        ]);
        foreach ($rows as $r) {
            fputcsv($out, [
                $r['aqg_no'], $r['name'], $r['mobile'], $r['email'], $r['occupation'], $r['dob'], $r['address'],
                $r['id_proof_type'], $r['id_proof_number'], $r['address_proof_type'], $r['address_proof_number'], $r['created_at'],
            ]);
        }
        fclose($out);
        exit;
    }

    public static function importCsv(array $input): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $rows = $input['rows'] ?? [];
        if (!is_array($rows) || !$rows) {
            Response::error('No customer rows provided for import', 422);
        }

        $created = 0;
        $skipped = 0;
        $errors = [];

        foreach ($rows as $idx => $r) {
            $rowNum = $idx + 1;
            $name = Security::sanitizeString($r['name'] ?? '');
            $mobile = preg_replace('/\D+/', '', (string) ($r['mobile'] ?? ''));
            if ($name === '' || !preg_match('/^[0-9]{10}$/', $mobile)) {
                $errors[] = "Row $rowNum: Name and valid 10-digit mobile are required";
                continue;
            }
            $dupStmt = $pdo->prepare('SELECT id FROM customers WHERE mobile = ? LIMIT 1');
            $dupStmt->execute([$mobile]);
            if ($dupStmt->fetch()) {
                $skipped++;
                continue;
            }

            $aqgNo = self::nextAqgNo($pdo);
            $pdo->prepare(
                'INSERT INTO customers (aqg_no, name, occupation, dob, address, mobile, email,
                    id_proof_type, id_proof_number, address_proof_type, address_proof_number,
                    home_branch_id, created_by)
                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)'
            )->execute([
                $aqgNo,
                $name,
                Security::sanitizeString($r['occupation'] ?? '') ?: null,
                !empty($r['dob']) ? $r['dob'] : null,
                Security::sanitizeString($r['address'] ?? '') ?: null,
                $mobile,
                Security::sanitizeString($r['email'] ?? '') ?: null,
                Security::sanitizeString($r['id_proof_type'] ?? '') ?: null,
                Security::sanitizeString($r['id_proof_number'] ?? '') ?: null,
                Security::sanitizeString($r['address_proof_type'] ?? '') ?: null,
                Security::sanitizeString($r['address_proof_number'] ?? '') ?: null,
                $user['branch_id'] ?? null,
                $user['id'],
            ]);
            $created++;
        }

        Audit::log($user['id'], 'import', 'customer', 0, ['created' => $created, 'skipped' => $skipped]);
        Response::ok(['created' => $created, 'skipped' => $skipped, 'errors' => $errors]);
    }

    private static function validate(array $input, bool $partial = false): array
    {
        $name = Security::sanitizeString($input['name'] ?? '');
        $mobile = Security::sanitizeString($input['mobile'] ?? '');
        if (!$partial && $name === '') {
            Response::error('Customer name is required', 422);
        }
        if (!preg_match('/^[0-9]{10}$/', (string) $mobile)) {
            Response::error('Mobile number must be 10 digits', 422);
        }
        return [
            'aqg_no' => Security::sanitizeString($input['aqg_no'] ?? '') ?: null,
            'name' => $name,
            'occupation' => Security::sanitizeString($input['occupation'] ?? '') ?: null,
            'dob' => !empty($input['dob']) ? $input['dob'] : null,
            'address' => Security::sanitizeString($input['address'] ?? '') ?: null,
            'mobile' => $mobile,
            'email' => Security::sanitizeString($input['email'] ?? '') ?: null,
            'id_proof_type' => Security::sanitizeString($input['id_proof_type'] ?? '') ?: null,
            'id_proof_number' => Security::sanitizeString($input['id_proof_number'] ?? '') ?: null,
            'address_proof_type' => Security::sanitizeString($input['address_proof_type'] ?? '') ?: null,
            'address_proof_number' => Security::sanitizeString($input['address_proof_number'] ?? '') ?: null,
        ];
    }
}
