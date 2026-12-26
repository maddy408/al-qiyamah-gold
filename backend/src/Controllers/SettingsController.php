<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Helpers\Audit;
use App\Helpers\Response;
use App\Middleware\Auth;

final class SettingsController
{
    public static function list(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = $user['role'] === 'admin'
            ? (isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null)
            : $user['branch_id'];

        $stmt = $pdo->prepare('SELECT setting_key, setting_value FROM settings WHERE branch_id IS NULL OR branch_id = ? ORDER BY branch_id IS NULL DESC');
        $stmt->execute([$branchId]);
        $rows = $stmt->fetchAll();
        $settings = [];
        foreach ($rows as $r) {
            // Later rows (branch-specific) override the global default for the same key.
            $settings[$r['setting_key']] = $r['setting_value'];
        }
        Response::ok(['settings' => $settings]);
    }

    public static function update(array $input): void
    {
        $user = Auth::user();
        $key = $input['key'] ?? '';
        $value = $input['value'] ?? '';
        $scope = $input['scope'] ?? 'global'; // 'global' (admin only) or 'branch'
        if ($key === '') {
            Response::error('key is required', 422);
        }

        $branchId = null;
        if ($scope === 'global') {
            Auth::requireAdmin($user);
        } else {
            $branchId = $user['role'] === 'admin' ? ($input['branch_id'] ?? null) : $user['branch_id'];
            if (!$branchId) {
                Response::error('branch_id is required for a branch-scoped setting', 422);
            }
        }

        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO settings (branch_id, setting_key, setting_value, updated_by) VALUES (?,?,?,?)
             ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)'
        );
        $stmt->execute([$branchId, $key, $value, $user['id']]);
        Audit::log($user['id'], 'update', 'setting', $key, ['scope' => $scope, 'branch_id' => $branchId]);
        Response::ok();
    }

    public static function auditLog(): void
    {
        $user = Auth::user();
        Auth::requireAdmin($user);
        $pdo = Database::connection();
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $perPage = min(200, max(1, (int) ($_GET['per_page'] ?? 50)));
        $offset = ($page - 1) * $perPage;
        $stmt = $pdo->query(
            "SELECT a.*, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id
             ORDER BY a.id DESC LIMIT $perPage OFFSET $offset"
        );
        Response::ok(['rows' => $stmt->fetchAll()]);
    }
}
