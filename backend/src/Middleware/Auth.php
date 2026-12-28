<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Config;
use App\Database;
use App\Helpers\Response;
use App\Helpers\Security;

/**
 * Bearer-token auth (DB-backed, hashed, revocable, expiring).
 *
 * We intentionally use an Authorization: Bearer token instead of a cookie session.
 * This app is an offline-capable SPA: queued offline bills must be able to replay
 * their create-request once connectivity returns, possibly long after the tab/cookie
 * context that created them is gone. A bearer token stored by the client (and mirrored
 * into IndexedDB for the offline queue) survives that; it also sidesteps CSRF entirely,
 * since browsers never attach an Authorization header to a cross-site request on their
 * own. Tokens are opaque random strings; only their SHA-256 hash is stored server-side,
 * so a stolen database dump doesn't leak usable credentials. See README "Auth model".
 */
final class Auth
{
    public static function user(): array
    {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        if (!$header && function_exists('apache_request_headers')) {
            $all = apache_request_headers();
            $header = $all['Authorization'] ?? '';
        }
        if (!preg_match('/^Bearer\s+(.+)$/i', $header, $m)) {
            Response::error('Unauthorized', 401);
        }
        $token = trim($m[1]);
        $hash = Security::hashToken($token);

        $stmt = Database::connection()->prepare(
            'SELECT s.user_id, s.last_activity, u.id, u.name, u.username, u.role, u.branch_id, u.is_active
             FROM sessions s JOIN users u ON u.id = s.user_id
             WHERE s.id = ? LIMIT 1'
        );
        $stmt->execute([$hash]);
        $row = $stmt->fetch();

        if (!$row || !$row['is_active']) {
            Response::error('Unauthorized', 401);
        }

        $config = Config::get();
        $lifetimeSec = $config['session']['lifetime_min'] * 60;
        if (strtotime($row['last_activity']) + $lifetimeSec < time()) {
            Database::connection()->prepare('DELETE FROM sessions WHERE id = ?')->execute([$hash]);
            Response::error('Session expired', 401);
        }

        Database::connection()->prepare('UPDATE sessions SET last_activity = NOW() WHERE id = ?')->execute([$hash]);

        return [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'username' => $row['username'],
            'role' => $row['role'],
            'branch_id' => $row['branch_id'] !== null ? (int) $row['branch_id'] : null,
        ];
    }

    public static function requireAdmin(array $user): void
    {
        if ($user['role'] !== 'admin') {
            Response::error('Forbidden: admin only', 403);
        }
    }

    /**
     * Resolve the branch_id a request is allowed to write/create on.
     * Admin may pass branch_id; managers create bills under their own branch.
     */
    public static function resolveBranchId(array $user, ?int $requested): ?int
    {
        if ($user['role'] === 'admin') {
            return $requested; // null = all branches
        }
        return $user['branch_id'];
    }

    /**
     * Resolve the branch_id filter for viewing/reading data.
     * All authenticated users (Head Office and every branch) can view all branches
     * or filter by any specific branch_id.
     */
    public static function resolveViewBranchId(array $user, ?int $requested): ?int
    {
        return $requested; // null = all branches
    }
}
