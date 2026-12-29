<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\Auth;
use InvalidArgumentException;

final class SyncController
{
    /**
     * Push a batch of offline-queued bills. Each item is processed independently
     * and idempotently (by uuid) so a client can safely re-send the whole queue
     * after a partial failure. Response lists per-uuid outcome so the client
     * can drop synced items from its local queue and keep retrying the rest.
     */
    public static function push(array $input): void
    {
        $user = Auth::user();
        $bills = $input['bills'] ?? [];
        if (!is_array($bills) || !$bills) {
            Response::error('bills array is required', 422);
        }

        $results = [];
        foreach ($bills as $billInput) {
            $uuid = $billInput['uuid'] ?? null;
            try {
                $result = BillController::createOne($billInput, $user);
                $results[] = ['uuid' => $uuid, 'ok' => true] + $result;
            } catch (InvalidArgumentException $e) {
                $results[] = ['uuid' => $uuid, 'ok' => false, 'error' => $e->getMessage()];
            } catch (\Throwable $e) {
                error_log('SyncController::push bill error (uuid=' . ($uuid ?? 'null') . '): ' . $e->getMessage());
                $results[] = ['uuid' => $uuid, 'ok' => false, 'error' => 'Server error while saving this bill'];
            }
        }

        Response::ok(['results' => $results]);
    }

    /** Lightweight data pull for the offline cache: recent customers + recent bills (with items) for this user's branch(es). */
    public static function pull(): void
    {
        $user = Auth::user();
        $pdo = \App\Database::connection();
        $branchId = Auth::resolveViewBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);

        $customers = $pdo->query(
            'SELECT c.id, c.aqg_no, c.name, c.mobile, c.email, c.address, c.occupation, c.dob,
                    c.id_proof_type, c.id_proof_number, c.address_proof_type, c.address_proof_number,
                    c.home_branch_id, b.name AS home_branch_name
             FROM customers c
             LEFT JOIN branches b ON b.id = c.home_branch_id
             ORDER BY c.created_at DESC LIMIT 1000'
        )->fetchAll();

        $where = $branchId ? 'WHERE bi.branch_id = ?' : '';
        $params = $branchId ? [$branchId] : [];
        $stmt = $pdo->prepare(
            "SELECT bi.id, bi.uuid, bi.bill_no, bi.branch_id,
                    br.name AS branch_name, br.phone AS branch_phone, br.address AS branch_address, br.default_print_size,
                    bi.customer_id, c.name AS customer_name, c.mobile AS customer_mobile, c.aqg_no,
                    c.occupation, c.dob, c.address AS customer_address, c.email AS customer_email,
                    bi.bill_date, bi.id_proof_type, bi.id_proof_number, bi.address_proof_type, bi.address_proof_number,
                    bi.photo_path, bi.customer_photo_path, bi.jewellery_photo_path,
                    bi.nominee_name, bi.nominee_relation, bi.nominee_phone, bi.nominee_address,
                    bi.total_gross_weight, bi.total_stone_weight, bi.total_net_weight,
                    bi.calculated_total, bi.final_amount, bi.amount_edited, bi.amount_words,
                    bi.status, bi.cancel_reason, bi.cancelled_at, bi.created_offline, bi.offline_created_at
             FROM bills bi
             LEFT JOIN branches br ON br.id = bi.branch_id
             LEFT JOIN customers c ON c.id = bi.customer_id
             $where
             ORDER BY bi.bill_date DESC, bi.id DESC LIMIT 500"
        );
        $stmt->execute($params);
        $bills = $stmt->fetchAll();

        if ($bills) {
            $billIds = array_column($bills, 'id');
            $placeholders = implode(',', array_fill(0, count($billIds), '?'));
            $itemStmt = $pdo->prepare(
                "SELECT id, bill_id, sort_order, description, purity, hallmark,
                        gross_weight, stone_weight, net_weight, rate_per_gram, amount
                 FROM bill_items
                 WHERE bill_id IN ($placeholders)
                 ORDER BY sort_order ASC, id ASC"
            );
            $itemStmt->execute($billIds);
            $itemsByBill = [];
            foreach ($itemStmt->fetchAll() as $it) {
                $itemsByBill[(int) $it['bill_id']][] = $it;
            }
            foreach ($bills as &$b) {
                $b['items'] = $itemsByBill[(int) $b['id']] ?? [];
                $b['final_amount_formatted'] = \App\Helpers\IndianNumber::format((float) $b['final_amount']);
                $b['final_amount_words'] = $b['amount_words'] ?: \App\Helpers\IndianNumber::toWords((float) $b['final_amount']);
            }
            unset($b);
        }

        $branches = $pdo->query(
            'SELECT id, code, name, name_ta, phone, address, is_main, is_active, default_print_size FROM branches ORDER BY is_main DESC, name ASC'
        )->fetchAll();

        $settingsRows = $pdo->query('SELECT setting_key, setting_value FROM settings WHERE branch_id IS NULL')->fetchAll();
        $settings = [];
        foreach ($settingsRows as $sr) {
            $settings[$sr['setting_key']] = $sr['setting_value'];
        }

        Response::ok([
            'customers' => $customers,
            'bills' => $bills,
            'branches' => $branches,
            'settings' => $settings,
            'synced_at' => date('c'),
        ]);
    }
}
