<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Helpers\Audit;
use App\Helpers\Response;
use App\Helpers\Security;
use App\Middleware\Auth;

final class UserController
{
    public static function list(): void
    {
        $user = Auth::user();
        Auth::requireAdmin($user);
        $rows = Database::connection()->query(
            'SELECT u.id, u.name, u.username, u.role, u.branch_id, b.name AS branch_name, u.is_active, u.last_login_at
             FROM users u LEFT JOIN branches b ON b.id = u.branch_id ORDER BY u.role, u.name'
        )->fetchAll();
        Response::ok(['users' => $rows]);
    }

    public static function create(array $input): void
    {
        $actor = Auth::user();
        Auth::requireAdmin($actor);
        $name = Security::sanitizeString($input['name'] ?? '');
        $username = Security::sanitizeString($input['username'] ?? '');
        $password = (string) ($input['password'] ?? '');
        $role = $input['role'] ?? 'manager';
        $branchId = $input['branch_id'] ?? null;

        if ($name === '' || $username === '' || strlen($password) < 8) {
            Response::error('name, username and a password (8+ chars) are required', 422);
        }
        if (!in_array($role, ['admin', 'manager'], true)) {
            Response::error('role must be admin or manager', 422);
        }
        if ($role === 'manager' && !$branchId) {
            Response::error('branch_id is required for a manager account', 422);
        }

        $pdo = Database::connection();
        $stmt = $pdo->prepare('INSERT INTO users (branch_id, name, username, password_hash, role) VALUES (?,?,?,?,?)');
        try {
            $stmt->execute([$role === 'admin' ? null : $branchId, $name, $username, password_hash($password, PASSWORD_BCRYPT), $role]);
        } catch (\PDOException $e) {
            Response::error('Username already exists', 409);
        }
        $id = (int) $pdo->lastInsertId();
        Audit::log($actor['id'], 'create', 'user', $id, ['username' => $username, 'role' => $role]);
        Response::ok(['id' => $id]);
    }

    public static function update(int $id, array $input): void
    {
        $actor = Auth::user();
        Auth::requireAdmin($actor);
        $pdo = Database::connection();
        $fields = [];
        $params = [];
        foreach (['name', 'branch_id', 'is_active'] as $f) {
            if (array_key_exists($f, $input)) {
                $fields[] = "$f = ?";
                $params[] = $input[$f];
            }
        }
        if (!empty($input['password'])) {
            if (strlen($input['password']) < 8) {
                Response::error('Password must be at least 8 characters', 422);
            }
            $fields[] = 'password_hash = ?';
            $params[] = password_hash($input['password'], PASSWORD_BCRYPT);
        }
        if (!$fields) {
            Response::error('Nothing to update', 422);
        }
        $params[] = $id;
        $pdo->prepare('UPDATE users SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($params);
        Audit::log($actor['id'], 'update', 'user', $id, array_diff_key($input, ['password' => 0]));
        Response::ok();
    }
}
