<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Helpers\Response;
use App\Middleware\Auth;

final class ReportController
{
    private static function dateRange(): array
    {
        $from = $_GET['from'] ?? date('Y-m-01');
        $to = $_GET['to'] ?? date('Y-m-d');
        return [$from, $to];
    }

    /** Bill count, gross/stone/net weight by purity, amount paid — for a date range. */
    public static function summary(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);
        [$from, $to] = self::dateRange();

        $where = ['bi.bill_date BETWEEN ? AND ?', "bi.status = 'active'"];
        $params = [$from, $to];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        $whereSql = implode(' AND ', $where);

        $totals = $pdo->prepare(
            "SELECT COUNT(DISTINCT bi.id) AS bill_count,
                    COALESCE(SUM(bi.final_amount),0) AS total_amount,
                    COALESCE(SUM(bi.total_gross_weight),0) AS gross_weight,
                    COALESCE(SUM(bi.total_stone_weight),0) AS stone_weight,
                    COALESCE(SUM(bi.total_net_weight),0) AS net_weight
             FROM bills bi WHERE $whereSql"
        );
        $totals->execute($params);

        $byPurity = $pdo->prepare(
            "SELECT it.purity, COUNT(*) AS item_count,
                    SUM(it.gross_weight) AS gross_weight, SUM(it.stone_weight) AS stone_weight,
                    SUM(it.net_weight) AS net_weight, SUM(it.amount) AS amount
             FROM bill_items it JOIN bills bi ON bi.id = it.bill_id
             WHERE $whereSql GROUP BY it.purity"
        );
        $byPurity->execute($params);

        Response::ok([
            'from' => $from, 'to' => $to,
            'totals' => $totals->fetch(),
            'by_purity' => $byPurity->fetchAll(),
        ]);
    }

    public static function monthly(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);
        $months = max(1, min(24, (int) ($_GET['months'] ?? 12)));

        $where = ["bi.status = 'active'", 'bi.bill_date >= DATE_SUB(CURDATE(), INTERVAL ? MONTH)'];
        $params = [$months];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        $whereSql = implode(' AND ', $where);

        $stmt = $pdo->prepare(
            "SELECT DATE_FORMAT(bi.bill_date, '%Y-%m') AS month, COUNT(*) AS bill_count,
                    SUM(bi.final_amount) AS total_amount, SUM(bi.total_net_weight) AS net_weight
             FROM bills bi WHERE $whereSql GROUP BY month ORDER BY month"
        );
        $stmt->execute($params);
        Response::ok(['rows' => $stmt->fetchAll()]);
    }

    /** Admin-only branch-vs-branch comparison. */
    public static function branchComparison(): void
    {
        $user = Auth::user();
        Auth::requireAdmin($user);
        [$from, $to] = self::dateRange();
        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            "SELECT b.id AS branch_id, b.name AS branch_name, COUNT(bi.id) AS bill_count,
                    COALESCE(SUM(bi.final_amount),0) AS total_amount,
                    COALESCE(SUM(bi.total_net_weight),0) AS net_weight
             FROM branches b
             LEFT JOIN bills bi ON bi.branch_id = b.id AND bi.status='active' AND bi.bill_date BETWEEN ? AND ?
             GROUP BY b.id ORDER BY b.is_main DESC, b.name"
        );
        $stmt->execute([$from, $to]);
        Response::ok(['rows' => $stmt->fetchAll()]);
    }

    public static function cancelledAndEdited(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);
        [$from, $to] = self::dateRange();

        $where = ['bi.bill_date BETWEEN ? AND ?'];
        $params = [$from, $to];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        $whereSql = implode(' AND ', $where);

        $cancelled = $pdo->prepare(
            "SELECT bi.id, bi.bill_no, bi.bill_date, bi.final_amount, bi.cancel_reason, bi.cancelled_at, u.name AS cancelled_by
             FROM bills bi LEFT JOIN users u ON u.id = bi.cancelled_by
             WHERE bi.status='cancelled' AND $whereSql ORDER BY bi.cancelled_at DESC"
        );
        $cancelled->execute($params);

        $edited = $pdo->prepare(
            "SELECT bi.id, bi.bill_no, bi.bill_date, bi.calculated_total, bi.final_amount, bi.amount_edited_at, u.name AS edited_by
             FROM bills bi LEFT JOIN users u ON u.id = bi.amount_edited_by
             WHERE bi.amount_edited=1 AND $whereSql ORDER BY bi.amount_edited_at DESC"
        );
        $edited->execute($params);

        Response::ok(['cancelled' => $cancelled->fetchAll(), 'edited' => $edited->fetchAll()]);
    }

    public static function customerReport(int $customerId): void
    {
        CustomerController::history($customerId);
    }

    /** CSV export (opens in Excel) for the bill list under the given filters. */
    public static function exportCsv(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);
        [$from, $to] = self::dateRange();

        $where = ['bi.bill_date BETWEEN ? AND ?'];
        $params = [$from, $to];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        $whereSql = implode(' AND ', $where);

        $stmt = $pdo->prepare(
            "SELECT bi.bill_no, bi.bill_date, b.name AS branch, c.name AS customer, c.mobile,
                    bi.total_gross_weight, bi.total_stone_weight, bi.total_net_weight,
                    bi.calculated_total, bi.final_amount, bi.status
             FROM bills bi JOIN branches b ON b.id=bi.branch_id JOIN customers c ON c.id=bi.customer_id
             WHERE $whereSql ORDER BY bi.bill_date"
        );
        $stmt->execute($params);

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="bills_' . $from . '_to_' . $to . '.csv"');
        echo "\xEF\xBB\xBF"; // UTF-8 BOM so Tamil/Excel render correctly
        $out = fopen('php://output', 'w');
        fputcsv($out, ['Bill No', 'Date', 'Branch', 'Customer', 'Mobile', 'Gross Wt', 'Stone Wt', 'Net Wt', 'Calculated', 'Final Amount', 'Status']);
        foreach ($stmt as $row) {
            fputcsv($out, $row);
        }
        fclose($out);
        exit;
    }
}
