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
                $results[] = ['uuid' => $uuid, 'ok' => false, 'error' => 'Server error while saving this bill'];
            }
        }

        Response::ok(['results' => $results]);
    }

    /** Lightweight data pull for the offline cache: recent customers + recent bills for this user's branch(es). */
    public static function pull(): void
    {
        $user = Auth::user();
        $pdo = \App\Database::connection();
        $branchId = Auth::resolveViewBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);

        $customers = $pdo->query('SELECT id, aqg_no, name, mobile, email, address, occupation, dob FROM customers ORDER BY created_at DESC LIMIT 1000')->fetchAll();

        $where = $branchId ? 'WHERE branch_id = ?' : '';
        $params = $branchId ? [$branchId] : [];
        $stmt = $pdo->prepare("SELECT id, uuid, bill_no, branch_id, customer_id, bill_date, final_amount, status FROM bills $where ORDER BY bill_date DESC LIMIT 500");
        $stmt->execute($params);
        $bills = $stmt->fetchAll();

        $branches = $pdo->query('SELECT id, code, name, name_ta, phone, address, default_print_size FROM branches WHERE is_active = 1')->fetchAll();

        Response::ok(['customers' => $customers, 'bills' => $bills, 'branches' => $branches, 'synced_at' => date('c')]);
    }
}
