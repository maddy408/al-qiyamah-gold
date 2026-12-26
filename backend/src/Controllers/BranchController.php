<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Helpers\Audit;
use App\Helpers\Response;
use App\Helpers\Security;
use App\Middleware\Auth;

final class BranchController
{
    public static function list(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        if ($user['role'] === 'admin') {
            $rows = $pdo->query('SELECT * FROM branches ORDER BY is_main DESC, name')->fetchAll();
        } else {
            $stmt = $pdo->prepare('SELECT * FROM branches WHERE id = ?');
            $stmt->execute([$user['branch_id']]);
            $rows = $stmt->fetchAll();
        }
        Response::ok(['branches' => $rows]);
    }

    public static function create(array $input): void
    {
        $user = Auth::user();
        Auth::requireAdmin($user);
        $code = strtoupper(Security::sanitizeString($input['code'] ?? ''));
        $name = Security::sanitizeString($input['name'] ?? '');
        if ($code === '' || $name === '') {
            Response::error('code and name are required', 422);
        }
        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'INSERT INTO branches (code, name, name_ta, address, phone, is_main, default_print_size)
             VALUES (?,?,?,?,?,?,?)'
        );
        $stmt->execute([
            $code,
            $name,
            $input['name_ta'] ?? null,
            $input['address'] ?? null,
            $input['phone'] ?? null,
            !empty($input['is_main']) ? 1 : 0,
            $input['default_print_size'] ?? 'A4',
        ]);
        $id = (int) $pdo->lastInsertId();
        $pdo->prepare('INSERT INTO bill_counters (branch_id, last_number) VALUES (?, 0)')->execute([$id]);
        Audit::log($user['id'], 'create', 'branch', $id, $input);
        Response::ok(['id' => $id]);
    }

    public static function update(int $id, array $input): void
    {
        $user = Auth::user();
        Auth::requireAdmin($user);
        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            'UPDATE branches SET name=?, name_ta=?, address=?, phone=?, is_main=?, default_print_size=?, is_active=? WHERE id=?'
        );
        $stmt->execute([
            Security::sanitizeString($input['name'] ?? ''),
            $input['name_ta'] ?? null,
            $input['address'] ?? null,
            $input['phone'] ?? null,
            !empty($input['is_main']) ? 1 : 0,
            $input['default_print_size'] ?? 'A4',
            array_key_exists('is_active', $input) ? (int) (bool) $input['is_active'] : 1,
            $id,
        ]);
        Audit::log($user['id'], 'update', 'branch', $id, $input);
        Response::ok();
    }
}
