<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Helpers\Audit;
use App\Helpers\IndianNumber;
use App\Helpers\Response;
use App\Helpers\Security;
use App\Helpers\Upload;
use App\Middleware\Auth;
use InvalidArgumentException;
use PDO;

final class BillController
{
    private const PURITIES = ['24K', '22K', '20K', '18K'];

    public static function nextBillNo(PDO $pdo, int $branchId): string
    {
        $pdo->prepare('UPDATE bill_counters SET last_number = last_number + 1 WHERE branch_id = ?')->execute([$branchId]);
        $stmt = $pdo->prepare('SELECT last_number FROM bill_counters WHERE branch_id = ?');
        $stmt->execute([$branchId]);
        $n = (int) $stmt->fetchColumn();
        $stmt = $pdo->prepare('SELECT code FROM branches WHERE id = ?');
        $stmt->execute([$branchId]);
        $code = $stmt->fetchColumn();
        return $code . '-' . date('y') . '-' . str_pad((string) $n, 5, '0', STR_PAD_LEFT);
    }

    /** Validate + total a set of item rows. Throws InvalidArgumentException on bad input. */
    private static function processItems(array $items): array
    {
        if (!$items) {
            throw new InvalidArgumentException('At least one item is required');
        }
        $processed = [];
        $grossTotal = $stoneTotal = $netTotal = $calcTotal = 0.0;
        foreach ($items as $i => $item) {
            $purity = $item['purity'] ?? '';
            if (!in_array($purity, self::PURITIES, true)) {
                throw new InvalidArgumentException('Row ' . ($i + 1) . ': invalid purity');
            }
            $gross = round((float) ($item['gross_weight'] ?? 0), 3);
            $stone = round((float) ($item['stone_weight'] ?? 0), 3);
            $rate = round((float) ($item['rate_per_gram'] ?? 0), 2);
            if ($gross <= 0) {
                throw new InvalidArgumentException('Row ' . ($i + 1) . ': gross weight must be greater than 0');
            }
            if ($stone > $gross) {
                throw new InvalidArgumentException('Row ' . ($i + 1) . ': stone weight cannot exceed gross weight');
            }
            if ($rate <= 0) {
                throw new InvalidArgumentException('Row ' . ($i + 1) . ': rate per gram is required');
            }
            $net = round($gross - $stone, 3);
            $autoAmount = round($net * $rate, 2);
            if (array_key_exists('amount', $item) && $item['amount'] !== null && $item['amount'] !== '') {
                if (!is_numeric($item['amount'])) {
                    throw new InvalidArgumentException('Row ' . ($i + 1) . ': amount must be a valid number');
                }
                $rawAmount = (float) $item['amount'];
                if (!is_finite($rawAmount) || $rawAmount < 0) {
                    throw new InvalidArgumentException('Row ' . ($i + 1) . ': amount cannot be negative');
                }
                $amount = round($rawAmount, 2);
            } else {
                $amount = $autoAmount;
            }

            $processed[] = [
                'description' => Security::sanitizeString($item['description'] ?? '') ?: 'Gold item',
                'purity' => $purity,
                'hallmark' => !empty($item['hallmark']) ? 1 : 0,
                'gross_weight' => $gross,
                'stone_weight' => $stone,
                'net_weight' => $net,
                'rate_per_gram' => $rate,
                'amount' => $amount,
            ];
            $grossTotal += $gross;
            $stoneTotal += $stone;
            $netTotal += $net;
            $calcTotal += $amount;
        }
        return [
            'items' => $processed,
            'gross_total' => round($grossTotal, 3),
            'stone_total' => round($stoneTotal, 3),
            'net_total' => round($netTotal, 3),
            'calc_total' => round($calcTotal, 2),
        ];
    }

    public static function create(array $input): void
    {
        $user = Auth::user();
        try {
            $result = self::createOne($input, $user);
        } catch (InvalidArgumentException $e) {
            Response::error($e->getMessage(), 422);
        }
        Response::ok($result);
    }

    /**
     * Core bill-creation logic, shared by the normal create endpoint and the
     * offline-sync batch endpoint. Idempotent on `uuid`: replaying the same
     * offline bill (e.g. a retried sync after a dropped connection) returns
     * the already-saved bill instead of creating a duplicate.
     *
     * @throws InvalidArgumentException on validation failure (caller decides the HTTP status)
     */
    public static function createOne(array $input, array $user): array
    {
        $pdo = Database::connection();

        $branchId = Auth::resolveBranchId($user, isset($input['branch_id']) ? (int) $input['branch_id'] : null);
        if (!$branchId) {
            throw new InvalidArgumentException('branch_id is required');
        }

        $uuid = $input['uuid'] ?? self::uuidv4();

        $existing = $pdo->prepare('SELECT id, bill_no FROM bills WHERE uuid = ?');
        $existing->execute([$uuid]);
        if ($row = $existing->fetch()) {
            return ['id' => (int) $row['id'], 'bill_no' => $row['bill_no'], 'uuid' => $uuid, 'duplicate' => true];
        }

        $totals = self::processItems($input['items'] ?? []);

        // Resolve or auto-create the customer from the mobile number.
        $customerId = isset($input['customer_id']) ? (int) $input['customer_id'] : null;
        if (!$customerId) {
            $mobile = Security::sanitizeString($input['customer']['mobile'] ?? '');
            if (!preg_match('/^[0-9]{10}$/', (string) $mobile)) {
                throw new InvalidArgumentException('Customer mobile number must be 10 digits');
            }
            $findStmt = $pdo->prepare('SELECT id FROM customers WHERE mobile = ? ORDER BY created_at DESC LIMIT 1');
            $findStmt->execute([$mobile]);
            $customerId = $findStmt->fetchColumn() ?: null;
            if (!$customerId) {
                $aqgNo = CustomerController::nextAqgNo($pdo);
                $c = $input['customer'];
                $photoPath = !empty($_FILES['photo']) ? Upload::store($_FILES['photo'], 'photos') : null;
                $ins = $pdo->prepare(
                    'INSERT INTO customers (aqg_no, name, occupation, dob, address, mobile, email,
                        id_proof_type, id_proof_number, address_proof_type, address_proof_number,
                        photo_path, home_branch_id, created_by)
                     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
                );
                $ins->execute([
                    $aqgNo,
                    Security::sanitizeString($c['name'] ?? ''),
                    Security::sanitizeString($c['occupation'] ?? '') ?: null,
                    !empty($c['dob']) ? $c['dob'] : null,
                    Security::sanitizeString($c['address'] ?? '') ?: null,
                    $mobile,
                    Security::sanitizeString($c['email'] ?? '') ?: null,
                    Security::sanitizeString($c['id_proof_type'] ?? '') ?: null,
                    Security::sanitizeString($c['id_proof_number'] ?? '') ?: null,
                    Security::sanitizeString($c['address_proof_type'] ?? '') ?: null,
                    Security::sanitizeString($c['address_proof_number'] ?? '') ?: null,
                    $photoPath,
                    $branchId,
                    $user['id'],
                ]);
                $customerId = (int) $pdo->lastInsertId();
            }
        }

        if (isset($input['final_amount']) && $input['final_amount'] !== '') {
            if (!is_numeric($input['final_amount'])) {
                throw new InvalidArgumentException('final_amount must be a valid number');
            }
            $rawFinal = (float) $input['final_amount'];
            if (!is_finite($rawFinal) || $rawFinal < 0) {
                throw new InvalidArgumentException('final_amount cannot be negative');
            }
            $finalAmount = round($rawFinal, 2);
        } else {
            $finalAmount = $totals['calc_total'];
        }
        $amountEdited = abs($finalAmount - $totals['calc_total']) > 0.004 ? 1 : 0;

        $offlineCreatedAt = null;
        if (!empty($input['offline_created_at'])) {
            try {
                $dt = new \DateTimeImmutable((string) $input['offline_created_at']);
                $offlineCreatedAt = $dt->setTimezone(new \DateTimeZone(date_default_timezone_get()))->format('Y-m-d H:i:s');
            } catch (\Throwable $e) {
                $offlineCreatedAt = null;
            }
        }

        $billNo = $input['bill_no'] ?? null;
        $pdo->beginTransaction();
        try {
            if (!$billNo) {
                $billNo = self::nextBillNo($pdo, $branchId);
            }
            $photoPath = !empty($_FILES['bill_photo']) ? Upload::store($_FILES['bill_photo'], 'proofs') : null;
            $customerPhotoPath = !empty($_FILES['customer_photo'])
                ? Upload::store($_FILES['customer_photo'], 'bill_customers')
                : (!empty($input['customer_photo_data']) ? Upload::storeDataUrl((string) $input['customer_photo_data'], 'bill_customers') : null);
            $jewelleryPhotoPath = !empty($_FILES['jewellery_photo'])
                ? Upload::store($_FILES['jewellery_photo'], 'bill_jewellery')
                : (!empty($input['jewellery_photo_data']) ? Upload::storeDataUrl((string) $input['jewellery_photo_data'], 'bill_jewellery') : null);

            if ($customerId && (!$photoPath || !$customerPhotoPath || !$jewelleryPhotoPath)) {
                $cStmt = $pdo->prepare('SELECT photo_path, customer_photo_path, jewellery_photo_path FROM customers WHERE id = ? LIMIT 1');
                $cStmt->execute([$customerId]);
                if ($custRow = $cStmt->fetch()) {
                    $photoPath = $photoPath ?: ($custRow['photo_path'] ?? null);
                    $customerPhotoPath = $customerPhotoPath ?: ($custRow['customer_photo_path'] ?? null);
                    $jewelleryPhotoPath = $jewelleryPhotoPath ?: ($custRow['jewellery_photo_path'] ?? null);
                }
            }

            $stmt = $pdo->prepare(
                'INSERT INTO bills (uuid, bill_no, branch_id, customer_id, bill_date,
                    id_proof_type, id_proof_number, address_proof_type, address_proof_number,
                    photo_path, customer_photo_path, jewellery_photo_path,
                    nominee_name, nominee_relation, nominee_phone, nominee_address,
                    total_gross_weight, total_stone_weight, total_net_weight,
                    calculated_total, final_amount, amount_edited, amount_edited_by, amount_edited_at, amount_words,
                    created_by, device_id, created_offline, offline_created_at, synced_at)
                 VALUES (?,?,?,?,?, ?,?,?,?,?, ?,?, ?,?,?,?, ?,?,?, ?,?,?,?,?,?, ?,?,?,?,NOW())'
            );
            $stmt->execute([
                $uuid, $billNo, $branchId, $customerId, $input['bill_date'] ?? date('Y-m-d'),
                Security::sanitizeString($input['id_proof_type'] ?? '') ?: null,
                Security::sanitizeString($input['id_proof_number'] ?? '') ?: null,
                Security::sanitizeString($input['address_proof_type'] ?? '') ?: null,
                Security::sanitizeString($input['address_proof_number'] ?? '') ?: null,
                $photoPath, $customerPhotoPath, $jewelleryPhotoPath,
                Security::sanitizeString($input['nominee_name'] ?? '') ?: null,
                Security::sanitizeString($input['nominee_relation'] ?? '') ?: null,
                Security::sanitizeString($input['nominee_phone'] ?? '') ?: null,
                Security::sanitizeString($input['nominee_address'] ?? '') ?: null,
                $totals['gross_total'], $totals['stone_total'], $totals['net_total'],
                $totals['calc_total'], $finalAmount, $amountEdited,
                $amountEdited ? $user['id'] : null, $amountEdited ? date('Y-m-d H:i:s') : null,
                IndianNumber::toWords($finalAmount),
                $user['id'], $input['device_id'] ?? null, !empty($input['created_offline']) ? 1 : 0,
                $offlineCreatedAt,
            ]);
            $billId = (int) $pdo->lastInsertId();
            if ($customerId) {
                if ($customerPhotoPath) {
                    CustomerController::recordPhoto($pdo, (int) $customerId, 'customer', $customerPhotoPath, $billId, $user['id']);
                }
                if ($jewelleryPhotoPath) {
                    CustomerController::recordPhoto($pdo, (int) $customerId, 'jewellery', $jewelleryPhotoPath, $billId, $user['id']);
                }
            }

            $itemStmt = $pdo->prepare(
                'INSERT INTO bill_items (bill_id, sort_order, description, purity, hallmark, gross_weight, stone_weight, net_weight, rate_per_gram, amount)
                 VALUES (?,?,?,?,?,?,?,?,?,?)'
            );
            foreach ($totals['items'] as $idx => $it) {
                $itemStmt->execute([
                    $billId, $idx, $it['description'], $it['purity'], $it['hallmark'],
                    $it['gross_weight'], $it['stone_weight'], $it['net_weight'], $it['rate_per_gram'], $it['amount'],
                ]);
            }

            if ($amountEdited) {
                $pdo->prepare('INSERT INTO bill_amount_audit (bill_id, old_amount, new_amount, changed_by) VALUES (?,?,?,?)')
                    ->execute([$billId, $totals['calc_total'], $finalAmount, $user['id']]);
            }

            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }

        Audit::log($user['id'], 'create', 'bill', $billId, ['bill_no' => $billNo, 'final_amount' => $finalAmount]);
        return ['id' => $billId, 'bill_no' => $billNo, 'uuid' => $uuid, 'duplicate' => false];
    }

    public static function list(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveViewBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);

        $where = [];
        $params = [];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        if (!empty($_GET['from'])) {
            $where[] = 'bi.bill_date >= ?';
            $params[] = $_GET['from'];
        }
        if (!empty($_GET['to'])) {
            $where[] = 'bi.bill_date <= ?';
            $params[] = $_GET['to'];
        }
        if (!empty($_GET['status'])) {
            $where[] = 'bi.status = ?';
            $params[] = $_GET['status'];
        }
        if (!empty($_GET['q'])) {
            $where[] = '(c.name LIKE ? OR c.mobile LIKE ? OR bi.bill_no LIKE ?)';
            $like = '%' . $_GET['q'] . '%';
            array_push($params, $like, $like, $like);
        }
        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

        $page = max(1, (int) ($_GET['page'] ?? 1));
        $perPage = min(200, max(1, (int) ($_GET['per_page'] ?? 25)));
        $offset = ($page - 1) * $perPage;

        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM bills bi JOIN customers c ON c.id = bi.customer_id $whereSql");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $stmt = $pdo->prepare(
            "SELECT bi.id, bi.uuid, bi.bill_no, bi.branch_id, b.name AS branch_name, bi.bill_date,
                    c.id AS customer_id, c.name AS customer_name, c.mobile AS customer_mobile, c.aqg_no,
                    bi.total_net_weight, bi.calculated_total, bi.final_amount, bi.amount_edited, bi.status
             FROM bills bi
             JOIN customers c ON c.id = bi.customer_id
             JOIN branches b ON b.id = bi.branch_id
             $whereSql ORDER BY bi.bill_date DESC, bi.id DESC LIMIT $perPage OFFSET $offset"
        );
        $stmt->execute($params);
        Response::ok(['bills' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'per_page' => $perPage]);
    }

    public static function get($idOrUuid): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $field = is_numeric($idOrUuid) ? 'bi.id' : 'bi.uuid';
        $stmt = $pdo->prepare(
            "SELECT bi.*, b.name AS branch_name, b.name_ta AS branch_name_ta, b.phone AS branch_phone,
                    b.address AS branch_address, b.default_print_size,
                    c.aqg_no, c.name AS customer_name, c.occupation, c.dob, c.address AS customer_address,
                    c.mobile AS customer_mobile, c.email AS customer_email
             FROM bills bi
             JOIN customers c ON c.id = bi.customer_id
             JOIN branches b ON b.id = bi.branch_id
             WHERE $field = ? LIMIT 1"
        );
        $stmt->execute([$idOrUuid]);
        $bill = $stmt->fetch();
        if (!$bill) {
            Response::error('Bill not found', 404);
        }
        if ($user['role'] !== 'admin') {
            $bill['id_proof_number'] = Security::maskId($bill['id_proof_number']);
            $bill['address_proof_number'] = Security::maskId($bill['address_proof_number']);
        }
        $items = $pdo->prepare('SELECT * FROM bill_items WHERE bill_id = ? ORDER BY sort_order');
        $items->execute([$bill['id']]);
        $bill['items'] = $items->fetchAll();
        $bill['final_amount_words'] = IndianNumber::toWords((float) $bill['final_amount']);
        $bill['final_amount_formatted'] = IndianNumber::format((float) $bill['final_amount']);
        Response::ok(['bill' => $bill]);
    }

    public static function updateAmount(int $id, array $input): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM bills WHERE id = ?');
        $stmt->execute([$id]);
        $bill = $stmt->fetch();
        if (!$bill) {
            Response::error('Bill not found', 404);
        }
        if ($user['role'] !== 'admin' && (int) $bill['branch_id'] !== (int) $user['branch_id']) {
            Response::error('Forbidden', 403);
        }
        if ($bill['status'] === 'cancelled') {
            Response::error('Cannot edit a cancelled bill', 422);
        }
        $newAmount = round((float) ($input['final_amount'] ?? 0), 2);
        if ($newAmount <= 0) {
            Response::error('final_amount must be greater than 0', 422);
        }
        $old = (float) $bill['final_amount'];
        $pdo->prepare(
            'UPDATE bills SET final_amount=?, amount_edited=1, amount_edited_by=?, amount_edited_at=NOW(), amount_words=? WHERE id=?'
        )->execute([$newAmount, $user['id'], IndianNumber::toWords($newAmount), $id]);
        $pdo->prepare('INSERT INTO bill_amount_audit (bill_id, old_amount, new_amount, changed_by) VALUES (?,?,?,?)')
            ->execute([$id, $old, $newAmount, $user['id']]);
        Audit::log($user['id'], 'update_amount', 'bill', $id, ['old' => $old, 'new' => $newAmount]);
        Response::ok();
    }

    public static function updatePhotos(int $id, array $input): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT * FROM bills WHERE id = ?');
        $stmt->execute([$id]);
        $bill = $stmt->fetch();
        if (!$bill) {
            Response::error('Bill not found', 404);
        }
        if ($user['role'] !== 'admin' && (int) $bill['branch_id'] !== (int) $user['branch_id']) {
            Response::error('Forbidden', 403);
        }
        if ($bill['status'] === 'cancelled') {
            Response::error('Cannot edit a cancelled bill', 422);
        }

        $customerPhotoPath = $bill['customer_photo_path'] ?? null;
        if (!empty($_FILES['customer_photo'])) {
            $customerPhotoPath = Upload::store($_FILES['customer_photo'], 'bill_customers');
        } elseif (!empty($input['customer_photo_data'])) {
            $customerPhotoPath = Upload::storeDataUrl((string) $input['customer_photo_data'], 'bill_customers');
        } elseif (!empty($input['remove_customer_photo'])) {
            $customerPhotoPath = null;
        }

        $jewelleryPhotoPath = $bill['jewellery_photo_path'] ?? null;
        if (!empty($_FILES['jewellery_photo'])) {
            $jewelleryPhotoPath = Upload::store($_FILES['jewellery_photo'], 'bill_jewellery');
        } elseif (!empty($input['jewellery_photo_data'])) {
            $jewelleryPhotoPath = Upload::storeDataUrl((string) $input['jewellery_photo_data'], 'bill_jewellery');
        } elseif (!empty($input['remove_jewellery_photo'])) {
            $jewelleryPhotoPath = null;
        }

        $pdo->prepare('UPDATE bills SET customer_photo_path = ?, jewellery_photo_path = ? WHERE id = ?')
            ->execute([$customerPhotoPath, $jewelleryPhotoPath, $id]);

        if (!empty($bill['customer_id'])) {
            if ($customerPhotoPath && $customerPhotoPath !== ($bill['customer_photo_path'] ?? null)) {
                CustomerController::recordPhoto($pdo, (int) $bill['customer_id'], 'customer', $customerPhotoPath, $id, $user['id']);
            }
            if ($jewelleryPhotoPath && $jewelleryPhotoPath !== ($bill['jewellery_photo_path'] ?? null)) {
                CustomerController::recordPhoto($pdo, (int) $bill['customer_id'], 'jewellery', $jewelleryPhotoPath, $id, $user['id']);
            }
        }

        Audit::log($user['id'], 'update_photos', 'bill', $id, []);
        Response::ok([
            'customer_photo_path' => $customerPhotoPath,
            'jewellery_photo_path' => $jewelleryPhotoPath,
        ]);
    }

    public static function update(int $id, array $input): void
    {
        $user = Auth::user();
        $pdo = Database::connection();

        $stmt = $pdo->prepare('SELECT * FROM bills WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $bill = $stmt->fetch();
        if (!$bill) {
            Response::error('Bill not found', 404);
        }

        $items = $input['items'] ?? [];
        if (!is_array($items) || !$items) {
            Response::error('At least one gold item is required', 422);
        }

        $totals = self::computeTotals($items);
        if (isset($input['final_amount']) && $input['final_amount'] !== '') {
            if (!is_numeric($input['final_amount'])) {
                Response::error('final_amount must be a valid number', 422);
            }
            $rawFinal = (float) $input['final_amount'];
            if (!is_finite($rawFinal) || $rawFinal < 0) {
                Response::error('final_amount cannot be negative', 422);
            }
            $finalAmount = round($rawFinal, 2);
        } else {
            $finalAmount = $totals['calc_total'];
        }
        $amountEdited = abs($finalAmount - $totals['calc_total']) > 0.004 ? 1 : 0;

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'UPDATE bills SET
                    customer_name = ?, customer_occupation = ?, customer_dob = ?,
                    customer_address = ?, customer_mobile = ?, customer_email = ?,
                    id_proof_type = ?, id_proof_number = ?,
                    address_proof_type = ?, address_proof_number = ?,
                    nominee_name = ?, nominee_relation = ?, nominee_phone = ?, nominee_address = ?,
                    total_gross_weight = ?, total_stone_weight = ?, total_net_weight = ?,
                    calculated_total = ?, final_amount = ?, amount_edited = ?,
                    edited_by = ?, edited_at = ?, amount_in_words = ?
                 WHERE id = ?'
            )->execute([
                Security::sanitizeString($input['customer_name'] ?? $bill['customer_name']),
                Security::sanitizeString($input['customer_occupation'] ?? '') ?: null,
                !empty($input['customer_dob']) ? $input['customer_dob'] : null,
                Security::sanitizeString($input['customer_address'] ?? '') ?: null,
                Security::sanitizeString($input['customer_mobile'] ?? $bill['customer_mobile']),
                Security::sanitizeString($input['customer_email'] ?? '') ?: null,
                Security::sanitizeString($input['id_proof_type'] ?? '') ?: null,
                Security::sanitizeString($input['id_proof_number'] ?? '') ?: null,
                Security::sanitizeString($input['address_proof_type'] ?? '') ?: null,
                Security::sanitizeString($input['address_proof_number'] ?? '') ?: null,
                Security::sanitizeString($input['nominee_name'] ?? '') ?: null,
                Security::sanitizeString($input['nominee_relation'] ?? '') ?: null,
                Security::sanitizeString($input['nominee_phone'] ?? '') ?: null,
                Security::sanitizeString($input['nominee_address'] ?? '') ?: null,
                $totals['gross_total'], $totals['stone_total'], $totals['net_total'],
                $totals['calc_total'], $finalAmount, $amountEdited,
                $amountEdited ? $user['id'] : null, $amountEdited ? date('Y-m-d H:i:s') : null,
                IndianNumber::toWords($finalAmount),
                $id,
            ]);

            $pdo->prepare('DELETE FROM bill_items WHERE bill_id = ?')->execute([$id]);
            $itemStmt = $pdo->prepare(
                'INSERT INTO bill_items (bill_id, sort_order, description, purity, hallmark, gross_weight, stone_weight, net_weight, rate_per_gram, amount)
                 VALUES (?,?,?,?,?,?,?,?,?,?)'
            );
            foreach ($totals['items'] as $idx => $it) {
                $itemStmt->execute([
                    $id, $idx, $it['description'], $it['purity'], $it['hallmark'],
                    $it['gross_weight'], $it['stone_weight'], $it['net_weight'], $it['rate_per_gram'], $it['amount'],
                ]);
            }

            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }

        Audit::log($user['id'], 'update', 'bill', $id, ['final_amount' => $finalAmount]);
        Response::ok(['id' => $id]);
    }

    public static function delete(int $id): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $stmt = $pdo->prepare('SELECT id, bill_no FROM bills WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $bill = $stmt->fetch();
        if (!$bill) {
            Response::error('Bill not found', 404);
        }
        $pdo->prepare('DELETE FROM bill_items WHERE bill_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM customer_photos WHERE bill_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM bills WHERE id = ?')->execute([$id]);
        Audit::log($user['id'], 'delete', 'bill', $id, ['bill_no' => $bill['bill_no']]);
        Response::ok();
    }

    public static function cancel(int $id, array $input): void
    {
        $user = Auth::user();
        Auth::requireAdmin($user);
        $reason = Security::sanitizeString($input['reason'] ?? '');
        if ($reason === '') {
            Response::error('A cancellation reason is required', 422);
        }
        $pdo = Database::connection();
        $pdo->prepare('UPDATE bills SET status="cancelled", cancel_reason=?, cancelled_by=?, cancelled_at=NOW() WHERE id=?')
            ->execute([$reason, $user['id'], $id]);
        Audit::log($user['id'], 'cancel', 'bill', $id, ['reason' => $reason]);
        Response::ok();
    }

    public static function uuidv4(): string
    {
        $data = random_bytes(16);
        $data[6] = chr(ord($data[6]) & 0x0f | 0x40);
        $data[8] = chr(ord($data[8]) & 0x3f | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
    }
}
